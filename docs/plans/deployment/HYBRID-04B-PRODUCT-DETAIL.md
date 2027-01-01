# HYBRID-04B · 商品详情 SSR

2027-01-01。开发基线：经 R1/R2 合并独立验收签收的 `medwish-nuxt-shop@a6cb86550b492e43b29373d947c95d12e9291e96`；经 GitHub 远端核对的旧站 `medwish-shop@2d94c81a39933a8fc205543e9913c9303e16430f`（develop 当前指针）。GPT 负责开发，Kimi QA 独立验收，Gemini 暂停写入。此文件为开发前置核对及实现合同，不是完成或生产启用记录。

## 旧站取证与迁移边界

- `src/router/index.ts`：存在固定 `/product-detail` 和末尾 `/:pathMatch(.*)*`；后者由 `src/views/pageResolver.vue` 先按末段 `langCode` 查分类，再按 model 查商品，最后查 `src/api/product.json` 历史映射。`src/composables/useProductDetailPageturns.ts` 优先以分类链与商品 `langCode` 生成 SEO 路径，缺 `langCode` 使用 `/product-detail?id=...`。保留这两种 URL，不把所有未知路径移交 Nuxt。
- `src/views/shop/adapt/product/detail.vue` 及设备分支：图库、名称/型号/品牌、价格、阶梯价、证书、文字说明与属性、配件选择、起售量、评价、推荐、报价对话框、购物车、结算、积分兑换等。这批将真实公开详情信息、价格显示、媒体/描述/规格和推荐优先 SSR 化；选配计算、会员专享/私有商品流程、收藏写入、资料权限确认、报价、加购、Buy Now、积分、结算及支付继续使用已验证的旧 CSR 交接。不能把点击按钮等同于交易成功。旧站存在随机生成评分/评价的逻辑，禁止将其迁入 SSR、伪造评论或加入结构化数据。
- `src/api/shop/common.ts` 的实测源码合同：`GET /shop/pm/product/getDetail`（`id`、`exNation`，旧站可带 token）；`GET /shop/pm/product/seo/{id}`（匿名）；slug 解析 `GET /shop/pm/product/getDetailByModel`（`model`、`exNation`）；推荐 `POST /shop/pm/hospitalSolution/product/recommendations`（`pageNum:1,pageSize:4,productId,exNation`）。推荐是只读 POST，首屏之后加载，不重试、不阻塞 SSR。不新增业务写 API。真实 Java 响应结构与访问权限仍须预发布验证。

## 实现合同

1. **独立 opt-in**：详情开关默认关闭，须与 HYBRID-03 交接开关及网关一致；关闭时保留 HYBRID-04A 原行为。固定 ID URL 和审核过的商品 slug 路径才具备 SSR 归属资格；分类与商品路径不得冲突。未知 slug、历史别名及未批准商品路径仍 CSR；不加 catch-all。生产清单由授权真实商品和分类数据生成，不提交猜测清单。保持 URL 原始重复 query、编码 hash 的既有交接语义，重复/异常 id、积分兑换及明确交易模式保持旧 CSR。保持 MX 独立 Host 的既有测试边界。
2. **交接无循环**：同一商品 SSR 入口与旧 CSR 操作入口必须可明确区分，例如受控的旧详情 query 标志（最终参数名需由实现固定），并由 Node 网关、Nginx 模板、Nuxt 路由、manifest、旧站追加隔离补丁共同认可。禁止开放重定向、外链目标、凭据 query、未知路径接管及 SSR 失败后隐式回放旧站；原旧站工作区只读。已有 HYBRID-03/04A 补丁及回滚行为不改写历史。旧站 CSR 必须能实际打开原交易入口，Logo/返回公开页可回 SSR。
3. **SSR 与数据安全**：在 Nuxt setup 捕获 API 实例及请求级事件；公开 GET 不转发浏览器 token/cookie，不读私有商品或序列化会员数据。详情和 SEO 并行（固定 ID），slug 先解析 ID 再并行，整个关键链路共享有界 SSR 预算（基线 8s），无跨请求数据缓存；全局 API 限制仍 60s。真实不存在/下架按可验证 API 合同 404；后端错误/超时 503 + noindex + Retry-After，不假冒成功。SEO 辅助失败不得使真实商品不可读。切站/快速换商品取消旧请求且忽略迟到响应，匿名水合不重复首取。详细权限不足或异常不得泄露原始响应或凭据。
4. **内容与视觉**：参照固定旧站、Main/MX × PC/H5；用真实数据（无数据不编造），复用 `CatalogProductImage` 已签收的挂载前破图兜底机制，媒体懒加载及首图加载预算。描述 HTML 只能安全清洗后输出，禁止直接渲染未经验证的后端 HTML（脚本、事件属性、危险 URL、内嵌框架等），测试恶意输入；若字段是纯文本则按文本转义。交易入口与私有数据分离。延后部分必须标明/正确交接，未迁移的能力不得声称已实现。
5. **SEO**：遵守 [M3 批准合同](../../architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md)，使用唯一 title、description、canonical（固定 ID 路径保留合法 `id`，slug 不带跟踪 query；MX 独立 Host 规范地址归 `/mx/`）、robots；结构化数据仅输出真实可见且有来源的 Product/Offer 等字段，缺失价格/库存/评级不得猜测，不输出虚构 aggregateRating。失败页不索引；SPA 切换/404 后无旧商品 Head 残留。预发布不索引。

## 一轮交付与独立验收

- 开发先用旧站同一数据 Mock 复核真实接口、路径和 PC/H5 布局，再写代码。至少新增网关归属/回滚、运行时精确路由、旧补丁逐字节与可应用性、生产 Nitro 数据/SEO/错误/安全及图片回归；接入 `test:site`。先完成真实 production `.output` 构建及隔离 SSR，不以源码测试替代生产验证。
- QA 使用固定新 SHA、固定旧站源码与隔离双产物、Mock 做六格 SSR/真实 Chrome；包括固定 ID、批准 slug、未批准/冲突/特殊 URL、匿名及隐私、重复请求、图片水合前失败、切站及并发、404/503、Head 清理、真实交易交接及无循环、开关回滚。运行完整门禁一次（真实浏览器必须执行），关联缺陷再定向复测，不重复此前签收的未受影响专项证据。
- 保持生产默认开关关闭；独立验收后才能签收本批。真实 Nginx、Java、授权账号、第三方登录、支付/退款、真实 URL 清单及旧站同源部署仍属最终预发布门禁。后续 HYBRID-05 资讯 SSR，再统一预发布和上线；不合并 main、不部署、不触碰线上接口。
