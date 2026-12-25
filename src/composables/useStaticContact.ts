import { useNuxtApp } from '#app'
import type { ApiClient } from '~/types/api'

export interface CountryPhoneItem {
  countryId: number | string
  countryDomainName: string
  countryEnglishName: string
  countryName?: string
  countryPhoneNumber: string
}

export interface DictDataItem {
  dictCode?: number | string
  dictLabel: string
  dictValue: string
  dictSort?: number
  status?: string | number
}

export const CONTACT_MESSAGE_ENDPOINT = '/shop/pm/contactUs'
export const COUNTRY_LIST_ENDPOINT = '/resource/country/list'
export const SAMPLE_BOOK_DICT_ENDPOINT = '/system/dict/data/type/cmef_sample_book'

export interface ContactMessagePayload {
  firstName: string
  lastName: string
  jobTitle: string
  email: string
  nation: string
  nationStr: string
  countryPhonenumber: string
  countryPhonenumberStr: string
  phonenumber: string
  organizationName: string
  message: string
}

export const createEmptyContactMessage = (defaultDialCode = ''): ContactMessagePayload => ({
  firstName: '',
  lastName: '',
  jobTitle: '',
  email: '',
  nation: '',
  nationStr: '',
  countryPhonenumber: defaultDialCode,
  countryPhonenumberStr: '',
  phonenumber: '',
  organizationName: '',
  message: '',
})

export const REQUIRED_CONTACT_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phonenumber',
  'organizationName',
  'message',
] as const

export const CONTACT_INPUT_HINT = 'please enter'
export const CONTACT_SELECT_HINT = 'please choose'
export const CONTACT_SUCCESS_HINT = 'successfully submitted'

export function validateContactMessage(form: ContactMessagePayload): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of REQUIRED_CONTACT_FIELDS) {
    if (!String(form[field] ?? '').trim()) {
      errors[field] = CONTACT_INPUT_HINT
    }
  }
  return errors
}

const useApiClient = (): ApiClient => useNuxtApp().$api

/**
 * About MedWish.com 动态外链：与旧站 proxy.useDict('cmef_sample_book') 同源。
 * 旧站 useDict 将 dictLabel 映射为 label，about.vue 点击时 window.open(cmef_sample_book[0].label)，
 * 即读取首条字典的 dictLabel 作为跳转地址；无静态字典值或硬编码 fallback，未加载/为空时不跳转。
 */
export function useSampleBookLink() {
  const api = useApiClient()
  const sampleBookLink = ref('')

  const loadSampleBookLink = async () => {
    try {
      const res = await api.get<{ data?: DictDataItem[] } | DictDataItem[]>(SAMPLE_BOOK_DICT_ENDPOINT)
      const list = Array.isArray(res) ? res : (res?.data ?? [])
      const first = list.find((item: DictDataItem) => item && String(item.status ?? '0') === '0' && item.dictLabel)
      sampleBookLink.value = first?.dictLabel ?? ''
    } catch {
      sampleBookLink.value = ''
    }
  }

  return { sampleBookLink, loadSampleBookLink }
}

/** 国家与区号列表：与旧站 getFlagIconData() -> GET /resource/country/list 同源 */
export function useCountryList() {
  const api = useApiClient()
  const countries = ref<CountryPhoneItem[]>([])
  const countriesLoading = ref(false)

  const loadCountries = async () => {
    countriesLoading.value = true
    try {
      const res = await api.get<{ data?: CountryPhoneItem[] } | CountryPhoneItem[]>(COUNTRY_LIST_ENDPOINT, {
        withToken: false,
      })
      countries.value = Array.isArray(res) ? res : (res?.data ?? [])
    } catch {
      countries.value = []
    } finally {
      countriesLoading.value = false
    }
  }

  return { countries, countriesLoading, loadCountries }
}

/** 提交留言：与旧站 messageFormSub() -> POST /shop/pm/contactUs 同源 */
export function useContactMessageSubmit() {
  const api = useApiClient()
  const submitting = ref(false)

  const submitContactMessage = async (payload: ContactMessagePayload) => {
    submitting.value = true
    try {
      return await api.post(CONTACT_MESSAGE_ENDPOINT, { ...payload }, { withToken: false })
    } finally {
      submitting.value = false
    }
  }

  return { submitting, submitContactMessage }
}
