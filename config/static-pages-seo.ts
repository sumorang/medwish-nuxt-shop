import { DEFAULT_HOME_DESCRIPTION } from '~/config/sites'

/**
 * 旧站 5 个带 vue-meta 的政策页 Description（逐字保留，Main / MX 共用同一页面源码）
 * 注意：pntellectual-property-policy 与 logistics-terms 旧站无独立 Description，回退站点 defaultDescription。
 */
export const STATIC_PAGE_DESCRIPTIONS = Object.freeze({
  '/privacy-policy':
    'Read the Privacy Policy of Medwish.com to learn how we collect, protect, and process your personal data and transaction information in accordance with global standards.',
  '/terms-and-conditions':
    'Read the Terms and Conditions of Medwish.com. Learn about the platform rules, membership agreements, user responsibilities, and legal policies for our B2B medical equipment marketplace.',
  '/shipping-policy':
    'Read the official shipping policy of Medwish.com. Learn about our B2B medical equipment global logistics, shipping methods (sea, air, express), delivery times, and customized freight solutions.',
  '/return-and-refund-policy':
    'Read the return and refund policy of Medwish.com. Learn about B2B medical equipment return eligibility, refund processes, return windows, and terms.',
  '/transaction-rules':
    'Read the official transaction rules and trading guidelines of Medwish.com. Learn about secure B2B medical equipment sourcing, payment verification, shipping terms, and dispute resolution policies.',
  '/pntellectual-property-policy': DEFAULT_HOME_DESCRIPTION,
  '/logistics-terms': DEFAULT_HOME_DESCRIPTION,
  '/certifications':
    'View the international product medical industry certificates and customs clearance certifications supported by Medwish.com, including CE, ISO, FDA, KFDA, PMDA, and ANVISA.',
  // 旧站 levelRules.vue 原样保留的 Description（误用 City Partner 文案，已批准逐字保留不改写）
  '/level-rules':
    'Join the Medwish.com City Partner (CP) Program. We connect global B2B medical equipment buyers with local agents in over 100 countries to facilitate seamless localized procurement, installation, and after-sales technical support.',
  // 旧站 about.vue 未配置独立 meta description（使用全局 defaultDescription），contactUs.vue 同理
  '/about-medwish': DEFAULT_HOME_DESCRIPTION,
  '/contact-us': DEFAULT_HOME_DESCRIPTION,
})

export type StaticPolicyLogicalPath = keyof typeof STATIC_PAGE_DESCRIPTIONS

/**
 * 旧站 5 个政策页 JSON-LD WebPage 节点的 name / keywords（逐字保留；与 H1 文案独立核对）
 */
export const STATIC_PAGE_JSONLD_NAMES: Readonly<Record<StaticPolicyLogicalPath, string>> =
  Object.freeze({
    '/privacy-policy': 'Privacy Policy',
    '/terms-and-conditions': 'Terms And Conditions',
    '/shipping-policy': 'Shipping Policy',
    '/return-and-refund-policy': 'Return And Refund Policy',
    '/transaction-rules': 'Transaction Rules',
    '/pntellectual-property-policy': 'Intellectual Property Policy',
    '/logistics-terms': 'Logistics Terms',
    '/certifications': 'Certifications',
    '/level-rules': 'Membership and Points Rules',
    '/about-medwish': 'About Medwish.com',
    '/contact-us': 'Contact Us',
  })
