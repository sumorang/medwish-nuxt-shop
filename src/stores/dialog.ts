import { defineStore } from 'pinia'
import type { CommonDialogType } from '~/types/shop'

interface DialogState {
  commonDialog: {
    visible: boolean
    type: CommonDialogType | null
    title: string
  }
}

const DIALOG_TITLES: Record<CommonDialogType, string> = {
  privacy: 'privacy policy',
  terms: 'terms conditions',
}

/**
 * B1.2 公共条款/隐私二级弹窗状态（纯内存，每个 SSR 请求独立实例，不持久化）
 * 供后续注册 / 登录 / 订阅等业务通过 openCommonDialog('privacy' | 'terms') 调用。
 */
export const useDialogStore = defineStore('dialog', {
  state: (): DialogState => ({
    commonDialog: {
      visible: false,
      type: null,
      title: '',
    },
  }),

  actions: {
    openCommonDialog(type: CommonDialogType) {
      this.commonDialog = {
        visible: true,
        type,
        title: DIALOG_TITLES[type],
      }
    },
    closeCommonDialog() {
      this.commonDialog = {
        visible: false,
        type: null,
        title: '',
      }
    },
  },
})
