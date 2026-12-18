# B1 阶段实施方案：公共布局与 11 个公共静态页面迁移

- **项目**：`medwish-nuxt-shop`
- **业务参考源码**：`shop`（原始 Vue3 + Vite 项目，只读参考，禁止修改）
- **阶段**：B1
- **版本**：V2.1（最后一轮小范围修订版）
- **文档状态**：待审查（D1~D4 已确认；待项目负责人 + ChatGPT 批准后按 B1.1~B1.6 分批实施）
- **前置基线**：M3.4 / M3.4.1 / M3.4.2 已验收；本阶段不审计/重建框架、不升级 Nuxt、不修改 `package.json` 与依赖

> **V2.1 修订摘要**（保留 V2 全部结构与已确认的 D1~D4 决策）：
> 1. 删除 `stores/user.ts` 占位设计及相关文件清单；B1 不创建任何登录状态、购物车数量或收藏数量 Store，未迁移入口统一由 `useShopDeferred()` 处理。
> 2. 明确币种功能批次边界：B1.1 仅实现 UI、基础状态、站点默认币种与组件接口契约；B1.5 实现 Cookie 持久化、Main/MX 隔离（`mw_currency_main` / `mw_currency_mx`，显式 `path: '/'`）、汇率接口与价格联动。
> 3. 统一 `useShopDeferred()` 预留事件机制：唯一采用 **Nuxt Hook `shop:deferred`**，不再并存组件 `emit` 与 Hook 两种方式，并补充事件名称、参数类型与触发约定。
> 4. 补充 Google Translate 的 Main/MX 语言同步规则：首次进入按 Cookie 优先、无合法 Cookie 时用站点默认语言；切换站点后重新同步语言菜单状态，Google Translate 脚本全局只初始化一次。

---

## 目录

1. [B1 目标、范围边界与实施原则](#一b1-目标范围边界与实施原则)
2. [原始 shop 源码准确盘点](#二原始-shop-源码准确盘点)
3. [Nuxt 公共 Layout 与共享组件拆分设计](#三nuxt-公共-layout-与共享组件拆分设计)
4. [PC/H5 结构与设备适配方案](#四pch5-结构与设备适配方案)
5. [API 与 Pinia Store 迁移策略](#五api-与-pinia-store-迁移策略)
6. [Main / MX 多站点与站内链接规范](#六main--mx-多站点与站内链接规范)
7. [Google Translate 保持原方案兼容处理](#七google-translate-保持原方案兼容处理)
8. [SSR、Hydration 与 SEO 处理](#八ssrhydration-与-seo-处理)
9. [分批迁移顺序、测试方案与验收标准](#九分批迁移顺序测试方案与验收标准)
10. [预计涉及文件清单与风险应对](#十预计涉及文件清单与风险应对)
11. [审查决策点与开工准入条件](#十一审查决策点与开工准入条件)

---

## 一、B1 目标、范围边界与实施原则

### 1.1 B1 目标

1. **最终目标（不变）**：建立适配 Nuxt SSR 的商城公共布局体系（Header、分类导航、Footer、H5 顶栏/底部 Tabbar、悬浮工具栏），完整迁移 11 个公共静态页面，保证内容、交互、样式与旧站一致，不删减功能。
2. **阶段拆分原则**：B1 最终目标不要求在首批公共布局中一次性迁移 Header 内全部商品与交易业务；先完成公共布局骨架与 11 个静态页，再接入分类导航、币种、Google Translate 等公共能力，最后整体回归验收。
3. 保证 SSR 直出、Hydration 零告警、SEO 标签完整、Main / MX 双站路径正确、PC/H5 响应式兼容。
4. 沉淀分类树、币种、语言、公共弹窗、站内跳转等公共能力，为后续商品列表、分类页、搜索页及交易页面迁移提供底座。

### 1.2 B1 首批公共布局实施边界

首批公共布局（B1.1）先实现以下基础结构与能力：

| 类别 | B1.1 首批实现内容 |
| --- | --- |
| 基础 Header 与 Logo | PC 绿色顶栏骨架、Logo（跳站内首页）、搜索框基础 UI、右侧功能入口图标位；H5 基础顶栏（返回、Logo、语言/货币/搜索图标位、WhatsApp） |
| 基础分类导航 UI | PC 一级分类横条 + All Categories 面板容器、H5 分类抽屉容器（组件 props/emits 契约先行，B1.5 接入真实分类树数据） |
| Footer | PC Footer 三列静态导航、5 项社媒外链、支付图标、版权信息；动态文章分类预留数据接口（B1.5 接入） |
| H5 NavBar / Tabbar | H5 简易标题栏 `LayoutMobileNavBar`；H5 底部 Tabbar（Home 正常跳首页；Cart / Order / Me 按 D4 走轻提示 + 预留事件） |
| 站内路径能力 | 基于 `useSitePath()` 的站内链接转换、分类 slug/id 链接生成纯函数、目标路由可用性守卫 |
| 公共工具 | WhatsApp 外链与点击埋点封装、PC/H5 回到顶部、Document 操作手册 PDF 下载、Supplier 外链、Contact Us 新窗口入口 |
| 币种与语言切换接口设计 | `LayoutCurrencySwitcher` / `LayoutLanguageSwitcher` 的 UI、`v-model` 契约、`useGoogleTranslate` / 币种 Store 接口定义（B1.5 完成真实数据与脚本联调） |

### 1.3 B1 暂缓实施项（保留后续迁移计划，严禁从最终范围删除）

以下旧站已有功能**不属于 B1 首批实施范围**，仅保留入口 UI 或接口契约，统一按 D4 采用“轻提示 + 预留事件”处理，**不跳转 404、不伪造登录态或业务数据**；后续阶段必须按旧站功能完整补齐：

1. 商品搜索联想、搜索历史/热词、联想结果加购与收藏。
2. List 匹配上传（`.xlsx/.xls`）及 `/matching` 结果处理。
3. 以图搜图（Base64 暂存、压缩上传与结果处理）。
4. 购物车下拉详情（`CartWrap`）与加购、结算业务。
5. 登录、注册、找回密码及 Google / Facebook 第三方社交登录。
6. 订单中心、我的收藏、优惠券、会员等级、积分兑换、个人资料等用户中心完整业务。
7. 订阅弹窗（`subscription.vue`）与下单/询价气泡推送（`bubbleFlag`，11 个静态页本身未开启）。
8. 商品列表页（`/product`）、商品详情页（`/product-detail`）、搜索落地页（`/search`）、博客/新闻页等业务页面本体。

### 1.4 11 个公共静态页实施范围（B1 必须完整交付）

- 7 个纯文本政策页：Privacy Policy、Terms & Conditions、Shipping Policy、Return & Refund Policy、Transaction Rules、Intellectual Property Policy（URL 保留 `pntellectual` 拼写）、Logistics Terms。
- 2 个品牌展示页：Certifications、Level Rules。
- 2 个图文与表单页：About（含 `cmef_sample_book` 动态字典外链）、Contact Us（含 PC/H5 双表单、国家区号、H5 双向联动、留言提交接口）。
- 公共弹窗复用能力：Privacy Policy 与 Terms & Conditions 支持弹窗内嵌模式（`embedded`），供后续注册/登录等业务调用。
- 静态资源：上述页面与布局实际引用的图片、Logo、图标样式、rem 适配与主题变量。

### 1.5 永久禁止事项与实施铁律

1. **唯一开发底座**：所有代码仅写入 `medwish-nuxt-shop`，不修改原始 `shop` 项目（仅作只读对照）。
2. **不升级不扩依赖**：不升级 Nuxt，不新增任何 npm 依赖，不修改 `package.json`，不重构已验收的 `server/middleware/site.ts` / `device.ts` 等框架。
3. **源码事实优先**：凡旧站总规划文档与源码不一致处，以源码为准并在本文档显式勘误。
4. **不伪造不删减**：不伪造登录态、购物车数量、订单或用户数据；旧站静态正文、表格、图片与既定交互逐项对照，不得随意删减。
5. **SSR 安全与请求隔离**：禁止在 `setup` 顶层或 SSR 渲染期访问 `window` / `document` / `localStorage` / `sessionStorage`；禁止模块级可变状态缓存用户或站点数据。
6. **写接口强制 Mock**：所有涉及写操作（如 `POST /shop/pm/contactUs`）的自动化测试必须 Mock，严禁向线上后端提交真实留言或产生真实业务数据。
7. **批次门禁**：按 B1.1 → B1.6 顺序实施，**每批完成后必须先自测、提交测试报告并等待审查批准，再进入下一批**。

---

## 二、原始 shop 源码准确盘点

> 盘点依据：`D:\git\1medwish\shop\src\router\index.ts`（L458-566 静态路由段）、`src\views\shop\static\` 全部源文件、`src\layout\` 公共布局、`src\api\` 与 `src\store\modules\`。

### 2.1 11 个公共静态页面路由与文件对照表

旧站路由均挂在 `layoutShop`（`path: '/'`）下；Nuxt 迁移时采用**语义化 kebab-case 文件名**，URL 与旧站逐字保持一致。

| # | 旧站 URL（Main / MX） | 旧站路由 name | 旧站源文件（`src/views/shop/static/`） | 旧站 `meta.title` | Nuxt 目标页面文件（`pages/`） |
| --- | --- | --- | --- | --- | --- |
| 1 | `/about-medwish`（`/mx/about-medwish`） | `aboutMedwish` | `about.vue` | `About Medwish.com \| Medwish.com` | `pages/about-medwish.vue` |
| 2 | `/contact-us`（`/mx/contact-us`） | `contactUs` | `contactUs.vue` | `Contact Us \| Medwish.com` | `pages/contact-us.vue` |
| 3 | `/certifications`（`/mx/certifications`） | `certifications` | `certifications.vue` | `Certifications \| Medwish.com` | `pages/certifications.vue` |
| 4 | `/privacy-policy`（`/mx/privacy-policy`） | `privacyPolicy` | `privacyPolicy.vue` | `Privacy Policy \| Medwish.com` | `pages/privacy-policy.vue` |
| 5 | `/terms-and-conditions`（`/mx/terms-and-conditions`） | `termsConditions` | `termsConditions.vue` | `Terms And Conditions \| Medwish.com` | `pages/terms-and-conditions.vue` |
| 6 | `/shipping-policy`（`/mx/shipping-policy`） | `shippingPolicy` | `shippingPolicy.vue` | `Shipping Policy \| Medwish.com` | `pages/shipping-policy.vue` |
| 7 | `/return-and-refund-policy`（`/mx/return-and-refund-policy`） | `ReturnAndRefundPolicy` | `returnAndRefundPolicy.vue` | `Return And Refund Policy \| Medwish.com` | `pages/return-and-refund-policy.vue` |
| 8 | `/transaction-rules`（`/mx/transaction-rules`） | `transactionRules` | `transactionRules.vue` | `Transaction Rules \| Medwish.com` | `pages/transaction-rules.vue` |
| 9 | `/pntellectual-property-policy`（`/mx/pntellectual-property-policy`） | `pntellectualPropertyPolicy` | `pntellectualPropertyPolicy.vue` | `Intellectual Property Policy \| Medwish.com` | `pages/pntellectual-property-policy.vue` |
| 10 | `/logistics-terms`（`/mx/logistics-terms`） | `logisticsTerms` | `logisticsTerms.vue` | `Logistics Terms \| Medwish.com` | `pages/logistics-terms.vue` |
| 11 | `/level-rules`（`/mx/level-rules`） | `levelRules` | `levelRules.vue` | `Medwish.com` | `pages/level-rules.vue` |

**关键勘误与保留项**：

1. **拼写保留**：第 9 页文件名与 URL 均为 `pntellectual`（非 `intellectual`），H5 顶栏文案为 `Pntellectual Property Policy`。旧站无 `intellectual-property-policy` 重定向，B1 **原样保留 URL**，不擅自新增 301 或修正拼写（避免破坏已收录链接与外链）。
2. **无 Wrap 独立页面**：11 个页面全部是单一 `.vue` 文件，**不存在** `aboutWrap.vue`、`privacyPolicyWrap.vue` 等独立页面文件。仅 Contact Us 的表单拆分为 `components/messageForm.vue`（PC）与 `components/messageFormWrap.vue`（H5）。
3. **命名弹窗复用**：`privacyPolicy.vue` 与 `termsConditions.vue` 同时被旧站 `src/router/index.ts:95-96,122-123` 注册为命名视图 `privacyPolicyView` / `termsConditionsView`，用于注册/登录等场景的二级公共弹窗（宽 80%）。

### 2.2 PC、wrap、adapt 版本关系与设备判定机制

- **目录职责**：`views/shop/pc/` 为纯 PC 页面；`views/shop/wrap/` 为纯 H5 页面；`views/shop/adapt/` 为 PC/H5 共用页面；`views/shop/static/` 为 11 个公共静态页（全部为单文件响应式）。
- **判定阈值**：`src/utils/rem.ts:1` 定义 `comWinW = 750`，通过 `main.ts:101` 挂载为全局 `$winW`；SCSS 变量 `$winW: 750px`（`src/assets/styles/variate.scss:2`）。布局与页面统一以 `appStore.winW > 750` 判 PC、`<= 750` 判 H5（`App.vue:118-122` 监听 `resize` 更新 `document.body` 宽度）。
- **H5 顶部栏双轨制**（`src/layout/indexShop.vue:5-7`）：
  1. 路由 `meta.headWrap === true`：渲染商城完整 H5 头部 `HeadWrap`（含分类抽屉、语言/币种/搜索入口、可选横向分类条）。
  2. 路由 `meta.headWrap` 为空且 `meta.headWrapNavBarStr` 非空：布局渲染简易标题栏 `NavBarView`。
  3. 其余 9 个静态页在页面内部自行引入 `<NavBarView title="...">`（组件内部判断 `winW <= 750` 才显示，返回默认 `router.go(-1)`）。
- **rem 适配**：`clientWidth > 750` 时 `html.fontSize = clientWidth / 19.2`（1920 屏宽下 `1rem = 100px`）；`<= 750` 时 `clientWidth / 7.5`。注意：`levelRules.vue` 挂载时会给 `<html>` 加 `.html-fixation`（`shop.scss:8-10`：`font-size: 16px !important`），防止 rem 放大该页 UnoCSS 原子类字号。

### 2.3 11 个页面组件 / API / Store / 交互 / 资源依赖矩阵

| 页面 | 公共组件依赖 | API / 字典依赖 | Pinia Store | 页面交互与跳转 | 图片与样式资源 |
| --- | --- | --- | --- | --- | --- |
| `about.vue` | `NavBarView` | setup 同步调用 `useDict('cmef_sample_book')` → 未命中缓存时 `GET /system/dict/data/type/cmef_sample_book` | `useAppStore`（声明未使用） | 点击顶部标题 `About MedWish.com`：若字典首项 `label` 非空则 `window.open(label)` | `about.jpg`、`aboutjpg1.png`、`aboutjpg2.jpg`、`aboutjpg3.jpg`、`aboutjpg4.jpg`（PC 与移动占位各引用一次）、CSS 背景 `aboutWrap.png`；断点 `1200/1120/850/750/600px` |
| `contactUs.vue` | `NavBarView`、`MessageForm`（PC）、`MessageFormWrap`（H5） | 页面无直接 API；子表单见下方说明 | `useAppStore`、`useUserStore`（未使用） | `winW > 750` 切表单；提交成功 Toast 关闭后 `key + 1` 重建表单清空数据；WhatsApp 点击埋点；社交图标 `window.open` | `assets/images/hours.png`、CSS 背景 `assets/images/fly.png`（`<=850px`）；`flag-icon-css` |
| `certifications.vue` | `NavBarView` | 无 | 无 | **纯静态**：4 个文字认证卡片（CE MDR、ISO 13485、ISO 9001、国别注册），**源码无证书图片列表、无点击放大逻辑** | 无图片，纯 CSS 渐变与边框，`600px` 单列 |
| `privacyPolicy.vue` | `NavBarView`（`!dialogFlag` 时显示） | 无 | `useDialogComStore`（读取 `dialogPares.dialogFlag`） | 弹窗内嵌时隐藏 H5 NavBar；正文含 `mailto:` 与 `https://www.medwish.com/index` 外链 | 无图片，`600px` 适配 |
| `termsConditions.vue` | `NavBarView`（`!dialogFlag` 时显示） | 无 | `useDialogComStore` | 同 Privacy Policy，支持独立页与弹窗双模式 | 无图片，`600px` 适配 |
| `shippingPolicy.vue` | `NavBarView` | 无 | 无 | 纯静态运输时效表格 + 联系方式 | 无图片，`600px` 适配 |
| `returnAndRefundPolicy.vue` | `NavBarView` | 无 | 无 | 纯静态退货步骤 `<ol>` 与解决方案表格 | 无图片，`600px` 适配 |
| `transactionRules.vue` | `NavBarView` | 无 | `useAppStore`（未使用） | 纯静态 5 步交易流程 + 规则文本 | 无图片，`600px` 适配 |
| `pntellectualPropertyPolicy.vue` | **页面内无 NavBar**，由布局按 `meta.headWrapNavBarStr: 'Pntellectual Property Policy'` 渲染 | 无（无 `<script>` 块） | 无 | 纯静态知识产权保护条款 | 无图片，`600px` 适配 |
| `logisticsTerms.vue` | **页面内无 NavBar**，由布局按 `meta.headWrapNavBarStr: 'Logistics Terms'` 渲染 | 无（无 `<script>` 块） | 无 | 纯静态 Incoterms 2020 责任划分表格 | 无图片，`600px` 适配 |
| `levelRules.vue` | `NavBarView`（title `Integral rule`） | 无（无任何会员/积分接口） | 无 | 纯静态 1~5 星等级门槛与积分规则；`onMounted` 给 `<html>` 加 `html-fixation`，卸载移除 | 无图片；依赖 UnoCSS 原子类 + `fa fa-*` 图标 + `icon-shop-diadema`；`<=750px` 用 `rem` 并将蓝色系覆盖为 `--theme-green` |

**Contact Us 表单精确契约**（`components/messageForm.vue` 与 `messageFormWrap.vue`）：

- **国家与区号数据**：`onMounted` 调用 `getFlagIconData()` → `GET /resource/country/list`（`isToken: false`，不带 `exNation`）。返回字段含 `countryEnglishName`、`countryPhoneNumber`、`countryDomainName`（小写映射 `flag-icon-{domain}`）。
- **提交接口**：`POST /shop/pm/contactUs`（`isToken: false`，不带 `exNation`）。
  - > **勘误**：既有总规划文档曾写为 `/shop/pm/message/saveMessage`，源码 `src/api/shop/common.ts:106-115` 实际为 `/shop/pm/contactUs`，B1 以源码为准。
- **提交字段（11 个）**：`firstName`、`lastName`、`jobTitle`、`email`、`nation`、`nationStr`、`countryPhonenumber`、`countryPhonenumberStr`、`phonenumber`、`organizationName`、`message`。
- **PC 表单行为**：默认 `countryPhonenumber: '1'`（`countryPhonenumberStr: ''`）；必填项为 `firstName`、`lastName`、`email`、`phonenumber`、`organizationName`、`message`（`blur` 触发，提示 `please enter`）；**无 email 格式正则校验**；国家与区号选择互不联动。
- **H5 表单行为**：`countryPhonenumber` 初始为 `''`；`van-popup + van-search + van-picker` 底部弹层选择，支持英文名前缀过滤；**国家与区号双向联动**（选国家自动带区号，选区号自动带国家）；比 PC 多一项 `countryPhonenumberStr` 必填校验（提示 `please choose`）。
- **公共外链**：电话 `tel:+862013073336659`（页面显示 `0086 13073336659`）与 `tel:008651256382825`；邮箱 `mailto:info@medwish.com`；WhatsApp `https://wa.me/+8613073336659`；Skype 图标保留 `skype:vivianqian1991?chat`；地址文本 `Aoyang International Building,Yangshe Town,Zhangjiagang,Jiangsu Province` 按已批准 **D3** 修正为**纯文本**（移除旧站第 50 行误绑的 `skype:` 链接协议）；社交链接 Facebook `https://www.facebook.com/globalb2bmedical/`、Instagram `https://www.instagram.com/medwishchina/`、X `https://x.com/Medwish_com`。

### 2.4 公共布局（Header / Nav / Footer / 悬浮层）依赖盘点

**PC Header（`src/layout/common/head.vue`）**：
- 结构：绿色固定顶栏（Logo + 搜索框 + 右侧图标组）+ 36px 分类导航条（`navOne` + `navAll`），占位高 `117px`（`<=1000px` 为 `154px`）。无独立灰色顶部细条。
- 搜索：回车/点击 Search（非空）→ 去重写入 `appStore.searchHistory` → 埋点 → 跳 `/product?pageFlag=search&searchVal=<val>`。输入 `>=3` 字符停顿 `1000ms` 调 `POST /shop/pm/product/list`（`pageSize: 12`，带 `exNation`）出联想商品，支持收藏（`/shop/pm/collection/addOrCancel`）与加购（`/shop/pm/cartItem/changeItem`）。
- List 匹配（需登录）：上传 `.xlsx/.xls`（<=30MB）→ `POST /shop/pm/product/inquiryItem` → 存 `fileResultList` → 跳 `/matching`；模板下载外链 `https://medwish.oss-us-west-1.aliyuncs.com/2026/03/13/1efe7746a8f04286bfa392fe89aef935.xlsx`。
- 以图搜图：浏览器端转 Base64 存 `filePicSearchObj` → 跳 `/product?pageFlag=search&searchVal=picSearch&picSearchVal=picSearch`。
- 右侧入口：未登录（Login / Register / Google / Facebook 社交登录）；已登录（`Hi, {lastName} {firstName}` + Order/Coupons/Grade/Points/Favourite/Workspace 外链/Sign out）；购物车角标（>99 显示 `99+`，下拉 `CartWrap`）；收藏角标；WhatsApp 客服；货币切换（USD / MXN）；语言切换（en / es / fr / pt / zh-CN）。
- 分类树：布局不直接请求接口，读取 `appStore.navTreeList`；数据由路由守卫调 `getNavAllTree()` → `GET /shop/pm/productType/ProductTypeTree`（`isToken: false`，**不传 `exNation`**）。

**H5 Header（`src/layout/common/headWrap.vue`）**：
- 左侧按 `headWrapObj` 开关：`backBtnShow`（`router.go(-1)`）、`navStairShow`（打开 80% 宽左侧分类抽屉）、`wathsappBtnShow`（WhatsApp）。
- 中间绝对居中 Logo → `/index`；右侧语言、货币、搜索（跳 `/search`）。
- `navBtnShow` 开启时显示横向可滚动一级分类条；`homeFlag` 在 `scrollY === 0` 时背景透明，滚动后恢复 `#008016`。
- 分类抽屉：一级列表 → 二级分组（`View all` + 三级分类），点击调 `fnCategoryClick`。
- 右下角常驻 WhatsApp 悬浮球：`bottom: calc(env(safe-area-inset-bottom) + 160px)`。

**分类跳转规则（`src/composables/useProductPageturns.ts:15-72`）**：
- 节点含 `langCode`：拼接祖先链 `crumbsArr` 的 slug（小写、`&` → ` and `、空白/斜杠 → `-`），跳 `/<slug1>/<slug2>/...`。
- 节点无 `langCode`：递归收集自身及所有子分类 `id`，跳 `/product?id=<id1,id2,...>&titleName=<label>`；`All` 跳 `/product?pageFlag=allproduct`。

**PC Footer（`src/layout/common/footer.vue`）**：
- 三列导航：`Medwish.com Project Services`（`Financing Services` → `/financing-services`；动态文章分类 `GET /shop/pm/articleCategory/listTree`，带 `langCode` 跳 `/blog/<slug>`，无 `langCode` 且 `id==3` 跳 `/blog/hospital-projects-register`，其余 `/blog?id=<id>&imgSrc=<pic>`）；`Buy on Medwish.com`（Register `/profiles-add` 新窗口 + Privacy/Transaction/Certifications/Shipping）；`Platform Information`（About/Contact/Intellectual Property/Logistics/Terms/Return & Refund）。
- Get social 5 项：Facebook、Instagram、X、LinkedIn `https://www.linkedin.com/company/medwishchina/`、YouTube `https://www.youtube.com/@medwishchina`。
- 支付图标 `pc/bot-pay.png`；底部 `pc/logoLogin.png` + `© 2018 - 2024 Medwish.com. All rights reserved.`；右侧仅静态 `English` 文案。

**H5 Footer / Tabbar（`src/layout/common/footerWrap.vue`）**：
- `van-tabbar` 4 项：`Home`（`/index`）、`Cart`（`/cart`，角标 `cartCount`）、`Order`（`/order`）、`Me`（`/my`），按 `route.path` 精确匹配高亮，无 API 调用。

**右侧/悬浮工具（`src/layout/indexShop.vue:29-87`）**：
- PC：可收起的固定栏——`Subscribe`（订阅弹窗）、`Contact Us`（`/contact-us` 新窗口）、`WhatsApp`、`Supplier`（`https://www.medwish.com/gys/login`）、`Document`（XHR 下载 OSS PDF `99e2eb3716ae40b180a45bf125ce1bb0.pdf`）、回到顶部。
- H5：`scrollY > 0` 显示回到顶部（背景图 `Frame5046@2x.png`）。
- 气泡推送：`meta.bubbleFlag` 开启时随机 0~30s 弹左下角随机姓名下单/询价/付款通知（**11 个静态页均未开启 `bubbleFlag`**）。

### 2.5 各页面 SEO 元信息盘点（旧站实际生效值）

旧站机制：`permission.ts:174` 在 `afterEach` 设置 `document.title = meta.title || 'Medwish.com'`；9 个页面调用 `vue-meta` 的 `useMeta` 并在 `onMounted` 覆盖 description/keywords 与注入 JSON-LD（`pageTittle` 全部为空字符串，因此标题不二次覆盖）。2 个无 `<script>` 页面（知识产权、物流条款）仅依赖路由 `meta.title`。

| 页面 | Title（逐字） | Description（`onMounted` 覆盖值；未标注则同 Description） | Keywords | JSON-LD |
| --- | --- | --- | --- | --- |
| About | `About Medwish.com \| Medwish.com` | `Learn about Medwish.com, a leading global B2B medical equipment marketplace. Discover our mission to simplify medical sourcing, integrate global logistics, and provide turnkey solutions for hospitals worldwide.` | `About Medwish.com` | `AboutPage` + `Organization` |
| Contact Us | `Contact Us \| Medwish.com` | `Contact Medwish.com for professional B2B medical equipment sourcing, wholesale hospital furniture, global logistics, and customized hospital turnkey project solutions.` | `Contact Us` | `ContactPage` + `Organization` |
| Certifications | `Certifications \| Medwish.com` | `View the international product medical industry certificates and customs clearance certifications supported by Medwish.com, including CE, ISO, FDA, KFDA, PMDA, and ANVISA.` | `Certifications` | `WebPage` + `Organization` |
| Privacy Policy | `Privacy Policy \| Medwish.com` | `Read the Privacy Policy of Medwish.com to learn how we collect, protect, and process your personal data and transaction information in accordance with global standards.` | `Privacy Policy` | `WebPage` + `Organization` |
| Terms & Conditions | `Terms And Conditions \| Medwish.com` | `Read the Terms and Conditions of Medwish.com. Learn about the platform rules, membership agreements, user responsibilities, and legal policies for our B2B medical equipment marketplace.` | `Terms And Conditions` | `WebPage` + `Organization` |
| Shipping Policy | `Shipping Policy \| Medwish.com` | `Read the official shipping policy of Medwish.com. Learn about our B2B medical equipment global logistics, shipping methods (sea, air, express), delivery times, and customized freight solutions.` | `Shipping Policy` | `WebPage` + `Organization` |
| Return & Refund | `Return And Refund Policy \| Medwish.com` | `Read the return and refund policy of Medwish.com. Learn about B2B medical equipment return eligibility, refund processes, return windows, and terms.` | `Return And Refund Policy` | `WebPage` + `Organization` |
| Transaction Rules | `Transaction Rules \| Medwish.com` | `Read the official transaction rules and trading guidelines of Medwish.com. Learn about secure B2B medical equipment sourcing, payment verification, shipping terms, and dispute resolution policies.` | `Transaction Rules` | `WebPage` + `Organization` |
| Intellectual Property | `Intellectual Property Policy \| Medwish.com` | 旧站未输出 description（Nuxt 兜底为站点 `defaultDescription`） | 无 | 无 |
| Logistics Terms | `Logistics Terms \| Medwish.com` | 旧站未输出 description（Nuxt 兜底为站点 `defaultDescription`） | 无 | 无 |
| Level Rules | 旧站为 `Medwish.com`；按已批准 **D2** 优化为 `Membership and Points Rules`（Nuxt 输出 `Membership and Points Rules \| Medwish` / `Membership and Points Rules \| Medwish Mexico`） | `Join the Medwish.com City Partner (CP) Program. We connect global B2B medical equipment buyers with local agents in over 100 countries to facilitate localized procurement, installation, and after-sales technical support.`（**旧站文案误用 CP 描述，原样保留**） | 空 | `WebPage` + `Organization` |

所有 JSON-LD 的 `Organization` 节点内容完全一致：`url: https://www.medwish.com`、`logo: https://www.medwish.com/favicon.ico`、`telephone: +86-13073336659`、`email: info@medwish.com`、`sameAs: [facebook.com/medicalequipmentmarketplace, youtube.com/@medwishchina]`，地址为江苏张家港澳洋国际大厦。

---

## 三、Nuxt 公共 Layout 与共享组件拆分设计

### 3.1 设计总览

- 不改动 `app.vue` 中全局唯一的 `useSiteSeo()` 调用；不改动已验收的中间件链。
- 将当前仅占位的 `layouts/default.vue` 升级为商城公共布局，通过 `definePageMeta` 支持路由级布局开关（替代旧站 `route.meta.headWrap*` 系列）。
- 交互浮层（登录弹窗、公共条款/隐私弹窗、Toast）使用 `<ClientOnly>` 包裹，避免 SSR 渲染 Element Plus / Vant 浮层造成 Hydration 不一致。

### 3.2 `layouts/default.vue` 组件树

```text
layouts/default.vue
├── div.layout-box (:class="layoutBgClass")
│   ├── 刘海安全区占位 div.liu-hai-placeholder（CSS env(safe-area-inset-top)）
│   ├── LayoutPcHeader v-if="isPc"                        [components/layout/LayoutPcHeader.vue]
│   │   ├── LayoutLogo [B1.1] / LayoutSearchBox（仅基础输入 UI，联想/上传/以图搜图不实施）
│   │   ├── LayoutUserEntry / LayoutCartEntry（仅入口 UI + 轻提示/预留事件，不伪造登录态）
│   │   ├── LayoutCurrencySwitcher / LayoutLanguageSwitcher（B1.1 UI + 契约，B1.5 联调）
│   │   └── LayoutCategoryNav（B1.1 基础 UI，B1.5 接入分类树数据）
│   ├── LayoutMobileHeader v-else-if="layoutMeta.headWrap" [components/layout/LayoutMobileHeader.vue]
│   │   ├── 返回 / 分类抽屉触发 / WhatsApp / Logo / 语言 / 货币 / 搜索入口
│   │   ├── 横向一级分类条 (v-if="layoutMeta.navBtnShow"，B1.5 接数据)
│   │   └── LayoutCategoryDrawer（B1.1 抽屉容器，B1.5 接三级分类树）
│   ├── LayoutMobileNavBar v-else-if="layoutMeta.navBarTitle" [components/layout/LayoutMobileNavBar.vue]
│   │   └── van-nav-bar + 46px 占位（替代旧站 NavBarView）
│   ├── main.content-box (:style="{ backgroundColor: layoutMeta.bgColor }")
│   │   ├── LayoutBreadcrumb v-if="isPc && layoutMeta.crumbsTitle"（可选，11 静态页不开启）
│   │   └── <slot />（Nuxt 页面出口）
│   ├── LayoutPcFooter v-if="isPc"                        [components/layout/LayoutPcFooter.vue]
│   ├── LayoutMobileTabbar v-else                         [components/layout/LayoutMobileTabbar.vue]
│   ├── LayoutPcFloatToolbar v-if="isPc"                  [components/layout/LayoutPcFloatToolbar.vue]
│   └── LayoutMobileFloatActions v-else                   [components/layout/LayoutMobileFloatActions.vue]
└── ClientOnly
    ├── LayoutCommonDialogHost（承载 PrivacyPolicy / TermsConditions 公共弹窗）
    └── LayoutDeferredFeatureHost（B1.1 未迁移入口轻提示 + 预留事件总线，不实现登录/购物车业务）
```

### 3.3 页面元信息契约（`definePageMeta`）

在 `types/` 或 `composables/useShopLayout.ts` 中扩展路由 `meta.shopLayout` 类型：

| 字段 | 类型 | 说明 | 对应旧站字段 |
| --- | --- | --- | --- |
| `headWrap` | `boolean` | H5 是否显示完整商城头部 `LayoutMobileHeader` | `meta.headWrap` |
| `backBtnShow` / `navStairShow` / `wathsappBtnShow` / `navBtnShow` / `homeFlag` / `headWrapPerch` | `boolean` | H5 头部各区域开关 | `meta.headWrapObj.*` |
| `navBarTitle` | `string` | H5 简易标题栏文案；非空且 `headWrap=false` 时由布局渲染 | `meta.headWrapNavBarStr` |
| `crumbsTitle` | `string` | PC 面包屑第二级标题 | `meta.crumbsTit` |
| `layoutBg` / `bgColor` | `string` | 内容区灰底/自定义背景色 | `meta.layoutBg` / `meta.bgColor` |
| `scrollTopOffset` | `boolean` | H5 回到顶部按钮避开底部操作栏 | `meta.scrollTop` |
| `bubbleFlag` | `boolean` | 下单气泡开关（B1 默认不启用） | `meta.bubbleFlag` |

**11 个静态页配置规范**：
- `pntellectual-property-policy.vue` 与 `logistics-terms.vue`：配置 `shopLayout: { navBarTitle: 'Pntellectual Property Policy' }` / `{ navBarTitle: 'Logistics Terms' }`，页面内部不再重复写 NavBar。
- 其余 9 个页面：可继续使用页内 `<LayoutMobileNavBar title="..." />`（或统一收敛到 `shopLayout.navBarTitle`，二选一，全站保持一致；**推荐统一收敛到 `shopLayout.navBarTitle`**，避免页面模板重复与弹窗模式冲突）。
- 当 `privacy-policy` / `terms-and-conditions` 作为公共弹窗内容内嵌渲染时，通过 prop `embedded: true` 隐藏 NavBar（替代旧站读取全局 `dialogComStore.dialogPares.dialogFlag` 的隐式耦合）。

### 3.4 Header、导航、Footer 拆分策略与批次归属

| 组件 | 职责 | 关键 props / emits | B1.1 首批实现 | B1.5 联调 / 后续阶段 |
| --- | --- | --- | --- | --- |
| `LayoutLogo.vue` | 输出 Logo 图片并跳转站内首页 | `src` | 完整实现 | — |
| `LayoutSearchBox.vue` | PC 搜索框基础 UI | `placeholder`；emit `search(keyword)` | 输入框 + 回车/按钮事件桩（轻提示 + 预留事件） | 搜索联想、加购/收藏、List 匹配、以图搜图留待后续商品/搜索阶段 |
| `LayoutCategoryNav.vue` / `LayoutNavAll.vue` / `LayoutNavOne.vue` | PC 一级分类横条 + All Categories 悬停面板 | `items: NavTreeNode[]`、`activeId`；emit `select` | 基础布局与空数据/示例契约 UI（不渲染假分类数据） | B1.5 接入 `appStore.navTreeList` 真实分类树 |
| `LayoutCategoryDrawer.vue` | H5 左侧分类抽屉（一级 → 二级分组 → 三级） | `visible`、`items`；emit `select` | 抽屉容器与交互骨架 | B1.5 接入真实分类树 |
| `LayoutCurrencySwitcher.vue` | PC 下拉 / H5 ActionSheet 切换 USD、MXN | `modelValue: 'USD' \| 'MXN'`；emit `update:modelValue` | **仅实现 UI、`appStore.currency` 基础状态、站点默认币种与 v-model 接口契约**（不写 Cookie） | **B1.5** 实现 `mw_currency_main` / `mw_currency_mx` Cookie 持久化、汇率拉取与价格联动 |
| `LayoutLanguageSwitcher.vue` | PC 下拉 / H5 ActionSheet 切换 5 种语言 | `modelValue: Gglang`；emit `update:modelValue` | UI 与 5 种语言选项（`notranslate`） | B1.5 接入 `useGoogleTranslate()` 完成脚本联调 |
| `LayoutUserEntry.vue` | 登录/注册/用户中心入口 | 无用户态 props（B1 不读取用户 Store） | 入口图标 + 点击调用 `notifyDeferred('auth')` | 登录/注册/社交登录及用户菜单留待交易阶段 |
| `LayoutCartEntry.vue` / `LayoutFavEntry.vue` | 购物车与收藏入口 | 无数量 props（B1 不读取数量 Store） | 入口图标 + 点击调用 `notifyDeferred('cart' / 'favourite')`；**不显示任何角标数字** | 角标数量、购物车下拉 `CartWrap` 留待交易阶段 |
| `LayoutPcFooter.vue` | 三列导航、5 项社媒、支付图标、版权；预留文章分类插槽 | `newsCategories?: ArticleCategory[]` | 静态链接与社媒完整实现；`newsCategories` 默认空 | B1.5 接入 `getCategorynewsList()` 动态文章分类 |
| `LayoutMobileTabbar.vue` | H5 底部 Home / Cart / Order / Me | `activePath` | Home 正常跳站内首页；Cart/Order/Me 点击调用 `notifyDeferred(...)` | 真实 `cartCount` 角标与跳转留待交易阶段 |
| `LayoutPcFloatToolbar.vue` / `LayoutMobileFloatActions.vue` | Contact Us、WhatsApp、Supplier、Document PDF、回到顶部 | `scrollTopOffset` | 完整实现（Subscribe 入口调用 `notifyDeferred('subscription')`） | Subscribe 弹窗留待后续阶段 |
| `LayoutCommonDialogHost.vue` | 公共二级弹窗宿主（隐私/条款） | 读取 `useDialogStore()` | B1.2 随政策页实现 | 供后续注册/登录等页面调用 |
| `LayoutDeferredFeatureHost.vue` | 统一承接未迁移入口轻提示与 Nuxt Hook 预留事件 | `useNuxtApp().hooks.hook('shop:deferred', ...)` | B1.1 实现 | 后续各业务阶段替换为真实弹窗/页面跳转 |

**未迁移入口统一处理契约（D4）——唯一事件派发机制**：
- 新增 `composables/useShopDeferred.ts`，**统一且仅使用 Nuxt Hook `shop:deferred`** 派发预留事件；禁止再叠加组件 `emit('deferred-click')`、自定义 `EventTarget` 或 mitt 等第二种事件机制。
- **Hook 名称**：`'shop:deferred'`（在 `types/` 的 Nuxt `RuntimeHooks` 接口中声明类型）。
- **参数类型**：
  ```ts
  export type DeferredFeatureKey =
    | 'auth' | 'cart' | 'order' | 'account' | 'favourite'
    | 'search' | 'category' | 'article' | 'financing' | 'register' | 'subscription'

  export interface ShopDeferredPayload {
    feature: DeferredFeatureKey          // 被点击的未迁移功能标识
    siteCode: 'main' | 'mx'              // 当前站点
    path?: string                        // 可选：原本计划跳转的逻辑路径（不含 /mx 前缀），如 '/product'
    query?: Record<string, string>       // 可选：原本计划携带的查询参数，如 { pageFlag: 'allproduct' }
  }
  ```
- **触发约定**：
  1. 仅在**客户端用户主动点击**未迁移入口（或路由守卫拦截到未迁移目标）时，由调用方执行 `notifyDeferred(feature, target?)`。
  2. `notifyDeferred` 内部先通过 `useNuxtApp().hooks.callHook('shop:deferred', payload)` 异步派发事件，再显示统一轻提示（如 `This feature will be available soon.`）；SSR 期间不触发。
  3. `LayoutDeferredFeatureHost.vue` 在 `onMounted` 注册唯一的 `shop:deferred` 监听器负责展示轻提示，卸载时移除；后续业务阶段接入真实登录弹窗或页面跳转时，仅替换该监听器实现，各入口调用方无需改动。
- **严禁** `navigateTo('/login')`、`navigateTo('/cart')`、`navigateTo('/order')`、`navigateTo('/my')` 等跳转到尚未迁移的路由造成 404。
- **严禁**创建 `stores/user.ts` 或在任何 Store、组件、模板中写死 `isLoggedIn`、`cartCount`、`collectCount`、`userInfo` 等伪造状态或数据。

### 3.5 公共组件与页面组件边界

1. **全局共享组件**（`components/layout/`、`components/common/`）：跨 2 个及以上业务域复用，不耦合具体页面文案；如 `LayoutMobileNavBar`、`AppIcon`、`SafeHtml`（如确需）。
2. **页面私有组件**（`components/static/` 或页面同目录 `components/`）：仅服务于单个页面，如 `ContactMessageForm.vue`（PC）、`ContactMessageFormMobile.vue`（H5）、`AboutFeatureGrid.vue`、`LevelTierTable.vue`。禁止将仅 Contact Us 使用的表单提升为全局公共组件。
3. **静态内容内聚**：政策条款、认证卡片、等级表格等纯展示内容直接内聚在对应 `pages/*.vue` 或同目录展示子组件中，不建立“万能配置化静态页渲染器”，避免过度抽象。
4. **图标与图片**：旧站 iconfont（`icon-shop-*`）与 `flag-icon-css` 先以原 CSS/字体资源迁移，保持类名与视觉一致；不擅自替换为其他图标库。

---

## 四、PC/H5 结构与设备适配方案

### 4.1 设备判定与防 Hydration 错位

- **直接复用现有 `useDevice()`**：阈值固定 `WIN_W_THRESHOLD = 750`（`currentWidth > 750` 为 PC），与旧站 `comWinW` 完全一致。
- **SSR 阶段**：`server/middleware/device.ts` 按 UA 给出 `estimatedWidth`（手机 375 / 平板 768 / PC 1920），`useDevice()` 据此输出 `isPc`。
- **水合阶段**：`realWidth` 初始为 `0`，SSR 与客户端首次渲染读取同一个 `estimatedWidth`，保证 DOM 树一致；`mounted` 后再监听真实窗口宽度更新 `realWidth`。
- **组件分支规范**：
  - 布局层 `LayoutPcHeader` / `LayoutMobileHeader`、`LayoutPcFooter` / `LayoutMobileTabbar` 使用 `v-if="isPc"` / `v-else`，不要同时渲染两套再靠 CSS 隐藏（避免重复请求、重复 ID 与双重埋点）。
  - Contact Us 表单切换同样以 `useDevice().isPc` 为准，配合 `:key="formKey"` 在提交成功后重建。
  - 纯样式差异（字号、间距、栅格列数）优先用 CSS `@media (max-width: 750px)` / `600px` / `850px` / `1200px`，不引入 JS 判断。

### 4.2 Rem 适配与全局样式隔离

- 旧站同时存在 `rem`（`clientWidth / 19.2` 或 `/ 7.5`）、固定 `px`（政策页最大宽度 1200px）、UnoCSS 原子类（`levelRules.vue`）三套并存模式。
- **不修改 `nuxt.config.ts` 注入新的构建插件**；在 `assets/styles/` 中新增商城样式文件并在现有 CSS 入口或组件内引入：
  1. `assets/styles/shop-theme.css`：定义 `--theme-green: #008016`、`--theme-green-bg: rgba(0, 128, 22, 0.1)`、`--border-color: #ddd` 等 CSS 变量，以及 `.layout-grey`、`.liuhai-placeholder`、安全区 `env(safe-area-inset-bottom)`。
  2. `utils/rem.ts`（客户端插件 `plugins/rem.client.ts` 调用）：复刻旧站 `initFontSizePc`（监听 `resize` / `orientationchange` / `DOMContentLoaded`），SSR 期间 `html` 不设置内联 `font-size`，客户端挂载后生效，避免水合属性冲突。
  3. `.html-fixation` 规则：在 `shop-theme.css` 中定义 `.html-fixation { font-size: 16px !important; }`；`level-rules.vue` 在 `onMounted` 添加、`onUnmounted` 移除（注意使用 `useHead({ htmlAttrs: { class: ... } })` 或挂载后操作，确保离开页面后不影响其他页面 rem）。
- **UnoCSS 处理（`levelRules.vue`）**：原项目依赖 `unplugin-unocss` 运行时类名。Nuxt 底座未安装 UnoCSS 且本阶段禁止新增依赖，因此采用**零依赖等价迁移**：将 `levelRules.vue` 实际使用的原子类（`container mx-auto px-4 py-12`、`flex items-center`、`rounded-xl shadow-card`、`md:text-3xl`、`min-w-[640px]`、`scroll-mt-24` 等）逐一展开为该组件 `<style scoped>` 中的普通 CSS 规则，保留全部视觉效果与 `750px` 响应式覆盖，不引入 UnoCSS 依赖。
- **字体与图标资源**：
  - Font Awesome 6.7.2 CDN 与阿里 iconfont CDN（`//at.alicdn.com/t/c/font_4563088_xztbc7e9o5.css`）：旧站通过 CSS `@import` 加载。为防 SSR 构建阻塞与外部样式污染，将下载后的字体/CSS 放入 `public/` 或 `assets/` 本地引用（若 iconfont 字体文件需保留在线地址，则仅在 `useHead` 客户端/SSR link 中引入并验证 CSP/加载失败兜底）。
  - `flag-icon-css`：仅 Contact Us 表单使用，提取所需样式与国旗 svg 到本地资源，按需加载。
  - 迁移后删除或隔离 `main.css` 中仅用于框架测试页的 `.test-page` / `.badge-*` 等通用类对商城布局的意外影响，确保 `body` 背景与旧站 `#fff` / `#F9F9F9` 一致。

---

## 五、API 与 Pinia Store 迁移策略

### 5.1 API 层规范（复用 `$api`，禁止新建 axios 实例）

统一通过 `const { $api } = useNuxtApp()` 调用，利用现有 `plugins/api.ts` 的 SSR 内网直连、CSR `/dev-api` 代理、Token 透传与 `ApiError` 归一化。新增接口文件集中在 `api/` 目录，按批次实施：

| 目标文件 | 方法签名 | 后端 URL 与方法 | 参数 / 请求头 | 批次归属 |
| --- | --- | --- | --- | --- |
| `api/shop/dict.ts` | `getDictDataType(type)` | `GET /system/dict/data/type/{type}` | `{ withToken: false }` | **B1.4**（About 字典 `cmef_sample_book`） |
| `api/shop/contact.ts` | `getCountryList()` | `GET /resource/country/list` | `{ withToken: false }` | **B1.4**（Contact Us 国家区号） |
| `api/shop/contact.ts` | `submitContactMessage(data)` | `POST /shop/pm/contactUs` | `body: ContactMessagePayload`，`withToken: false` | **B1.4**（Contact Us 提交；测试强制 Mock） |
| `api/shop/category.ts` | `getNavAllTree()` | `GET /shop/pm/productType/ProductTypeTree` | `{ withToken: false }`，**不传 `exNation`** | **B1.5**（分类导航） |
| `api/shop/exchange.ts` | `getLatestExchangeRate(params)` | `GET /shop/pm/rates/getLatest` | `query: { baseCurrency: 'USD', targetCurrency: 'MXN' }`，`withToken: false` | **B1.5**（币种汇率） |
| `api/shop/article.ts` | `getCategorynewsList()` | `GET /shop/pm/articleCategory/listTree` | `{ withToken: false }`，不带 `exNation` | **B1.5**（Footer 文章分类） |

> 旧站 Header 中的 `POST /shop/pm/product/list`（联想搜索）、`/shop/pm/product/inquiryItem`（List 匹配）、`/shop/pm/imgSearch/search`（以图搜图）、`/shop/pm/product/recommend/list`（搜索热词）在 B1 均**不实现**，仅登记在后续商品/搜索阶段计划中。

**请求时机划分**：
- **SSR 预取（`useAsyncData`）**：仅对页面首屏渲染必需且匿名可访问的数据使用（如 B1.5 的分类树 `getNavAllTree`、Footer 文章分类 `getCategorynewsList`）。缓存 key 必须包含 `siteCode`（如 `nav-tree-${siteCode}`）。失败时降级为空数组并记录 `ApiError`，**不阻断静态页 SSR**。
- **客户端触发（`onMounted` / 事件）**：B1.4 的字典读取（`cmef_sample_book`）、国家区号列表（`getCountryList`）、留言提交；B1.5 的汇率刷新（`getLatestExchangeRate`）。避免在服务端为匿名访客预取表单字典。

### 5.2 Pinia Store 设计（基于现有 `stores/` 扩展）

| Store 文件 | 状态（State） | Getters / Actions | 持久化与 SSR 隔离约束 |
| --- | --- | --- | --- |
| `stores/app.ts`（在现有测试字段基础上扩展） | **B1.1**：`currency: 'USD' \| 'MXN'`（初始化为当前站点默认币种）；**B1.5**：`currencyRateObj: { USD: 1, MXN: 20 }`、`navTreeList: NavTreeNode[]`、`navTreeObjId`、`navTreeObj`、`navImgObj` | **B1.1**：`changeCurrency(val)`（仅更新内存状态与组件契约）；**B1.5**：`hydrateCurrencyFromCookie()`、`getNavTreeList()`（带缓存与单飞 Promise）、`fnGetExchangeRate()`、`changeNavImgObj()` | **禁止沿用旧站 `pinia-plugin-persistedstate` 的 `sessionStorage` 全量持久化**。B1.1 不写 Cookie；B1.5 通过 `useCookie` 按站点隔离键名持久化（`path: '/'`，见 6.1）；Store 内不保存 Token、用户信息或表单输入 |
| `stores/dialog.ts`（新增） | `commonDialog: { visible: boolean; type: 'privacy' \| 'terms' \| null; title: string }` | `openCommonDialog(type)`、`closeCommonDialog()` | 纯内存状态，每个 SSR 请求独立实例；仅客户端交互打开 |

> **不创建 `stores/user.ts`**：B1 阶段不存在任何用户态 Store 占位。未迁移的登录、购物车、订单、用户中心入口一律通过 `useShopDeferred().notifyDeferred()` 处理，杜绝伪造登录状态或业务数量。

**分类树索引结构**（B1.5 对齐旧站 `app.ts:119-154`）：
- `NavTreeNode`：`{ id: string | number; label: string; langCode?: string; imgUrl?: string; pic?: string; children?: NavTreeNode[] }`。
- `navTreeObjId`：以 `id` 为键存储节点，并附带祖先链 `crumbsArr: NavTreeNode[]`，供生成多级 slug 与面包屑使用。
- `navTreeObj`：以规范化 `label` 为键存储节点，供后续详情页/列表页反查分类。

### 5.3 公共外链与工具常量（`config/shop-links.ts`）

将旧站 `src/api/dict.ts:429-466` 的 `fnGetLinkOutObj()` 迁移为类型安全的只读常量 `SHOP_EXTERNAL_LINKS`：
- `[0]` WhatsApp：`https://wa.me/+8613073336659`
- `[1]` 邮箱/电话备用：`info@medwish.com` / `+8613073336659`（保持原数组语义或改为具名导出，推荐具名导出 `SHOP_LINKS.whatsapp` 等并保留兼容映射）
- `[2]` Facebook：`https://www.facebook.com/globalb2bmedical/`
- `[3]` Instagram：`https://www.instagram.com/medwishchina/`
- `[4]` X：`https://x.com/Medwish_com`
- `[5]` LinkedIn：`https://www.linkedin.com/company/medwishchina/`
- `[6]` YouTube：`https://www.youtube.com/@medwishchina`
- 其他：`supplierLogin: 'https://www.medwish.com/gys/login'`、`workspaceLogin: 'https://www.medwish.com/system/login'`、`operationManualPdf: 'https://medwish.oss-us-west-1.aliyuncs.com/2025/03/11/99e2eb3716ae40b180a45bf125ce1bb0.pdf'`、`matchingTemplateXlsx: 'https://medwish.oss-us-west-1.aliyuncs.com/2026/03/13/1efe7746a8f04286bfa392fe89aef935.xlsx'`。

埋点函数（`trackWhatsAppClick`、`trackSearchClick`、`trackLanguageSwitch`）：在 `utils/track.ts` 提供轻量安全封装（客户端守卫 + 可选 `window.dataLayer` 推送），不提前迁移整套 `/system/monitor/track/report` 停留时长上报体系。

---

## 六、Main / MX 多站点适配与站内链接规范

### 6.1 多站点适配矩阵（严格对齐已验收底座）

| 维度 | Main（`siteCode = 'main'`，`siteId = 0`） | MX（`siteCode = 'mx'`，`siteId = 1`） | B1 处理方案 |
| --- | --- | --- | --- |
| URL 前缀 | `/`（首页兼容 `/index`） | `/mx`（首页兼容 `/mx/index`） | 11 个页面只建一份 `pages/*.vue`，由 `config/mx-routes.ts` 自动克隆为 `mx-*` 路由；**禁止新建 `pages/mx/` 目录** |
| 默认币种 | `USD`（`$`） | `MXN`（`Mex$`） | **B1.1** 仅从 `SITE_DEFINITIONS[site].currency` 初始化基础状态（不写 Cookie）；**B1.5** 使用 `useCookie` 按站点隔离键名持久化：Main 为 `mw_currency_main`，MX 为 `mw_currency_mx`，**显式设置 `path: '/'`**（因同域子路径 `/` 与 `/mx` 部署，默认 `path` 会导致 Cookie 作用域不一致），避免同域下 Main 与 MX 互相覆盖 |
| 默认语言 | `en`（English） | `es`（Español） | 读取 `site.translate.defaultTargetLanguage`；MX 首次进入自动触发西语翻译（见第七章） |
| `<html lang>` / `og:locale` | `en` / `en_US` | `en` / `en_US`（按底座已批准配置，GT 仅做前端机器翻译，不改源码语言声明） | 由全局 `useSiteSeo()` 统一输出，页面不重复设置 |
| Logo / Footer / 社媒 / WhatsApp | 主站素材与号码 | **与 Main 完全相同**（旧站无 MX 专属 Logo、社媒或 WhatsApp 号码） | 共用同一套资源与 `SHOP_LINKS` |
| 分类树 `ProductTypeTree` | 不传 `exNation` | 不传 `exNation` | 与旧站一致；注意 Main 与 MX 在同一浏览器切换时若共用 `useAsyncData` key，必须将 `siteCode` 纳入缓存 key（如 `nav-tree-${siteCode}`），避免跨站串数据 |
| 商品联想 `product/list` | `exNation: '0'` | `exNation: '1'` | B1 不实施联想搜索，仅登记后续阶段按 `String(site.siteId)` 注入 |
| 汇率接口 | `baseCurrency=USD&targetCurrency=MXN` | 同左 | **B1.5** 实施：兜底汇率 `{ USD: 1, MXN: 20 }`，接口成功后更新 `MXN` 汇率并驱动全站价格联动 |
| 外部后台/供应商链接 | `https://www.medwish.com/system/login`、`/gys/login` | 同左（不带 `/mx`） | 原样保留外链，不拼接 MX 前缀 |
| 结算字典差异（EXW/DDU、PayPal 等） | Main 规则 | MX 规则 | 属后续交易阶段范围，B1 不迁移 |

### 6.2 站内路径与链接规范

1. **统一走 `useSitePath()`**：
   - 所有站内 `<NuxtLink>`、`<a>`（站内）、`navigateTo()`、`router.push()` 的目标路径，必须经过 `useSitePath()` 转换（逻辑路径 `/contact-us` → Main `/contact-us`、MX `/mx/contact-us`）。
   - **禁止**在组件中手写 `site === 'mx' ? '/mx/...' : '/...'` 三元表达式；**禁止**把 `/mx` 硬编码进页面文件。
2. **首页链接**：
   - Logo、H5 Tabbar Home、面包屑 Home 统一跳 `sitePath('/index')`（Main 解析为 `/index` 或 `/`，MX 解析为 `/mx/index`，与旧站 `router.push('/index')` 行为一致，且命中底座 alias）。
3. **分类与搜索链接生成器**（`composables/useShopNavigation.ts`）：
   - 采用“**纯函数构建 URL + 路由可用性守卫执行跳转**”两层设计，保证未迁移页面不跳 404：
     - `buildCategoryUrl(node, siteCode)`（纯函数，供单测与后续阶段直接复用）：
       - 有 `langCode`：拼接 `crumbsArr` slug → `{ path: sitePath('/' + slugs.join('/')), query: {} }`
       - 无 `langCode`：递归收集子树 id → `{ path: sitePath('/product'), query: { id: ids.join(','), titleName: node.label } }`
     - `buildAllCategoriesUrl(siteCode)` → `{ path: sitePath('/product'), query: { pageFlag: 'allproduct' } }`
     - `buildSearchUrl(keyword, siteCode)` → `{ path: sitePath('/product'), query: { pageFlag: 'search', searchVal: keyword } }`
   - `goCategory(node)` / `goAllCategories()` / `goSearch(keyword)`：先通过 `build*` 生成目标路由，再经 `resolveShopRoute` 检查目标是否属于已迁移路由白名单：
     - 11 个静态页与 `/index` 在白名单内 → 正常 `navigateTo()`。
     - `/product`、slug 分类落地页等未迁移路由 → 不执行跳转，调用 `notifyDeferred('category' | 'search')` 轻提示并派发预留事件（附带生成的目标 URL 参数），杜绝 404。
4. **Footer 链接清单**（全部经 `sitePath()`）：
   - `/financing-services`（Financing Services）、`/profiles-add`（Register）：B1 尚未迁移，点击走轻提示 + 预留事件，不打开 404 页。
   - 11 个静态页中 Footer 展示的 10 个链接：`/privacy-policy`、`/transaction-rules`、`/certifications`、`/shipping-policy`、`/about-medwish`、`/contact-us`、`/pntellectual-property-policy`、`/logistics-terms`、`/terms-and-conditions`、`/return-and-refund-policy`（注意：`/level-rules` 在旧站 Header 用户菜单 `Membership and Points` 实际指向 `/grade`，`/level-rules` 主要供会员规则说明引用，B1 保持原入口不变）。
   - 动态文章分类（B1.5 接入）：有 `langCode` → `/blog/<slug>`；无 `langCode` 且 `id == 3` → `/blog/hospital-projects-register`；其余 → `/blog?id=<id>&imgSrc=<pic>`；博客页未迁移前同样走轻提示 + 预留事件。
5. **H5 Tabbar 行为与高亮**：Home 跳 `sitePath('/index')` 并精确匹配高亮；Cart（`/cart`）、Order（`/order`）、Me（`/my`）在 B1 点击时调用 `notifyDeferred('cart' | 'order' | 'account')` 轻提示 + 预留事件，**不跳转 404**；在 11 个静态页上不高亮任何 Tab（与旧站一致）。
6. **页内外链与 D3 修正**：政策页中 `https://www.medwish.com/index` 为旧站写死的 `target="_blank"` 主站首页链接，原样保留；Contact Us 第 50 行地址文本按已批准 **D3** 修正为纯文本（不保留误绑的 `skype:` 链接协议）。

---

## 七、Google Translate 保持原方案兼容处理

### 7.1 原方案机制回顾

- `index.html:308-317`：定义全局回调 `googleTranslateElementInit()`，实例化 `new google.translate.TranslateElement({ pageLanguage: 'en', includedLanguages: 'en,es,fr,pt,zh-CN', autoDisplay: false }, 'google_translate_element')`，异步加载 `//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit`。
- 隐藏容器：`#google_translate_element`（`position: absolute; z-index: -9999; opacity: 0`）；隐藏官方横幅/气泡 CSS：`goog-te-banner-frame`、`iframe.skiptranslate`、`#goog-gt-tt`、`.goog-text-highlight`、`body { top: 0 !important }`。
- 切换方式：查询 `document.querySelector('.goog-te-combo')`，赋值 `combo.value = gglang` 并派发 `new Event('change')`。
- 语言列表固定 5 项：`en`、`es`、`fr`、`pt`、`zh-CN`；原方案**不使用** `localStorage` 存语言，由 Google 脚本自行维护 `googtrans` Cookie。
- **旧站已知缺陷**：`onMounted` 时 `element.js` 常未加载完成，`.goog-te-combo` 不存在导致 `if (!combo) return` 静默失败，MX 首访无法自动切西语。

### 7.2 Nuxt 兼容实现方案（不改变 GT 产品方案，仅修复加载时序）

> **批次安排**：B1.1 仅交付 `LayoutLanguageSwitcher` 的 5 种语言 UI 与 `useGoogleTranslate` 接口契约；本节真实脚本注入、初始化、Cookie 读取与联调统一在 **B1.5** 实施。

1. **脚本与容器注入**：
   - 在 `app.vue`（或公共布局外层，仅初始化一次）通过 `useHead({ script: [...], link: [...] })` 注入 `https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit`（`async: true`），并渲染隐藏容器 `<div id="google_translate_element" aria-hidden="true" />`。
   - 隐藏横幅与气泡的 CSS 放入 `assets/styles/shop-theme.css`，逐字保留旧站规则，防止顶部出现白条挤压布局。
   - 回调挂载：在 `plugins/google-translate.client.ts` 中提前定义 `window.googleTranslateElementInit`，脚本 onload 后 resolve 一个全局单例 Promise（带超时兜底，如 8s），避免回调未定义报错。
2. **Composable 封装与 Main/MX 语言状态同步规则（`composables/useGoogleTranslate.ts`）**：
   - 状态：`currentLang = useState<Gglang>('gt-lang', () => site.translate.defaultTargetLanguage)`、`isReady: Ref<boolean>`、`initializedSiteCode = useState<string | null>('gt-synced-site', () => null)`。
   - **脚本全局只初始化一次**：`plugins/google-translate.client.ts` 在应用生命周期内仅注入一次 `element.js` 并仅实例化一次 `TranslateElement`；PC/H5 Header 切换、SPA 路由跳转及 Main/MX 站点切换均**不重复注入脚本、不重复实例化**。
   - **语言菜单状态同步规则（`syncLanguageForSite()`）**：
     1. **首次进入站点**：读取 Google 官方 `googtrans` Cookie（格式 `/<source>/<target>`，如 `/en/es`）。
        - 若目标语言属于合法白名单 `['en', 'es', 'fr', 'pt', 'zh-CN']`，**以 Cookie 为准**更新 `currentLang` 与语言菜单高亮（若当前页面尚未应用该翻译，则等待 `combo` 就绪后补发一次 `change`）。
        - 若 Cookie 不存在或目标语言非法，**以当前站点默认语言为准**（Main `en`、MX `es`），等待 `combo` 就绪后派发 `change` 并同步菜单高亮。
     2. **Main / MX 站点切换后**：监听 `site.siteCode` 变化（或路由跨越 `/mx` 前缀），重置 `initializedSiteCode` 并重新执行 `syncLanguageForSite()`：优先读取当前生效的 `googtrans` Cookie 同步菜单选中态；若切换后 Cookie 缺失/失效，则回退到新站点的默认语言（Main `en` / MX `es`）。整个过程复用同一个已初始化的 Google Translate 实例，仅更新菜单状态并按需触发 `combo` 的 `change` 事件。
   - **有界重试机制**：若 `combo` 尚未生成，采用 `setTimeout` 轮询（如每 200ms 一次，最多 25 次 / 5s），脚本就绪或超时后停止；杜绝旧站“一次查询不到就放弃”的问题。
   - `switchLanguage(lang)`：用户主动切换语言 → 等待 `combo` 可用 → 设置 `combo.value = lang` → `dispatchEvent(new Event('change'))` → 更新 `currentLang` 菜单高亮 → 触发 `trackLanguageSwitch(lang)`。
3. **SPA 路由切换兼容**：
   - 与旧站一致，依赖 Google 脚本自身的 DOM 监听翻译新渲染内容；不额外引入整页重刷或 `location.reload()`。
   - 对语言切换器自身、Logo 品牌名、表单必填星号等不应翻译的节点添加 `class="notranslate"`（与旧站语言下拉一致）。
4. **降级策略**：
   - 当网络无法访问 `translate.google.com`（如本地开发或受限网络）时，语言菜单仍可点击，等待超时后静默结束，不抛未捕获异常、不阻塞 Header 其他功能。
   - 埋点仅在用户主动切换且翻译触发成功时上报。

---

## 八、SSR、Hydration 与 SEO 处理

### 8.1 SSR 处理规范

1. **静态正文 100% SSR 直出**：11 个页面的标题、条款正文、表格、About 图文、Level Rules 等级表必须在 `curl` 获取的 SSR HTML 中直接可见，不依赖客户端 JS 渲染正文。
2. **异步数据容错**：B1.5 的 Header 分类树、Footer 文章分类通过 `useAsyncData` 在服务端获取；接口超时或返回非 200 时返回空结构，页面主体照常输出，Header 仅隐藏分类条或显示兜底。
3. **客户端专属能力隔离**：
   - Google Translate（B1.5）、rem 计算、字典点击 `window.open`、PDF XHR 下载、Toast/轻提示全部放在 `onMounted`、事件回调或 `<ClientOnly>` 内。
   - 所有 `window` / `document` / `sessionStorage` 访问前必须有 `import.meta.client` 守卫。
4. **SSR 并发请求零污染**：
   - 禁止在模块顶层声明可变的 `let currentUser` / `let navCache` / `let currency` 等共享状态；所有请求级状态必须放在 Pinia Store、`useState` 或 `event.context` 中。
   - 币种 Cookie 读取必须基于当前请求的 `useCookie`，禁止缓存到插件闭包变量；`plugins/api.ts` 仅在单次请求内透传 Cookie/Authorization。

### 8.2 Hydration 稳定性规范

- **设备分支**：统一使用 `useDevice().isPc`，不得在模板中直接读 `window.innerWidth`。
- **随机数与时间**：旧站 `bubbleFlag` 的随机姓名、`Date.now()`、`Math.random()` 严禁在 SSR/首屏渲染期执行（本 11 页默认关闭 `bubbleFlag`；`stores/app.ts` 现有的 `initInstance()` 仅允许在客户端测试页显式调用）。
- **第三方 DOM 篡改**：Google Translate 会在挂载后修改文本节点，因此其初始化必须严格在 `onMounted` 之后，水合完成前不触碰 DOM 文本。
- **表单默认值**：Contact Us PC 表单 `countryPhonenumber: '1'` 与 H5 表单 `countryPhonenumber: ''` 均为固定常量，SSR 与水合一致；国家下拉数据在 `onMounted` 拉取，拉取前列表为空数组。
- **弹窗传送门**：所有 `append-to-body` / `teleport` 组件包在 `<ClientOnly>` 中。
- **验收红线**：浏览器控制台 `Hydration node mismatch` / `Hydration text mismatch` / `There was an error during hydration` 计数必须为 **0**。

### 8.3 SEO 处理规范（对齐已批准 SEO 方案）

1. **全局唯一入口**：`app.vue` 中的 `useSiteSeo()` 是 `<title>`、description、robots、canonical、og:*、twitter:*、`<html lang>` 的唯一来源。页面内**禁止**再次调用 `useSeoMeta` 输出重复标签。
2. **页面元信息配置**：每个静态页通过 `definePageMeta({ seo: { title, description } })` 提供逻辑路径对应的标题与描述：
   - `resolvePageSeoTitle()` 规则：`${rawTitle} | ${siteSeo.titleSuffix}`。
   - 因此 `seo.title` 只填主体部分（如 `'About Medwish.com'`、`'Privacy Policy'`、`'Membership and Points Rules'`），Main 输出 `About Medwish.com | Medwish`，MX 输出 `About Medwish.com | Medwish Mexico`。
   - **已批准 D1**：B1 统一沿用底座已验收的 `titleSuffix`（Main `Medwish`、MX `Medwish Mexico`），**不修改 `config/sites.ts`**，保持全站 SEO 规则统一。
   - **已批准 D2**：`/level-rules` 的 `seo.title` 定为 `Membership and Points Rules`（输出 `Membership and Points Rules | Medwish` / `Membership and Points Rules | Medwish Mexico`）。
3. **Description 配置**：逐字写入 2.5 节表格中的旧站 description（含 Level Rules 误用的 City Partner 文案，不擅自改写业务文案）；`pntellectual-property-policy` 与 `logistics-terms` 旧站无独立 description，沿用底座 `defaultDescription` 兜底。
4. **JSON-LD 结构化数据**：
   - 新建 `composables/useStaticPageJsonLd.ts`，使用 Nuxt 内置 `useHead({ script: [{ key: 'jsonld-static-page', type: 'application/ld+json', innerHTML: ... }] })` 输出。
   - 按 2.5 节输出 `AboutPage` / `ContactPage` / `WebPage` + `Organization`（`@graph` 结构、字段与旧站逐字一致）。
   - `url` 字段优先取 `requestContext.canonicalUrl`（SSR 与水合一致），不使用未守卫的 `window.location.href`，避免旧站 `onMounted` 才插入导致爬虫首屏抓不到的问题。
   - 同时补齐 `pntellectual-property-policy` 与 `logistics-terms` 的 `WebPage` JSON-LD（修复旧站遗漏），若审查要求绝对保守也可关闭（默认补齐）。
5. **Robots 与 Canonical**：11 个页面均为公开可索引页，不设置 `noindex`；Canonical 由底座按可信 Host 与 `/mx` 前缀自动输出。
6. **Sitemap 衔接**：若现有 `server/routes/sitemap.xml.ts` 或 SEO 配置中维护了静态路由清单，需核对 11 个页面（含 `/mx/*`）是否已被覆盖；仅做必要补充，不改动 sitemap 架构。

---

## 九、分批迁移顺序、测试方案与验收标准

### 9.1 分批实施顺序（B1.1 ~ B1.6）

| 批次 | 实施内容 | 主要产出 / 涉及文件 | 前置依赖 |
| --- | --- | --- | --- |
| **B1.1：公共 Layout 骨架、基础 Header/Footer、H5 NavBar、站内路径、SSR 适配** | 主题变量与 rem；`useShopLayout`、`useSitePath` 链接封装与路由可用性守卫；`useShopDeferred`（唯一 Nuxt Hook `shop:deferred` + 轻提示）；`default.vue` 布局；基础 PC/H5 Header 与 Logo；基础分类导航 UI 容器；PC Footer 静态链接/社媒；H5 NavBar 与 Tabbar；WhatsApp、回到顶部、PDF 下载等公共工具；币种 UI、内存基础状态、站点默认币种与接口契约（不写 Cookie）；语言切换 UI 与接口契约 | `layouts/default.vue`、`components/layout/*`、`composables/useShopLayout.ts`、`useShopNavigation.ts`、`useShopDeferred.ts`、`stores/app.ts`（仅币种基础状态）、`stores/dialog.ts`、`plugins/rem.client.ts`、`utils/rem.ts`、`config/shop-links.ts`、`assets/styles/shop-theme.css` | M3.4.2 已验收基线 |
| **B1.2：7 个纯文本政策页面** | Privacy Policy、Terms & Conditions（含 `embedded` 弹窗复用与公共弹窗宿主）、Shipping Policy、Return & Refund Policy、Transaction Rules、Intellectual Property Policy（保留 `pntellectual` URL）、Logistics Terms；逐字迁移正文、表格、SEO 与 JSON-LD | `pages/privacy-policy.vue`、`terms-and-conditions.vue`、`shipping-policy.vue`、`return-and-refund-policy.vue`、`transaction-rules.vue`、`pntellectual-property-policy.vue`、`logistics-terms.vue`、`LayoutCommonDialogHost.vue`、`useStaticPageJsonLd.ts` | B1.1 审查批准 |
| **B1.3：Certifications + Level Rules** | Certifications 4 个文字认证卡片；Level Rules 等级与积分规则表（UnoCSS 原子类零依赖展开、`html-fixation` 生命周期、D2 标题 `Membership and Points Rules`） | `pages/certifications.vue`、`pages/level-rules.vue` | B1.2 审查批准 |
| **B1.4：About + Contact Us** | About 图文、`cmef_sample_book` 动态字典外链；Contact Us 联系方式（地址按 D3 纯文本）、PC/H5 双表单、国家区号接口、H5 国家↔区号双向联动、提交接口与成功重建（测试强制 Mock） | `pages/about-medwish.vue`、`pages/contact-us.vue`、`components/static/ContactMessageForm.vue`、`ContactMessageFormMobile.vue`、`api/shop/dict.ts`、`api/shop/contact.ts`、About/Contact 图片资源 | B1.3 审查批准 |
| **B1.5：分类导航、币种、Google Translate 等公共能力完整接入与联调** | 分类树接口与 Store 索引接入 PC/H5 导航；Footer 动态文章分类；汇率接口与价格联动、`mw_currency_main` / `mw_currency_mx` Cookie 持久化（`path: '/'`）与 Main/MX 隔离；Google Translate 单次脚本注入、有界重试、Cookie 优先与 Main/MX 站点切换语言状态同步 | `api/shop/category.ts`、`exchange.ts`、`article.ts`、`plugins/google-translate.client.ts`、`composables/useGoogleTranslate.ts`、`app.vue`（仅挂 GT 容器）、`stores/app.ts` 扩展 | B1.4 审查批准 |
| **B1.6：整体回归测试与独立验收** | Main/MX × PC/H5 全量回归；SSR/SEO/Hydration 自动化测试；SSR 并发隔离测试；未迁移入口防 404 检查；旧站内容逐项对照表；提交完整测试报告，配合 Kimi 3 独立验收 | `tests/b1-*.test.mjs` 全量补齐、批次测试报告、回归检查清单 | B1.5 审查批准 |

### 9.2 批次门禁与测试报告要求（强制）

1. **逐批推进**：严格按 B1.1 → B1.2 → B1.3 → B1.4 → B1.5 → B1.6 顺序执行，禁止跨批并行开发或提前实现后续批次功能。
2. **批内闭环**：每批完成后，实施方必须完成自测（自动化测试 + `npm run build` + 本批页面浏览器双端检查），修复全部阻塞问题。
3. **测试报告**：每批输出一份简明测试报告（记录批次范围、变更文件清单、执行的测试命令与通过数、SSR/Hydration 检查结果、已知限制与未迁移项说明）。
4. **等待批准**：提交测试报告后**停止执行**，等待项目负责人与 ChatGPT 审查批准；未获批准不得进入下一批。

### 9.3 自动化测试方案（扩展 `tests/`，沿用 `node:test` 零新增依赖）

1. **路由与多站点克隆测试（`tests/b1-static-routes.test.mjs`）**：
   - 校验 11 个逻辑路由在 Main 与 MX 下均存在，name 分别为原名与 `mx-` 前缀，复用同一 `file`。
   - 校验 `pages/mx/` 无残留文件；无重复 path/name；`/pntellectual-property-policy` 拼写未被误改。
2. **站内路径与未迁移入口守卫测试（`tests/b1-shop-navigation.test.mjs`）**：
   - 覆盖 Main/MX 下首页、10 个 Footer 静态链接、有/无 `langCode` 分类 URL 生成、多级 slug 拼接（含 `&` → ` and `）、All Categories URL 生成。
   - 校验未迁移路由（`/product`、`/cart`、`/order`、`/my`、`/login`、`/financing-services`、`/profiles-add`、`/blog*`）经守卫拦截后**不执行 `navigateTo`**，而是触发唯一 Nuxt Hook `shop:deferred`（校验 `feature` / `siteCode` / `path` / `query` 参数）与轻提示（**不跳 404**）。
   - 校验非站内 URL（`https://...`、`mailto:`、`tel:`、`skype:`）不被错误拼接 `/mx`。
3. **币种、汇率与 Cookie 隔离测试（`tests/b1-currency.test.mjs`）**：
   - B1.1：Main 默认 USD、MX 默认 MXN，切换仅更新内存状态且不写 Cookie；B1.5：汇率接口成功/失败（Mock 兜底 20）分支。
   - **Cookie 隔离（B1.5）**：校验 `useCookie` 写入时显式携带 `path: '/'`；同一浏览器分别写入 `mw_currency_main=MXN` 与 `mw_currency_mx=USD` 后，Main 仍读 `MXN`、MX 仍读 `USD`，互不覆盖；非法值回退站点默认币种。
4. **Google Translate 状态机测试（`tests/b1-google-translate.test.mjs`）**：
   - Mock DOM 与 `goog-te-combo` 延迟出现：验证重试成功、超时静默降级。
   - 首次进入无 Cookie 时 Main 默认 `en`、MX 默认 `es`；已有合法 `googtrans` Cookie 时以 Cookie 为准；非法 Cookie 回退站点默认语言。
   - Main ↔ MX 站点切换后重新同步语言菜单状态（Cookie 优先，缺失时回退新站点默认语言）；全程仅注入一次脚本、实例化一次 `TranslateElement`。
5. **Contact Us 表单契约测试（`tests/b1-contact-form.test.mjs`）**：
   - PC 默认区号 `'1'`、H5 默认 `''`；必填校验清单差异；H5 国家↔区号双向联动；地址为纯文本无 `skype:` 包裹。
   - 提交 payload 精确包含 11 个字段且请求路径为 `/shop/pm/contactUs`。
   - **写接口强制 Mock**：通过注入 Mock `$api` / 拦截 `$fetch` 验证请求参数与成功/失败回调，**严禁向线上后端发送真实 POST 请求**；测试环境设置网络守卫，若检测到非 Mock 的真实写请求立即抛错失败。
6. **SSR / SEO 契约测试（`tests/b1-static-seo.test.mjs`）**：
   - 启动 SSR 服务（复用 `tests/helpers/head-contract.mjs` 与 `ssr-harness.mjs`），逐一请求 Main + MX 共 22 个 URL：
     - HTTP 200；`<title>`、description、canonical（`https://www.medwish.com/...` 与 `/mx/...`）、`og:url`、`og:title` 数量均为 1 且值正确。
     - HTML 正文包含各页关键文本（如 `Incoterms 2020`、`One-Star Member`、`CE Marking`），证明 11 页正文 SSR 直出。
     - JSON-LD `<script type="application/ld+json">` 存在、唯一且为合法 JSON，`@type` 与 `Organization` 字段符合 8.3 节。
7. **SSR 并发请求与用户状态隔离测试（`tests/b1-ssr-isolation.test.mjs`）**：
   - 并发发起携带不同 `Cookie`（不同 `mw_currency_main` / `mw_currency_mx` / `shop_Admin-Token` / UA）的 Main 与 MX 请求。
   - 校验响应 HTML、payload 中的币种/设备/站点状态互不串号；匿名请求不输出其他请求的登录态或私有信息。
8. **旧站内容逐项对照检查（`tests/b1-content-parity.test.mjs` + 人工核对表）**：
   - 为 11 个页面建立关键标题、段落数、表格行列数、图片路径与外链清单的断言，防止迁移时漏段、漏表、漏图。

### 9.4 浏览器双端与独立验证（Kimi 3）

- **视口矩阵**：PC `1920×1080`、`1366×768`、`1000×800`（验证 Header 换行断点）；H5 `390×844`（iPhone 安全区）、`375×667`、`750×1000`（边界值）。
- **设备一致性**：手机 UA 直出 H5、平板 UA（768px）直出 PC、桌面 UA 缩窗至 `<=750px` 自动切换 H5。
- **控制台与网络**：22 个 URL 首屏加载 + 客户端路由互跳，Hydration 报错为 0；无 404 静态资源；SSR HTML 与客户端首屏一致。
- **未迁移入口验证**：逐个点击 Login/Register、购物车、收藏、H5 Tabbar Cart/Order/Me、搜索框、分类项、Financing/Register 链接，确认均出现轻提示且不跳转 404，页面无伪造角标或用户数据。
- **公共能力与表单验证**（按批次推进）：分类悬停/抽屉三级跳转、币种切换与刷新保持、GT 5 种语言切换与 MX 首访西语、WhatsApp/社媒外链、Document PDF 下载、Contact Us 双端表单校验/联动/提交成功重置（联调环境需经批准，自动化测试仅用 Mock）。

### 9.5 每批验收标准（DoD）

| 维度 | 验收标准 |
| --- | --- |
| 范围合规 | 未修改 `shop` 源码；未升级 Nuxt；未修改 `package.json` / 新增依赖；未提前实现 B1 暂缓的商品/交易业务；写接口测试全部 Mock |
| 功能与内容完整 | 对照旧站逐项核对无删减：11 页正文/表格/图片完整；Footer 链接齐全；Header 分类/币种/语言/工具栏按批次可用；Contact Us 双端校验、区号联动与提交字段与旧站一致；地址按 D3 为纯文本 |
| 未迁移入口 | 登录、购物车、订单、用户中心、搜索/分类未迁移落地页均走轻提示 + 预留事件，**不跳 404、不伪造登录态或角标数据** |
| SSR 与并发隔离 | 22 个 URL（Main 11 + MX 11）SSR 均返回 200，正文与 SEO 标签在原始 HTML 中直出；并发请求间无 Cookie/币种/站点/用户状态污染；后端读接口异常时页面不崩溃 |
| Hydration | 22 个 URL 首屏与路由切换控制台 Hydration 错误为 0；无 `window is not defined` / `document is not defined` |
| 多站点 | Main `/xxx` 与 MX `/mx/xxx` 内容同源、链接前缀正确；`mw_currency_main` 与 `mw_currency_mx` 隔离；MX 默认币种 `MXN`、默认语言 `es` 生效；无 `pages/mx/` 目录残留 |
| SEO | 每页 `<title>`、description、canonical、`og:*`、JSON-LD 唯一且符合 8.3 节契约；无私有页面误入索引 |
| 批次门禁 | 每批自测通过、测试报告已提交，并获得项目负责人与 ChatGPT 批准后方可进入下一批；B1.6 通过 Kimi 3 独立验收 |

---

## 十、预计涉及文件清单与风险应对

### 10.1 预计新增 / 修改文件清单（实施阶段执行，当前不创建）

**新增文件（按批次归属）**：
- `layouts/default.vue`（修改现有占位布局，**B1.1**）
- `components/layout/`（**B1.1**）：`LayoutPcHeader.vue`、`LayoutMobileHeader.vue`、`LayoutMobileNavBar.vue`、`LayoutPcFooter.vue`、`LayoutMobileTabbar.vue`、`LayoutLogo.vue`、`LayoutSearchBox.vue`、`LayoutCategoryNav.vue`、`LayoutNavAll.vue`、`LayoutNavOne.vue`、`LayoutCategoryDrawer.vue`、`LayoutCurrencySwitcher.vue`、`LayoutLanguageSwitcher.vue`、`LayoutUserEntry.vue`、`LayoutCartEntry.vue`、`LayoutPcFloatToolbar.vue`、`LayoutMobileFloatActions.vue`、`LayoutDeferredFeatureHost.vue`；`LayoutCommonDialogHost.vue`（**B1.2**）
- `components/static/`（**B1.4**）：`ContactMessageForm.vue`、`ContactMessageFormMobile.vue`
- `pages/`：7 个政策页（**B1.2**）、`certifications.vue` 与 `level-rules.vue`（**B1.3**）、`about-medwish.vue` 与 `contact-us.vue`（**B1.4**）
- `composables/`：`useShopLayout.ts`、`useShopNavigation.ts`、`useShopDeferred.ts`（**B1.1**）；`useStaticPageJsonLd.ts`（**B1.2**）；`useGoogleTranslate.ts`（接口契约 B1.1，完整实现 **B1.5**）
- `api/shop/`：`dict.ts`、`contact.ts`（**B1.4**）；`category.ts`、`exchange.ts`、`article.ts`（**B1.5**）
- `stores/dialog.ts`（**B1.1**；**不创建 `stores/user.ts`**）
- `config/shop-links.ts`（**B1.1**）
- `plugins/rem.client.ts`（**B1.1**）、`plugins/google-translate.client.ts`（**B1.5**）
- `utils/rem.ts`、`utils/track.ts`（**B1.1**）
- `assets/styles/shop-theme.css`（**B1.1**）
- `assets/images/static/*`（About 6 张图，**B1.4**）、`assets/images/layout/*`（Logo、Header 图标、Tabbar 图标、支付图、回到顶部图等，**B1.1**）、`assets/images/contact/*`（`hours.png`、`fly.png`，**B1.4**）、`public/fonts/*`（如需本地化 iconfont）
- `tests/`：`b1-static-routes.test.mjs`、`b1-shop-navigation.test.mjs`（**B1.1**）；`b1-content-parity.test.mjs`（随页面批次补充）；`b1-contact-form.test.mjs`（**B1.4**，强制 Mock）；`b1-currency.test.mjs`、`b1-google-translate.test.mjs`（**B1.5**）；`b1-static-seo.test.mjs`、`b1-ssr-isolation.test.mjs`（**B1.6**）

**修改的既有文件（最小化改动）**：
- `stores/app.ts`：扩展币种、汇率、分类树状态（保留现有 SSR 隔离测试字段；按 B1.1 / B1.5 分批扩展）。
- `assets/styles/main.css`：补充引入 `shop-theme.css`，校准全局 `a` 颜色与背景变量，避免测试样式污染商城（**B1.1**）。
- `app.vue`：挂载 Google Translate 隐藏容器与初始化（**B1.5**；**不改动 `useSiteSeo()` 唯一调用**）。
- `tests/run-all.mjs`：按批次注册新增 B1 测试文件。
- `public/`（如已有 `favicon.ico` 或 sitemap 静态清单需补充时按需追加）。

### 10.2 风险点与应对措施

| 风险 | 影响 | 应对措施 |
| --- | --- | --- |
| R1：旧站 UI 组件库（Element Plus + Vant）在 Nuxt 中按需/全局引入差异 | 弹窗、下拉、Toast 样式丢失或 SSR 报错 | 优先用 Vue 原生 + CSS 实现下拉/抽屉/轻提示等轻交互；必须使用的 Vant/Element Plus 组件包 `<ClientOnly>` 并局部引入样式，不新增依赖 |
| R2：分类树与文章分类接口 SSR 超时或跨站缓存污染 | 首屏变慢或 MX 显示 Main 数据 | B1.5 接入时 `useAsyncData` key 强制带 `siteCode`；设置合理超时与空数组降级；分类树接口不传 `exNation`（与旧站一致） |
| R3：Google Translate 脚本加载慢/失败或被浏览器拦截 | MX 首访未切西语、控制台报错 | B1.5 采用有界轮询 + Promise 单例 + 超时静默降级；读取 `googtrans` Cookie 同步高亮；脚本失败不影响其他功能 |
| R4：Rem 动态改写 `html.fontSize` 与 Level Rules `16px` 锁定冲突 | 页面跳转后字号异常放大或缩小 | `plugins/rem.client.ts` 统一调度；`level-rules.vue` 卸载时移除 `html-fixation` 并触发一次 rem 重算；路由切换后校验 |
| R5：UnoCSS 原子类展开遗漏导致 Level Rules 样式走样 | 表格溢出、间距错乱 | 按模板类名建立完整映射清单，PC/H5 截图与旧站逐区块比对 |
| R6：未迁移业务入口（登录/购物车/订单/搜索/分类/博客）误跳 404 或出现伪造数据 | 用户体验受损、违反 D4 约束 | 统一经 `useShopDeferred` 轻提示 + 预留事件与 `useShopNavigation` 路由白名单守卫；自动化测试 + 浏览器逐入口点击验收 |
| R7：Contact Us 测试误连线上后端产生真实留言 | 污染线上业务数据 | 所有写接口测试强制 Mock `$api` / `$fetch`，并加真实网络写请求拦截断言；真实联调须单独申请获批环境 |
| R8：`body * { font-size: var(--responsive-font-size-primary) }` 全局规则污染 | 组件字号被强制放大 | 不照搬旧站该全局通配规则，改为在商城布局根类 `.layout-box` 内精确设置基础字号 |

---

## 十一、已确认决策点与开工准入条件

### 11.1 第一轮审查已确认决策（D1~D4）

- **D1（标题品牌后缀）【已同意】**：11 个静态页统一沿用 Nuxt 已验收的 Main `Medwish`、MX `Medwish Mexico` 标题后缀，不修改底座 SEO 配置（`config/sites.ts` 保持不变）。
- **D2（Level Rules 标题）【已同意】**：`/level-rules` 标题优化为 `Membership and Points Rules`；Description 仍逐字保留旧站原文。
- **D3（Contact Us 地址与 About 外链）【已同意】**：Contact Us 地址文本修正为纯文本，不保留错误的 `skype:` 链接协议；About 页面读取字典 `cmef_sample_book` 首项 `label` 作为动态外链的行为保持旧站逻辑。
- **D4（未迁移入口过渡表现）【已同意】**：未迁移的登录、购物车、订单、用户中心等入口采用轻提示 + 预留事件，不跳转 404，不伪造登录态或业务数据。

### 11.2 开工准入条件

1. 本修订版方案（V2）经项目负责人与 ChatGPT 审查批准。
2. 确认实施期间不修改原始 `shop`、不升级 Nuxt、不新增 npm 依赖、不改动已验收框架中间件；写接口测试一律 Mock。
3. 按 **B1.1 → B1.2 → B1.3 → B1.4 → B1.5 → B1.6** 顺序实施；每批完成后先自测、提交测试报告并等待审查批准，再进入下一批；B1.6 由 Kimi 3 完成独立验收。
