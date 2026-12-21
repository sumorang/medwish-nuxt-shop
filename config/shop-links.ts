export const SHOP_LINKS = Object.freeze({
  whatsapp: 'https://wa.me/+8613073336659',
  email: 'mailto:info@medwish.com',
  phonePrimary: 'tel:+862013073336659',
  phoneSecondary: 'tel:008651256382825',
  skype: 'skype:vivianqian1991?chat',
  contactSkypeId: 'vivianqian1991',
  address: 'Aoyang International Building,Yangshe Town,Zhangjiagang,Jiangsu Province',
  facebook: 'https://www.facebook.com/globalb2bmedical/',
  instagram: 'https://www.instagram.com/medwishchina/',
  x: 'https://x.com/Medwish_com',
  linkedin: 'https://www.linkedin.com/company/medwishchina/',
  youtube: 'https://www.youtube.com/@medwishchina',
  supplierLogin: 'https://www.medwish.com/gys/login',
  workspaceLogin: 'https://www.medwish.com/system/login',
  operationManualPdf:
    'https://medwish.oss-us-west-1.aliyuncs.com/2025/03/11/99e2eb3716ae40b180a45bf125ce1bb0.pdf',
  matchingTemplateXlsx:
    'https://medwish.oss-us-west-1.aliyuncs.com/2026/03/13/1efe7746a8f04286bfa392fe89aef935.xlsx',
})

export const SHOP_CURRENCIES = Object.freeze([
  { value: 'USD', name: 'U.S. dollar' },
  { value: 'MXN', name: 'Mexican Peso' },
] as const)

export const SHOP_LANGUAGES = Object.freeze([
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'pt', label: 'Português' },
  { value: 'zh-CN', label: '简体中文' },
] as const)

export const SHOP_SOCIAL_LINKS = Object.freeze([
  { key: 'facebook', label: 'Facebook', icon: 'f', url: SHOP_LINKS.facebook },
  { key: 'instagram', label: 'Instagram', icon: 'photo', url: SHOP_LINKS.instagram },
  { key: 'x', label: 'X', icon: 'x', url: SHOP_LINKS.x },
  { key: 'linkedin', label: 'LinkedIn', icon: 'in', url: SHOP_LINKS.linkedin },
  { key: 'youtube', label: 'YouTube', icon: 'video', url: SHOP_LINKS.youtube },
] as const)
