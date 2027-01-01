# HYBRID-04A — Product catalogue SSR candidate

2026-12-31. HYBRID-03 accepted at `a63788b8b69b0c236a0c97eea8a6857fe9aa5a1a` on the owner's instruction. Legacy source baseline `medwish-shop@2d94c81a39933a8fc205543e9913c9303e16430f` (latest develop when reviewed).

## Scope and activation

This batch adds publicly readable keyword search results, catalogue lists, CE/FDA activity lists and approved category slug URLs. Brand/solution list modes on /product are supported. The H5 discovery/history/upload page /search, image-search results, /product-solution, product details, quotation/cart/account actions, checkout and payments remain on the legacy CSR site. List cards link to the legacy detail/quotation entry; direct list-cart mutation and opening the original quotation dialog from the list are not implemented here. Verify the detail-side quotation initiation before activation. Pixel-level parity and browser behavior remain QA gates. Do not describe this as full storefront migration.

Both sides are **opt-in**. With defaults off, HYBRID-03 ownership is unchanged. For an isolated lab:

Local development convenience: `pnpm dev` enables both Nuxt catalogue/handoff flags by default, unless explicitly overridden. This applies only to the development configuration; it does not enable the production build, the hybrid gateway or any unreviewed slug inventory. Direct local Nitro has no legacy CSR upstream; full handoff verification still requires the hybrid gateway.

- set Nitro runtime `NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED=true`, `NUXT_PUBLIC_CATALOG_ENABLED=true`, `NUXT_PUBLIC_CATALOG_CATEGORY_PATHS` to the reviewed JSON array;
- Node gateway config: `handoffEnabled: true, catalogEnabled: true, catalogCategoryPaths: [...] `;
- Nginx lab renderer: `HYBRID_CATALOG_CATEGORY_PATHS` same JSON array and `node scripts/render-hybrid-nginx.mjs --handoff --catalog`. Never deploy this lab config directly; real Nginx is still unverified.
- Apply legacy `integrations/legacy/hybrid-03-2d94c81.patch` to the fixed old source, then `integrations/legacy/hybrid-04a-after-hybrid03.patch`, and separately build root/MX artifacts. The second patch retains old image-search navigation on /product?picSearchVal=picSearch and prevents bouncing it into SSR.
- Before enabling, ensure gateway and Nitro use the exact same flags and inventory. Generate the inventory from the authorized real site category tree, review slug-to-category mapping and collisions with real product/other slugs; never add a catch-all. Example mock-only inventory: ["/medical-imaging","/medical-imaging/ultrasound-system"]. No actual category inventory is supplied here.
- Independent MX host continues to have no approved legacy CSR deployment base. Do not activate it for production.

Rollback: disable catalogue ownership and matching Nitro flag together, retaining the HYBRID-03 handoff. For full rollback use the original ssrEnabled:false contract. Never retry a failed SSR request via legacy HTML.

## Data and verification

Anonymous listing SSR uses public read APIs only, no cookie/token forwarding or user ID, with an 8s list/dependency deadline; existing layout requests retain their existing budget and global client/API timeout remains 60s. Public responses are request scoped; no shared catalogue cache. Client after mounting can retrieve authorized member data using legacy raw token, kept out of SSR state. Client switch/unmount cancels catalogue requests and ignores stale scopes. Missing catalogue slug => 404; failed list => 503/noindex and retry UI; valid empty list => 200. Canonical retains content query/page, excludes sorting/tracking on the candidate scope.

Required independent QA: real build, default full suite, the new catalogue tests, 3 entrances x PC/H5 SSR/Chrome, image and text search ownership, brand/CE/FDA/solution modes, page size/sort/pagination/H5 load more, SSR no duplicate anonymous hydration requests, member token read/logout and stale response isolation, price/currency and visual comparison against the fixed legacy version; detail links and rollback. No new transaction writes. The pre-release gate also requires real Java responses, tested accounts, production Nginx/TLS/caching/route configuration and third-party login/payment regression. All live checks require separate authorization.


## Developer evidence at candidate handoff

The existing locked dependency installation was reused. Direct TypeScript and Vue type checks passed; 28 targeted checks passed (catalogue ownership/data contracts, hybrid routing/legacy handoff, site utilities and shop navigation). Vite client and server compilation completed, but final Nitro packaging was stopped by environment safety review for an unapproved telemetry destination. No complete production artifact or full-suite/browser result is asserted. Independent QA must build in its authorized isolated environment without external telemetry, then run the full suite and visual/functional gates above. Catalogue activation remains off by default.

## R1: repair of the rejected 7d66aa4 candidate

Kimi QA rejected 7d66aa47fe124863f7a2697e6bdbba5de05bd2f6: the full build succeeded but all enabled catalogue SSR pages returned 503 (no catalogue API calls); SPA missing-route SEO regressed; Windows autocrlf changed the legacy patch bytes. Original catalogue 3/4, full 190/199 (including one QA resource-contention leaf), evidence in Kimi-QA-HYBRID-04A-REPORT-7d66aa4.md. No acceptance.

R1 captures the H3 request event in the per-Nuxt-app API plugin closure during setup rather than invoking useRequestEvent after an await. No module-level event, cookie or token storage. Hybrid mode still never forwards incoming SSR credentials. The generic catch-all is removed; product.vue is the generated route template and router.options expands only the approved runtime inventory into literal Main/MX route records before router creation, removing the templates entirely with the flags off. Missing URLs again take Nuxt's original unmatched-route error flow; image search remains legacy. The additive legacy patch is pinned -text -diff.

Developer verification: direct tsc/vue-tsc passed, the complete Nuxt/Nitro build and postbuild 6 isolated HTTP checks passed with the locked dependency installation and a local loopback-only process/network guard. The rebuilt production artifact passed six-cell SSR and eight concurrent requests, 404/503/default routing, API context/credential isolation and real Vue Router ownership (6/6 targeted tests). The new enabled-catalogue real-browser three-entry 404 head contract also passed (the seventh case). Windows autocrlf=true checkout preserved patch bytes and the original patch contract test passed. Existing B1/SSR-PERF isolation tests (5/5) and HYBRID-03 production credential isolation (1/1) also passed under the loopback-only guard. Subsequent original SEO browser-suite execution was blocked by the environment safety review for unapproved Visual Studio telemetry; no complete original SEO suite or full regression pass is claimed. Independent QA is required to run the complete catalogue (7 tests) and full regression (expected 202), the original SEO suite and the previously blocked business/visual/performance gates. Activation remains off by default.

## Local acceptance — 2027-01-01

R1 `37bcd21a3d5975437d313aef3e3f14084d9401c8`: Kimi QA built the complete production artifact; catalogue 7/7, SPA SEO 15/15, legacy handoff 5/5, full suite 202/202. Browser business matrix 28/29; the single blocking P1 was a broken initial image whose error fired before hydration. R2 `a6cb86550b492e43b29373d947c95d12e9291e96` changed only the image component and its regression test. Kimi QA install/typecheck/build exit 0, catalogue 8/8, real Chrome image checks 7/7 (four entry/device cells, lazy loading, SPA, stale/fallback errors); P1 closed. The GPT project manager accepts the combined independent evidence, not a new full 203/203 run at R2. Reports: `Kimi-QA-HYBRID-04A-R1-REPORT-37bcd21.md`, `Kimi-QA-HYBRID-04A-R2-REPORT-a6cb865.md`. Actual legacy same-data pixel-level comparison remained limited by the old list returning empty under the common Mock. Real deployment inventory, Nginx, Java, auth and payment gates remain open; all switches remain opt-in. Next batch: [HYBRID-04B](HYBRID-04B-PRODUCT-DETAIL.md).
