<script setup lang="ts">
import { SHOP_LINKS, SHOP_SOCIAL_LINKS } from '~/config/shop-links'
import hoursIcon from '~/assets/images/static/hours.png'
import flyImage from '~/assets/images/static/fly.png'
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
  STATIC_PAGE_JSONLD_TYPES,
} from '~/config/static-pages-seo'
import {
  CONTACT_SELECT_HINT,
  CONTACT_SUCCESS_HINT,
  createEmptyContactMessage,
  validateContactMessage,
  type ContactMessagePayload,
  type CountryPhoneItem,
} from '~/composables/useStaticContact'

import { trackWhatsAppClick } from '~/utils/track'

defineOptions({ name: 'ContactUsPage' })

const description = STATIC_PAGE_DESCRIPTIONS['/contact-us']
const { isMobile } = useDevice()
const { openExternal } = useShopNavigation()

definePageMeta({
  seo: {
    title: 'Contact Us',
    description,
    keywords: 'Contact Us',
  },
  shopLayout: {
    navBarTitle: 'Contact Us',
  },
})

useStaticPageJsonLd({
  pageType: STATIC_PAGE_JSONLD_TYPES['/contact-us'],
  name: STATIC_PAGE_JSONLD_NAMES['/contact-us'],
  description,
})

const { countries, loadCountries } = useCountryList()
const { submitting, submitContactMessage } = useContactMessageSubmit()

const form = ref<ContactMessagePayload>(createEmptyContactMessage('1'))
const errors = ref<Record<string, string>>({})
const showNationPicker = ref(false)
const showDialPicker = ref(false)
const nationQuery = ref('')
const dialQuery = ref('')
const formStatus = ref<'idle' | 'submitting' | 'success' | 'error'>('idle')
const formMessage = ref('')

const contactSocials = computed(() => SHOP_SOCIAL_LINKS.slice(0, 3))

const filteredNations = computed(() => {
  const q = nationQuery.value.trim().toLowerCase()
  return q ? countries.value.filter((c) => c.countryEnglishName?.toLowerCase().startsWith(q)) : countries.value
})

const filteredDials = computed(() => {
  const q = dialQuery.value.trim().toLowerCase()
  return q ? countries.value.filter((c) => c.countryEnglishName?.toLowerCase().startsWith(q)) : countries.value
})

function clearError(field: keyof ContactMessagePayload) {
  if (errors.value[field]) {
    const next = { ...errors.value }
    delete next[field]
    errors.value = next
  }
}

function selectNation(item: CountryPhoneItem) {
  form.value.nation = item.countryEnglishName
  form.value.nationStr = item.countryEnglishName
  form.value.countryPhonenumber = item.countryPhoneNumber || ''
  form.value.countryPhonenumberStr = item.countryEnglishName
  showNationPicker.value = false
}

function selectDial(item: CountryPhoneItem) {
  form.value.countryPhonenumber = item.countryPhoneNumber || ''
  form.value.countryPhonenumberStr = item.countryEnglishName
  form.value.nation = item.countryEnglishName
  form.value.nationStr = item.countryEnglishName
  showDialPicker.value = false
}

async function onSubmit() {
  if (submitting.value) return
  errors.value = validateContactMessage(form.value)
  if (Object.keys(errors.value).length > 0) return

  formStatus.value = 'submitting'
  formMessage.value = ''
  try {
    await submitContactMessage({ ...form.value })
    formStatus.value = 'success'
    formMessage.value = CONTACT_SUCCESS_HINT
    form.value = createEmptyContactMessage(isMobile.value ? '' : '1')
  } catch (err) {
    formStatus.value = 'error'
    formMessage.value = err instanceof Error && err.message ? err.message : 'operation failure'
  }
}

onMounted(() => {
  void loadCountries()
})
</script>

<template>
  <div class="com-static-box about-contact-static" data-testid="static-page-contact-us">
    <div class="com-pages-about">
      <div class="contact-us-cont">
        <div class="contact-title">
          <h3>Contact Us</h3>
          <p v-if="!isMobile">Any question ? Just write us a message!</p>
          <p v-else>Any question ?<br />Just write us a message!</p>
        </div>

        <div class="contact-main-content">
          <div class="contact-left">
            <div class="hous-box">
              <img :src="hoursIcon" alt="" />
            </div>
            <div class="contact-left-tite">
              <h3>Contact Information</h3>
              <p>Say something to start a live chat!</p>
            </div>
            <div class="contact-left-item-box">
              <div class="contact-left-item">
                <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3h3l1.5 4.2-2 1.6a13 13 0 0 0 6.1 6.1l1.6-2L21 14.4v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3Z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                <div class="contact-value">
                  <a href="tel:+862013073336659" title="+86 13073336659">0086 13073336659</a>
                  <span v-if="!isMobile">&nbsp;/&nbsp;</span>
                  <a href="tel:008651256382825" title="0086-512-56382825">0086-512-56382825</a>
                </div>
              </div>
              <div class="contact-left-item">
                <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m3.5 6.5 8.5 6 8.5-6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                <div class="contact-value">
                  <a href="mailto:info@medwish.com">info@medwish.com</a>
                </div>
              </div>
              <div class="contact-left-item">
                <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 8.2c.5 3 2.3 4.8 5.3 5.5l1-1.3-2-.9-.8.8c-1-.4-1.8-1.2-2.2-2.2l.8-.8-.9-2-1.2.9Z" fill="currentColor"/></svg>
                <div class="contact-value">
                  <a
                    rel="nofollow noopener"
                    :href="SHOP_LINKS.whatsapp"
                    target="_blank"
                    @click.stop="trackWhatsAppClick()"
                  >+8613073336659</a>
                </div>
              </div>
              <div class="contact-left-item">
                <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 5.5A3.8 3.8 0 0 0 11.6 4a4 4 0 0 0-4.8 5.6A3.8 3.8 0 0 0 6.5 18a4 4 0 0 0 5.9 1.5 3.8 3.8 0 0 0 5.6-5.6 4 4 0 0 0-.5-8.4Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 14.2c.6 1 1.7 1.5 3 1.5 1.5 0 2.5-.7 2.5-1.8 0-2.4-5.2-1.2-5.2-3.6 0-1 .9-1.7 2.3-1.7 1.1 0 2 .4 2.6 1.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
                <div class="contact-value">
                  <a rel="nofollow" :href="SHOP_LINKS.skype" target="_blank">{{ SHOP_LINKS.contactSkypeId }}</a>
                </div>
              </div>
              <div class="contact-left-item" data-testid="contact-address">
                <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11.5a7 7 0 1 0-14 0C5 14.9 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                <div class="contact-value contact-address">{{ SHOP_LINKS.address }}</div>
              </div>
            </div>
            <div class="clearfix social-box">
              <button
                v-for="social in contactSocials"
                :key="social.key"
                type="button"
                class="social-btn"
                :aria-label="social.label"
                @click="openExternal(social.url)"
              >
                <svg v-if="social.icon === 'f'" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.3-1.5 1.6-1.5h1.6V3.6c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.3H7.6V13h2.7v8h3.2z"/></svg>
                <svg v-else-if="social.icon === 'photo'" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>
                <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.4L5.1 21H2l7.3-8.3L1.7 3h6.4l4.4 5.9L17.8 3zm-1.1 16.1h1.7L7.1 4.8H5.3l11.4 14.3z"/></svg>
              </button>
            </div>
          </div>

          <div class="message-form-cont" :style="{ '--fly-image': `url(${flyImage})` }">
            <div class="message-pc-form-box">
              <form class="contact-form" novalidate data-testid="contact-form" @submit.prevent="onSubmit">
                <div class="form-row">
                  <div class="form-item">
                    <label for="contact-firstName">First Name <span class="req">*</span></label>
                    <input
                      id="contact-firstName"
                      v-model="form.firstName"
                      name="firstName"
                      type="text"
                      autocomplete="off"
                      data-field="firstName"
                      @input="clearError('firstName')"
                    />
                    <span v-if="errors.firstName" class="form-error" data-error-for="firstName">{{ errors.firstName }}</span>
                  </div>
                  <div class="form-item">
                    <label for="contact-lastName">Last Name <span class="req">*</span></label>
                    <input
                      id="contact-lastName"
                      v-model="form.lastName"
                      name="lastName"
                      type="text"
                      autocomplete="off"
                      data-field="lastName"
                      @input="clearError('lastName')"
                    />
                    <span v-if="errors.lastName" class="form-error" data-error-for="lastName">{{ errors.lastName }}</span>
                  </div>
                  <div class="form-item">
                    <label for="contact-jobTitle">Job title</label>
                    <input id="contact-jobTitle" v-model="form.jobTitle" name="jobTitle" type="text" autocomplete="off" data-field="jobTitle" />
                  </div>
                  <div class="form-item">
                    <label for="contact-email">Email <span class="req">*</span></label>
                    <input
                      id="contact-email"
                      v-model="form.email"
                      name="email"
                      type="text"
                      autocomplete="off"
                      data-field="email"
                      @input="clearError('email')"
                    />
                    <span v-if="errors.email" class="form-error" data-error-for="email">{{ errors.email }}</span>
                  </div>
                  <div class="form-item">
                    <label for="contact-nation">Nation</label>
                    <div class="select-wrap">
                      <input
                        id="contact-nation"
                        :value="form.nationStr"
                        name="nation"
                        type="text"
                        readonly
                        autocomplete="off"
                        data-field="nation"
                        @focus="isMobile && (showNationPicker = true)"
                        @click="isMobile && (showNationPicker = true)"
                      />
                      <select
                        v-if="!isMobile"
                        class="native-select-overlay"
                        aria-label="Nation"
                        :value="form.nation"
                        @change="selectNation(countries.find((c) => c.countryEnglishName === ($event.target as HTMLSelectElement).value) ?? { countryEnglishName: ($event.target as HTMLSelectElement).value, countryPhoneNumber: form.countryPhonenumber, countryDomainName: '', countryId: '' })"
                      >
                        <option value=""></option>
                        <option v-for="c in countries" :key="c.countryId" :value="c.countryEnglishName">{{ c.countryEnglishName }}</option>
                      </select>
                    </div>
                  </div>
                  <div v-if="!isMobile" class="form-item">
                    <label for="contact-organizationName">Company Name <span class="req">*</span></label>
                    <input
                      id="contact-organizationName"
                      v-model="form.organizationName"
                      name="organizationName"
                      type="text"
                      autocomplete="off"
                      data-field="organizationName"
                      @input="clearError('organizationName')"
                    />
                    <span v-if="errors.organizationName" class="form-error" data-error-for="organizationName">{{ errors.organizationName }}</span>
                  </div>

                  <div class="form-item full">
                    <label>Phone <span class="req">*</span></label>
                    <div class="phone-group">
                      <div class="dial-select">
                        <select
                          v-if="!isMobile"
                          aria-label="Country phone code"
                          data-field="countryPhonenumber"
                          :value="form.countryPhonenumber"
                          @change="selectDial(countries.find((c) => String(c.countryPhoneNumber) === ($event.target as HTMLSelectElement).value) ?? { countryPhoneNumber: ($event.target as HTMLSelectElement).value, countryEnglishName: form.countryPhonenumberStr, countryDomainName: '', countryId: '' })"
                        >
                          <option value="">{{ form.countryPhonenumber ? `+${form.countryPhonenumber}` : '' }}</option>
                          <option v-for="c in countries" :key="c.countryId" :value="c.countryPhoneNumber">+{{ c.countryPhoneNumber }}</option>
                        </select>
                        <button
                          v-else
                          type="button"
                          class="h5-picker-trigger top-wide"
                          data-field="countryPhonenumberStr"
                          @click="showDialPicker = true"
                        >
                          {{ form.countryPhonenumberStr || ' ' }} <span class="arrow">›</span>
                        </button>
                      </div>
                      <div class="phone-number-input">
                        <span v-if="isMobile && form.countryPhonenumber" class="dial-prefix">+{{ form.countryPhonenumber }}</span>
                        <input
                          v-model.trim="form.phonenumber"
                          name="phonenumber"
                          type="text"
                          autocomplete="off"
                          aria-label="Phone number"
                          data-field="phonenumber"
                          @input="clearError('phonenumber')"
                        />
                      </div>
                    </div>
                    <span v-if="errors.phonenumber" class="form-error" data-error-for="phonenumber">{{ errors.phonenumber }}</span>
                  </div>

                  <div v-if="isMobile" class="form-item full">
                    <label for="contact-organizationName">Company Name <span class="req">*</span></label>
                    <input
                      id="contact-organizationName"
                      v-model="form.organizationName"
                      name="organizationName"
                      type="text"
                      autocomplete="off"
                      data-field="organizationName"
                      @input="clearError('organizationName')"
                    />
                    <span v-if="errors.organizationName" class="form-error" data-error-for="organizationName">{{ errors.organizationName }}</span>
                  </div>

                  <div class="form-item full">
                    <label for="contact-message">Message <span class="req">*</span></label>
                    <textarea
                      id="contact-message"
                      v-model="form.message"
                      name="message"
                      rows="3"
                      autocomplete="off"
                      data-field="message"
                      @input="clearError('message')"
                    />
                    <span v-if="errors.message" class="form-error" data-error-for="message">{{ errors.message }}</span>
                  </div>

                  <div class="form-item full submit-item">
                    <p class="reply-hint">Reply within 12 hours</p>
                    <div class="btn-box">
                      <button
                        type="submit"
                        class="com-van-btn round-four"
                        data-testid="contact-submit"
                        :disabled="submitting"
                      >
                        {{ submitting ? 'Sending...' : 'Send Message' }}
                      </button>
                    </div>
                    <p
                      v-if="formMessage"
                      class="form-status"
                      :class="formStatus"
                      role="status"
                      data-testid="contact-form-status"
                    >{{ formMessage }}</p>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showNationPicker || showDialPicker" class="picker-overlay" @click.self="showNationPicker = showDialPicker = false">
      <div class="picker-panel">
        <div class="picker-search">
          <input
            v-if="showNationPicker"
            v-model="nationQuery"
            type="search"
            aria-label="Search nation"
          />
          <input
            v-else
            v-model="dialQuery"
            type="search"
            aria-label="Search phone code"
          />
          <button type="button" @click="showNationPicker ? selectNation(filteredNations[0]) : selectDial(filteredDials[0])">seek</button>
        </div>
        <div class="picker-actions">
          <button type="button" @click="showNationPicker = showDialPicker = false">Cancel</button>
          <span>Nation</span>
          <button type="button" @click="showNationPicker ? selectNation(filteredNations[0]) : selectDial(filteredDials[0])">Confirm</button>
        </div>
        <ul class="picker-list">
          <li
            v-for="item in (showNationPicker ? filteredNations : filteredDials)"
            :key="item.countryId"
            @click="showNationPicker ? selectNation(item) : selectDial(item)"
          >
            {{ item.countryEnglishName }}<span v-if="!showNationPicker && item.countryPhoneNumber"> (+{{ item.countryPhoneNumber }})</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.com-pages-about {
  overflow: visible;
  width: 1440px;
  max-width: 100%;
  margin: 0 auto;
  font-size: 16px;
  line-height: 24px;
  padding-top: 30px;
  padding-bottom: 50px;
}
.contact-us-cont {
  width: 1200px;
  margin: 0 auto;
  max-width: 100%;
  overflow: visible;
}
.contact-title {
  font-weight: 500;
  font-size: 18px;
  color: #717171;
  line-height: 21px;
  text-align: center;
  box-sizing: border-box;
  padding: 10px 0 32px;
}
.contact-title h3 {
  margin: 0 0 16px;
  font-weight: bold;
  font-size: 36px;
  color: #008016;
  line-height: 42px;
  text-transform: capitalize;
}
.contact-title p {
  margin: 0;
}
.contact-main-content {
  background: #ffffff;
  box-shadow: 0px 0 60px 30px rgba(0, 0, 0, 0.03);
  border-radius: 10px;
  box-sizing: border-box;
  padding: 10px;
  overflow: hidden;
}
.contact-main-content::after {
  content: '';
  display: block;
  clear: both;
}
.contact-left {
  float: left;
  width: 41%;
  min-height: 603px;
  position: relative;
  background: var(--theme-green);
  border-radius: 10px;
  box-sizing: border-box;
  padding: 40px 40px 36px;
  overflow: hidden;
}
.contact-left::before {
  content: '';
  position: absolute;
  z-index: 1;
  bottom: 71px;
  right: 70px;
  width: 138px;
  height: 138px;
  background: rgba(255, 249, 249, 0.13);
  border-radius: 50%;
}
.contact-left::after {
  content: '';
  position: absolute;
  z-index: 1;
  right: -89px;
  bottom: -89px;
  width: 269px;
  height: 269px;
  background: rgba(255, 255, 255, 0.12);
  border-radius: 50%;
}
.hous-box {
  position: absolute;
  z-index: 3;
  right: 40px;
  bottom: 40px;
  width: 52px;
  height: 52px;
}
.hous-box img {
  height: 100%;
}
.contact-left-tite {
  font-size: 18px;
  color: #c9c9c9;
  line-height: 21px;
  text-align: left;
  padding-bottom: 70px;
  position: relative;
  z-index: 2;
}
.contact-left-tite h3 {
  margin: 0 0 8px;
  font-weight: bold;
  font-size: 28px;
  color: #ffffff;
  line-height: 33px;
  text-transform: capitalize;
}
.contact-left-tite p {
  margin: 0;
}
.contact-left-item-box {
  position: relative;
  z-index: 2;
}
.contact-left-item {
  cursor: pointer;
  margin-top: 38px;
  display: flex;
  align-items: flex-start;
  font-size: 16px;
  color: #ffffff;
  line-height: 19px;
  text-align: left;
}
.contact-left-item:first-child {
  margin-top: 0;
}
.contact-icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  margin-right: 16px;
}
.contact-value {
  min-width: 0;
  overflow-wrap: anywhere;
}
.contact-address {
  line-height: 1.5;
}
.social-box {
  position: absolute;
  z-index: 2;
  bottom: 6px;
  left: 40px;
  padding-bottom: 20px;
}
.social-btn {
  cursor: pointer;
  float: left;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: #ffffff;
  color: #000000;
  overflow: hidden;
  margin-right: 10px;
  margin-bottom: 10px;
  border-radius: 50%;
  display: flex;
  justify-content: center;
  align-items: center;
}
.social-btn:last-child {
  margin-right: 0;
}
.message-form-cont {
  float: right;
  width: calc(59% - 10px);
}
.message-pc-form-box {
  box-sizing: border-box;
  padding: 30px 40px 12px;
}
.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 24px;
}
.form-item {
  min-width: 0;
}
.form-item.full {
  grid-column: 1 / -1;
}
.form-item label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  line-height: 1.4;
  color: var(--theme-green);
  text-align: left;
}
.req {
  color: #d93025;
}
.form-item input,
.form-item textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #ffffff;
  color: #252b42;
  font: inherit;
  font-size: 14px;
  line-height: 1.4;
  padding: 10px 12px;
  outline: none;
}
.form-item input:focus,
.form-item textarea:focus {
  border-color: var(--theme-green);
}
.form-item textarea {
  resize: vertical;
}
.select-wrap {
  position: relative;
}
.native-select-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}
.phone-group {
  display: flex;
  align-items: stretch;
}
.dial-select {
  position: relative;
  width: 96px;
  flex-shrink: 0;
}
.dial-select select {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border: 1px solid #dcdfe6;
  border-right: 0;
  border-radius: 4px 0 0 4px;
  background: #f5f7fa;
  color: #252b42;
  padding: 0 6px;
  font-size: 14px;
}
.phone-number-input {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  background: #ffffff;
  border-radius: 0 4px 4px 0;
}
.phone-number-input input {
  border-radius: 0 4px 4px 0;
}
.dial-prefix {
  padding-left: 10px;
  font-size: 14px;
}
.form-error {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.3;
  color: #d93025;
  text-align: left;
}
.reply-hint {
  margin: 0;
  font-size: 12px;
  color: #999999;
  line-height: 20px;
  text-align: left;
  padding: 0;
}
.btn-box {
  margin-top: 10px;
}
.com-van-btn {
  min-width: 200px;
  margin-left: calc(100% - 200px);
  height: 40px;
  padding: 0 30px;
  border: 0;
  border-radius: 4px;
  background: var(--theme-green);
  color: #ffffff;
  font-size: 15px;
  cursor: pointer;
}
.com-van-btn:disabled {
  opacity: 0.7;
  cursor: default;
}
.form-status {
  margin: 10px 0 0;
  font-size: 13px;
  text-align: right;
}
.form-status.success {
  color: var(--theme-green);
}
.form-status.error {
  color: #d93025;
}
.picker-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
}
.picker-panel {
  width: 100%;
  max-height: 75vh;
  background: #ffffff;
  border-radius: 12px 12px 0 0;
  display: flex;
  flex-direction: column;
}
.picker-search {
  display: flex;
  gap: 10px;
  padding: 12px 16px 0;
}
.picker-search input {
  flex: 1;
  padding: 8px 14px;
  border: 1px solid #e5e5e5;
  border-radius: 999px;
}
.picker-actions {
  display: flex;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #f0f0f0;
}
.picker-actions button {
  border: 0;
  background: transparent;
  color: var(--theme-green);
}
.picker-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
}
.picker-list li {
  padding: 12px 16px;
  text-align: center;
  border-bottom: 1px solid #f7f7f7;
}

@media (max-width: 1440px) {
  .com-pages-about {
    width: calc(100% - 40px);
  }
}
@media (max-width: 1000px) {
  .contact-left-tite {
    padding-bottom: 40px;
  }
}
@media (max-width: 850px) {
  .contact-main-content {
    padding: 40px 20px 60px;
    margin-bottom: 20px;
  }
  .contact-left {
    float: none;
    width: 100%;
    margin-bottom: 10px;
    min-height: 460px;
  }
  .message-form-cont {
    float: none;
    width: 100%;
  }
  .message-pc-form-box {
    padding-left: 10px;
    padding-right: 10px;
  }
}
@media (max-width: 750px) {
  .com-pages-about {
    width: calc(100% - 30px);
    box-sizing: border-box;
    padding-top: 10px;
    padding-bottom: 10px;
  }
  .contact-title {
    padding: 15px 0 25px;
  }
  .contact-title h3 {
    display: none;
  }
  .contact-main-content {
    padding: 0;
  }
  .contact-left {
    padding: 26px 10px 42px;
    text-align: center;
  }
  .contact-left::before {
    width: 131px;
    height: 131px;
    right: 80px;
    bottom: 72px;
  }
  .contact-left::after {
    width: 323px;
    height: 323px;
    right: -127px;
    bottom: -133px;
  }
  .hous-box {
    position: relative;
    right: 0;
    bottom: 0;
    width: 62px;
    height: 62px;
    opacity: 0.5;
    margin: 0 auto 8px;
  }
  .contact-left-tite {
    font-size: 24px;
    line-height: 1.2;
    text-align: center;
    padding-bottom: 20px;
  }
  .contact-left-tite h3 {
    font-size: 40px;
    line-height: 1.2;
  }
  .contact-left-item {
    flex-direction: column;
    justify-content: center;
    align-items: center;
    margin-top: 38px;
    font-size: 26px;
    line-height: 1.25;
    text-align: center;
  }
  .contact-icon {
    width: 48px;
    height: 48px;
    margin: 7px 0;
  }
  .social-box {
    margin-top: 40px;
    position: relative;
    left: 0;
    bottom: 0;
    padding: 0;
    text-align: center;
    font-size: 0;
  }
  .social-btn {
    float: none;
    vertical-align: top;
    width: 61px;
    height: 61px;
    margin: 13px 20px 0;
    display: inline-flex;
    justify-content: center;
    align-items: center;
  }
  .message-form-cont {
    padding-bottom: 105px;
    position: relative;
  }
  .message-form-cont::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 160px;
    width: 218px;
    height: 105px;
    background: var(--fly-image) center no-repeat;
    background-size: cover;
  }
  .form-row {
    grid-template-columns: 1fr;
    gap: 14px;
  }
  .form-item.full {
    grid-column: auto;
  }
  .form-item label {
    font-size: 14px;
    padding-left: 6px;
    margin-bottom: 6px;
  }
  .form-item input,
  .form-item textarea {
    background: #f4f8fb;
    border: 0;
    border-radius: 9px;
    padding: 10px 12px;
    font-size: 14px;
  }
  .form-item input[readonly] {
    padding-right: 26px;
  }
  .dial-select {
    position: static;
    width: 100%;
  }
  .h5-picker-trigger {
    width: 100%;
    text-align: left;
    color: #252b42;
    border-radius: 9px 9px 0 0;
  }
  .arrow {
    float: right;
    color: #999;
    font-size: 18px;
  }
  .phone-group {
    display: block;
  }
  .phone-number-input {
    background: #f4f8fb;
    border-radius: 0 0 9px 9px;
    border-top: 1px solid #e5e5e5;
  }
  .phone-number-input input {
    background: transparent;
    border-radius: 0 0 9px 9px;
  }
  .dial-prefix {
    min-width: 48px;
    line-height: 34px;
    color: #252b42;
  }
  .reply-hint {
    padding: 10px 0 12px;
  }
  .com-van-btn {
    width: 100%;
    min-width: 0;
    margin-left: 0;
  }
}
</style>
