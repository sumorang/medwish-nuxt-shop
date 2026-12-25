# 独立期望值记录（测试前记录，来源：旧站 10733e0 + B1 计划 600d78a）

记录时间：执行候选构建/测试之前。未参考待测分支的任何配置或测试断言。

## 来源 1：旧站 medwish-shop@10733e0（git show 只读）

### src/views/shop/static/about.vue（L211 附近 fnGetSeoData）
- metaName = `About Medwish.com`
- metaDescription = `Learn about Medwish.com, a leading global B2B medical equipment marketplace. Discover our mission to simplify medical sourcing, integrate global logistics, and provide turnkey solutions for hospitals worldwide.`
- keyWords = `About Medwish.com`
- pageTittle 为空字符串 → title 由路由 meta 决定，格式 `X | Medwish.com`
- JSON-LD @graph[0] = AboutPage（url=location.href、name、keywords、description、isPartOf WebSite Medwish.com https://www.medwish.com）
- JSON-LD @graph[1] = Organization：
  - name `MedWish`，url `https://www.medwish.com`，logo `https://www.medwish.com/favicon.ico`
  - contactPoint：telephone `+86-13073336659`，email `info@medwish.com`，availableLanguage [English, Chinese, Spanish]，contactType `customer service`
  - certification [CE, ISO 13485, FDA]
  - address PostalAddress：streetAddress `Aoyang International Building`，addressLocality `Zhangjiagang`，addressRegion `Jiangsu`，postalCode `215600`，addressCountry `CN`
  - sameAs [https://www.facebook.com/medicalequipmentmarketplace, https://www.youtube.com/@medwishchina]
  - industry `Medical Device Supply`，foundingLocation `Suzhou, China`

### src/views/shop/static/contactUs.vue（L127 附近 fnGetSeoData）
- metaName = `Contact Us`
- metaDescription = `Contact Medwish.com for professional B2B medical equipment sourcing, wholesale hospital furniture, global logistics, and customized hospital turnkey project solutions.`
- keyWords = `Contact Us`
- JSON-LD @graph[0] = ContactPage（其余字段同 About 结构）
- JSON-LD @graph[1] = Organization（与 About 完全一致，含同一地址块）

## 来源 2：B1 计划 medwish-nuxt-shop@600d78a docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md

注：任务书引用的 GitHub 行号 L500-510 在该提交不存在（文件共 347 行）；实际 SEO 规则表位于 L108-123。

- L111：About | Title `About Medwish.com | Medwish.com`（旧站）| Description 同上 | Keywords `About Medwish.com` | JSON-LD AboutPage + Organization
- L112：Contact Us | Title `Contact Us | Medwish.com`（旧站）| Description 同上 | Keywords `Contact Us` | JSON-LD ContactPage + Organization
- L123：所有 JSON-LD 的 Organization 节点内容完全一致（url/logo/telephone/email/sameAs/地址同上）
- L285 附近（SEO 章节）：
  - `resolvePageSeoTitle()` = `${rawTitle} | ${siteSeo.titleSuffix}`
  - 已批准 D1：新站沿用底座 titleSuffix，Main `Medwish`、MX `Medwish Mexico`，不修改 config/sites.ts → 新站 About 期望标题：Main `About Medwish.com | Medwish`，MX `About Medwish.com | Medwish Mexico`
  - Description 逐字写入旧站 description；pntellectual-property-policy 与 logistics-terms 旧站无独立 description，沿用底座 defaultDescription
  - JSON-LD：AboutPage / ContactPage / WebPage + Organization（@graph，字段与旧站逐字一致）；url 字段优先取 requestContext.canonicalUrl
  - 11 页均可索引（无 noindex）；canonical 由底座按可信 Host 与 /mx 前缀自动输出
- L345 附近（D 决议）：
  - D1：标题品牌后缀统一 Main `Medwish` / MX `Medwish Mexico`（已同意）
  - D2：/level-rules 标题 `Membership and Points Rules`（已同意）
  - D3：Contact Us 地址为纯文本（去掉旧站错误的 skype: 链接包裹）；About 保留字典 cmef_sample_book 动态外链行为（已同意）
  - D4：未迁移入口轻提示，不跳 404（已同意）

## 其余 9 页标题/描述/JSON-LD（B1 计划 L113-121）
- Certifications | `Certifications | Medwish.com` | `View the international product medical industry certificates and customs clearance certifications supported by Medwish.com, including CE, ISO, FDA, KFDA, PMDA, and ANVISA.` | WebPage+Organization
- Privacy Policy | `Privacy Policy | Medwish.com` | `Read the Privacy Policy of Medwish.com to learn how we collect, protect, and process your personal data and transaction information in accordance with global standards.` | WebPage+Organization
- Terms & Conditions | `Terms And Conditions | Medwish.com` | `Read the Terms and Conditions of Medwish.com. Learn about the platform rules, membership agreements, user responsibilities, and legal policies for our B2B medical equipment marketplace.` | WebPage+Organization
- Shipping Policy | `Shipping Policy | Medwish.com` | `Read the official shipping policy of Medwish.com. Learn about our B2B medical equipment global logistics, shipping methods (sea, air, express), delivery times, and customized freight solutions.` | WebPage+Organization
- Return & Refund | `Return And Refund Policy | Medwish.com` | `Read the return and refund policy of Medwish.com. Learn about B2B medical equipment return eligibility, refund processes, return windows, and terms.` | WebPage+Organization
- Transaction Rules | `Transaction Rules | Medwish.com` | `Read the official transaction rules and trading guidelines of Medwish.com. Learn about secure B2B medical equipment sourcing, payment verification, shipping terms, and dispute resolution policies.` | WebPage+Organization
- Intellectual Property | `Intellectual Property Policy | Medwish.com` | 旧站无 description（底座 defaultDescription 兜底） | 旧站无 JSON-LD（计划默认补齐 WebPage）
- Logistics Terms | `Logistics Terms | Medwish.com` | 旧站无 description（底座 defaultDescription 兜底） | 旧站无 JSON-LD（计划默认补齐 WebPage）
- Level Rules | 旧站 `Medwish.com`，按 D2 优化为 `Membership and Points Rules` | `Join the Medwish.com City Partner (CP) Program. We connect global B2B medical equipment buyers with local agents in over 100 countries to facilitate localized procurement, installation, and after-sales technical support.` | WebPage+Organization

## 12 组合矩阵
About/Contact × {主站 medwish.com, 主站 /mx/ 子路径, 模拟 MX 独立域名} × {PC, 手机 UA+视口}
- 每组检查：200、正文、独立 description、title、canonical、og、twitter、JSON-LD 页面节点与 Organization；标签唯一、不串站
