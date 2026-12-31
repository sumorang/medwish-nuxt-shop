# HYBRID-04A — Product catalogue SSR candidate

2026-12-31. HYBRID-03 accepted at `a63788b8b69b0c236a0c97eea8a6857fe9aa5a1a` on the owner's instruction. Legacy source baseline `medwish-shop@2d94c81a39933a8fc205543e9913c9303e16430f` (latest develop when reviewed).

## Scope and activation

This batch adds publicly readable keyword search results, catalogue lists, CE/FDA activity lists and approved category slug URLs. Brand/solution list modes on /product are supported. The H5 discovery/history/upload page /search, image-search results, /product-solution, product details, quotation/cart/account actions, checkout and payments remain on the legacy CSR site. List cards link to the legacy detail/quotation entry; direct list-cart mutation and opening the original quotation dialog from the list are not implemented here. Verify the detail-side quotation initiation before activation. Pixel-level parity and browser behavior remain QA gates. Do not describe this as full storefront migration.

Both sides are **opt-in**. With defaults off, HYBRID-03 ownership is unchanged. For an isolated lab:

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
