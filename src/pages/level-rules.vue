<script setup lang="ts">
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '~/config/static-pages-seo'

defineOptions({ name: 'LevelRulesPage' })

const description = STATIC_PAGE_DESCRIPTIONS['/level-rules']

definePageMeta({
  seo: {
    title: 'Membership and Points Rules',
    description,
  },
  shopLayout: {
    navBarTitle: 'Integral rule',
  },
})

// 随路由作用域自动挂载/清理 <html class="html-fixation">：
// SSR 直出与水合首屏均带该类（shop-theme.css 固定 16px !important），离开页面时由 Unhead 自动移除，
// 不会在路由切换后残留污染其他页面的 rem 根字号。
useHead({
  htmlAttrs: {
    class: 'html-fixation',
  },
})

useStaticPageJsonLd({
  name: STATIC_PAGE_JSONLD_NAMES['/level-rules'],
  description,
})
</script>

<template>
  <div class="level-rules" data-testid="static-page-level-rules">
    <!-- Hero Section -->
    <div class="level-top">
      <i class="icon-shop icon-shop-diadema" aria-hidden="true"></i>
      <h3>Membership &amp; Points System</h3>
      <p>Unlock exclusive benefits and rewards with our tiered membership program</p>
    </div>

    <!-- Main Content -->
    <main class="container">
      <!-- Tier Classification Section -->
      <section id="tier" class="section-card mb-8">
        <h2 class="section-title">
          <span class="section-icon-wrap">
            <i class="fa fa-star text-primary"></i>
          </span>
          I. Membership Tier Classification
        </h2>

        <h3 class="sub-title">
          <i class="fa fa-table text-primary mr-2"></i> Tier Standards
        </h3>

        <div class="table-scroll">
          <table class="tier-table">
            <thead>
              <tr class="bg-neutral-100">
                <th class="tier-cell tier-head">Tier</th>
                <th class="tier-cell tier-head">Core Benefits</th>
                <th class="tier-cell tier-head">Upgrade Criteria</th>
              </tr>
            </thead>
            <tbody>
              <tr class="tier-row">
                <td class="tier-cell font-medium">One-Star Member</td>
                <td class="tier-cell">
                  <ul class="benefit-list">
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>100 birthday points</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Access for regular platform promotions</span>
                    </li>
                  </ul>
                </td>
                <td class="tier-cell">Auto-assigned upon registration</td>
              </tr>
              <tr class="tier-row">
                <td class="tier-cell font-medium">Two-Stars Member</td>
                <td class="tier-cell">
                  <ul class="benefit-list">
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>2,000 birthday points</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Access for regular platform promotions</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Dedicated customer service channel</span>
                    </li>
                  </ul>
                </td>
                <td class="tier-cell">Accumulated points ≥ 5,000</td>
              </tr>
              <tr class="tier-row">
                <td class="tier-cell font-medium">Three-Stars Member</td>
                <td class="tier-cell">
                  <ul class="benefit-list">
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>10,000 birthday points</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Access for regular platform promotions</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Dedicated customer service channel</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Priority order delivery service</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Free product logo customization</span>
                    </li>
                  </ul>
                </td>
                <td class="tier-cell">Accumulated points ≥ 20,000</td>
              </tr>
              <tr class="tier-row">
                <td class="tier-cell font-medium">Four-Stars Member</td>
                <td class="tier-cell">
                  <ul class="benefit-list">
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>20,000 birthday points</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Access for regular platform promotions</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>One-on-one dedicated account manager service</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Priority order delivery service</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Annual procurement discount plan</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Free product logo customization</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>10% discount on financial credit annual interest rate</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Extended warranty (2 years)</span>
                    </li>
                  </ul>
                </td>
                <td class="tier-cell">Accumulated points ≥ 50,000</td>
              </tr>
              <tr class="tier-row tier-row-last">
                <td class="tier-cell font-medium">Five-Stars Member</td>
                <td class="tier-cell">
                  <ul class="benefit-list">
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>40,000 birthday points</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>One-on-one dedicated account manager service</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Priority order delivery service</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Annual procurement discount plan</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Annual exclusive customized gifts</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Free product logo customization</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>15% discount on financial credit annual interest rate</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Extended warranty (2 years)</span>
                    </li>
                    <li>
                      <i class="fa fa-check text-secondary"></i>
                      <span>Advance lock-in of exchange rate</span>
                    </li>
                  </ul>
                </td>
                <td class="tier-cell">Accumulated points ≥ 100,000</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 class="sub-title mt-8">
          <i class="fa fa-exchange text-primary mr-2"></i> Tier Promotion/Demotion Rules
        </h3>

        <div class="rule-grid rule-grid-3 gap-4">
          <div class="promo-card promo-card-blue">
            <h4 class="promo-title text-primary">
              <i class="fa fa-arrow-up mr-2"></i> Promotion
            </h4>
            <p>Auto-upgrade at 00:00 next day upon meeting points with email notification.</p>
          </div>

          <div class="promo-card promo-card-yellow">
            <h4 class="promo-title text-amber-700">
              <i class="fa fa-refresh mr-2"></i> Points valid period
            </h4>
            <p>Annual cycle. Failure to maintain points in a year leads to demotion after points are expired.</p>
          </div>

          <div class="promo-card promo-card-red">
            <h4 class="promo-title text-red-700">
              <i class="fa fa-arrow-down mr-2"></i> Demotion
            </h4>
            <p>Loss of original benefits with email notification of new tier details.</p>
          </div>
        </div>

        <h4 class="protection-title">
          <i class="fa fa-shield text-primary mr-2"></i> Demotion Protection Mechanism
        </h4>
        <p>Email reminders sent 30 days and 15 days before cycle end for members below tier points.</p>
      </section>

      <!-- Points Acquisition Section -->
      <section id="acquisition" class="section-card">
        <h2 class="section-title">
          <span class="section-icon-wrap">
            <i class="fa fa-coins text-primary"></i>
          </span>
          II. Points Acquisition Rules
        </h2>

        <div class="rule-grid rule-grid-2 gap-6">
          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-blue-100">
                <i class="fa fa-shopping-cart text-primary text-xl"></i>
              </div>
              <h3 class="info-card-title">Purchases</h3>
            </div>
            <p>1 point for every $10 spent (awarded after shipment).</p>
          </div>

          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-purple-100">
                <i class="fa fa-user-plus text-purple-600 text-xl"></i>
              </div>
              <h3 class="info-card-title">Referrals</h3>
            </div>
            <p>
              100 points per verified referral (monthly cap:1,000). First-order points can be shared with both accounts.
            </p>
          </div>

          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-red-100">
                <i class="fa fa-birthday-cake text-red-600 text-xl"></i>
              </div>
              <h3 class="info-card-title">Birthday Points</h3>
            </div>
            <p>Tier-specific points on login (One Star: 100 → Five Stars: 40,000).</p>
          </div>

          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-green-100">
                <i class="fa fa-calendar-check text-green-600 text-xl"></i>
              </div>
              <h3 class="info-card-title">Check-ins</h3>
            </div>
            <p>5 points/7 days, 20 points/30 days, 100 points/360 days.</p>
          </div>

          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-amber-100">
                <i class="fa fa-user-circle text-amber-600 text-xl"></i>
              </div>
              <h3 class="info-card-title">Profile Completion</h3>
            </div>
            <p>50 points for verified basic info.</p>
          </div>

          <div class="info-card scale-hover">
            <div class="info-card-head">
              <div class="circle-icon bg-teal-100">
                <i class="fa fa-comment text-teal-600 text-xl"></i>
              </div>
              <h3 class="info-card-title">Reviews</h3>
            </div>
            <p>10 points for approved reviews with text and photos.</p>
          </div>
        </div>
      </section>

      <!-- Points Redemption Section -->
      <section id="redemption" class="section-card">
        <h2 class="section-title">
          <span class="section-icon-wrap">
            <i class="fa fa-exchange-alt text-primary"></i>
          </span>
          III. Points Redemption Rules
        </h2>

        <div class="rule-grid rule-grid-3 gap-6">
          <div class="redeem-card redeem-card-blue scale-hover">
            <div class="redeem-icon text-primary">
              <i class="fa fa-shopping-bag"></i>
            </div>
            <h3 class="redeem-title">Order Deduction</h3>
            <p class="mb-4">20 points = $1 (max 30% of order).</p>
            <div class="redeem-footer border-blue-100">
              <span class="text-sm text-blue-600 font-medium">
                <i class="fa fa-info-circle mr-1"></i>
                Auto-calculated during checkout
              </span>
            </div>
          </div>

          <div class="redeem-card redeem-card-purple scale-hover">
            <div class="redeem-icon text-purple-600">
              <i class="fa fa-gift"></i>
            </div>
            <h3 class="redeem-title">Points Zone</h3>
            <p class="mb-4">Dedicated store for medical products with limited hot items.</p>
            <div class="redeem-footer border-purple-100">
              <span class="text-sm text-purple-600 font-medium">
                <i class="fa fa-bell mr-1"></i>
                Set alerts for restocked items
              </span>
            </div>
          </div>

          <div class="redeem-card redeem-card-green scale-hover">
            <div class="redeem-icon text-green-600">
              <i class="fa fa-money-bill-wave"></i>
            </div>
            <h3 class="redeem-title">Cash Withdrawal</h3>
            <p class="mb-4">100 points = $5 (min $100, 3x/month).</p>
            <div class="redeem-footer border-green-100">
              <span class="text-sm text-green-600 font-medium">
                <i class="fa fa-clock mr-1"></i>
                3-5 business day processing
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- Points Validity Section -->
      <section id="validity" class="section-card">
        <h2 class="section-title">
          <span class="section-icon-wrap">
            <i class="fa fa-calendar text-primary"></i>
          </span>
          IV. Points Validity &amp; Inquiry
        </h2>

        <div class="rule-grid rule-grid-2 gap-6">
          <div class="validity-card">
            <h3 class="validity-title">
              <i class="fa fa-hourglass-half text-amber-600 mr-2"></i> Validity
            </h3>
            <div class="validity-row">
              <div class="circle-icon bg-amber-100 flex-shrink-0 font-size-22">
                <i class="fa fa-calendar-times text-amber-600"></i>
              </div>
              <div>
                <p>Points expire 12 months after acquisition.</p>
              </div>
            </div>
            <div class="flex items-center">
              <div class="circle-icon bg-amber-100 flex-shrink-0 font-size-22">
                <i class="fa fa-envelope text-amber-600"></i>
              </div>
              <div>
                <p>Email reminders sent 30 days and 7 days before expiration.</p>
              </div>
            </div>
          </div>

          <div class="validity-card">
            <h3 class="validity-title">
              <i class="fa fa-search text-primary mr-2"></i> Inquiry
            </h3>
            <div class="validity-row">
              <div class="circle-icon bg-blue-100 flex-shrink-0 font-size-22">
                <i class="fa fa-user-circle text-primary"></i>
              </div>
              <div>
                <p>View details in "My Points" under Personal Center.</p>
              </div>
            </div>
            <div class="flex items-center">
              <div class="circle-icon bg-blue-100 flex-shrink-0 font-size-22">
                <i class="fa fa-history text-primary"></i>
              </div>
              <div>
                <p>Track points history, usage, and balances.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Terms Section -->
      <section id="terms" class="section-card">
        <h2 class="section-title">
          <span class="section-icon-wrap">
            <i class="fa fa-file-text text-primary"></i>
          </span>
          V. Terms &amp; Conditions
        </h2>

        <div class="terms-list">
          <div class="term-item">
            <h3 class="term-title">Registration</h3>
            <p>Registration implies acceptance of rules.</p>
          </div>

          <div class="term-item">
            <h3 class="term-title">Rule Modifications</h3>
            <p>Company reserves right to modify rules; updates via platform notice.</p>
          </div>

          <div class="term-item">
            <h3 class="term-title">Governing Law</h3>
            <p>
              Governing Law: The laws of the People's Republic of China. Jurisdiction: The court at the location of the company entity shall have
              jurisdiction over any disputes.
            </p>
          </div>

          <div class="term-item">
            <h3 class="term-title">Supplemental Rules</h3>
            <p>Company may supplement rules for unaddressed matters.</p>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
/*
 * 旧站 UnoCSS 原子类零依赖等价展开（presetUno + 旧站 unocss.ts 自定义 theme/shortcuts）。
 * 根节点显式锁定旧站 body 12px 基础字号与 preflight 1.5 行高，配合 <html class="html-fixation">（16px）
 * 确保 1rem = 16px，在任何窗口宽度下字号、间距均与旧站一致。
 */
@font-face {
  font-family: 'Font Awesome 6 Free';
  font-style: normal;
  font-weight: 900;
  font-display: block;
  src: url('../assets/fonts/fa-solid-900.woff2') format('woff2');
}
@font-face {
  font-family: 'icon-shop';
  font-style: normal;
  font-weight: normal;
  font-display: block;
  src: url('../assets/fonts/icon-shop-diadema.woff2') format('woff2');
}

.level-rules {
  --neutral-50: #f9fafb;
  --neutral-100: #f9fafb;
  --neutral-200: #f3f4f6;
  --neutral-700: #4b5563;
  --neutral-800: #1f2937;
  font-size: 12px;
  line-height: 1.5;
  color: var(--neutral-800);
  background-color: #ffffff;
}
.level-rules ul {
  list-style: none;
}
.level-rules p {
  color: var(--neutral-700);
}

/* 图标字体（与旧站 FA 6.7.2 / icon-shop 码点一致） */
.fa {
  display: inline-block;
  font-family: 'Font Awesome 6 Free';
  font-style: normal;
  font-variant: normal;
  font-weight: 900;
  line-height: 1;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
}
.fa-star::before { content: '\f005'; }
.fa-table::before { content: '\f0ce'; }
.fa-check::before { content: '\f00c'; }
.fa-exchange::before { content: '\f0ec'; }
.fa-arrow-up::before { content: '\f062'; }
.fa-refresh::before { content: '\f021'; }
.fa-arrow-down::before { content: '\f063'; }
.fa-shield::before { content: '\f132'; }
.fa-coins::before { content: '\f51e'; }
.fa-shopping-cart::before { content: '\f07a'; }
.fa-user-plus::before { content: '\f234'; }
.fa-birthday-cake::before { content: '\f1fd'; }
.fa-calendar-check::before { content: '\f274'; }
.fa-user-circle::before { content: '\f2bd'; }
.fa-comment::before { content: '\f075'; }
.fa-exchange-alt::before { content: '\f362'; }
.fa-shopping-bag::before { content: '\f290'; }
.fa-gift::before { content: '\f06b'; }
.fa-money-bill-wave::before { content: '\f53a'; }
.fa-info-circle::before { content: '\f05a'; }
.fa-bell::before { content: '\f0f3'; }
.fa-clock::before { content: '\f017'; }
.fa-calendar::before { content: '\f133'; }
.fa-hourglass-half::before { content: '\f252'; }
.fa-calendar-times::before { content: '\f273'; }
.fa-envelope::before { content: '\f0e0'; }
.fa-search::before { content: '\f002'; }
.fa-history::before { content: '\f1da'; }
.fa-file-text::before { content: '\f15c'; }
.icon-shop-diadema::before {
  font-family: 'icon-shop';
  font-style: normal;
  font-weight: normal;
  content: '\e643';
}

/* 主题色覆盖（对齐旧站 scoped SCSS：蓝色主色覆盖为商城绿） */
.text-primary,
.text-blue-600 {
  color: var(--theme-green);
}
.bg-blue-50,
.bg-blue-100 {
  background-color: var(--theme-green-bg);
}
.text-secondary { color: #36d399; }
.text-purple-600 { color: #9333ea; }
.text-red-600 { color: #dc2626; }
.text-green-600 { color: #16a34a; }
.text-amber-600 { color: #d97706; }
.text-amber-700 { color: #b45309; }
.text-red-700 { color: #b91c1c; }
.text-teal-600 { color: #0d9488; }

/* 间距与通用工具类展开 */
.flex { display: flex; }
.items-center { align-items: center; }
.flex-shrink-0 { flex-shrink: 0; }
.mr-1 { margin-right: 0.25rem; }
.mr-2 { margin-right: 0.5rem; }
.mr-4 { margin-right: 1rem; }
.mb-4 { margin-bottom: 1rem; }
.mt-8 { margin-top: 2rem; }
.gap-4 { gap: 1rem; }
.gap-6 { gap: 1.5rem; }
.font-medium { font-weight: 500; }
.font-size-22 { font-size: 22px; }
.text-sm { font-size: 0.875rem; line-height: 1.25rem; }
.text-xl { font-size: 1.25rem; line-height: 1.75rem; }

/* Hero（旧站 .level-top） */
.level-top {
  overflow: hidden;
  background: linear-gradient(90deg, rgb(78 194 164 / 90%) 0%, rgb(22 133 36 / 87%) 100%);
  color: #fff;
  text-align: center;
  padding: 42px 5px;
  position: relative;
}
.level-top h3 {
  font-size: 36px;
  /* 旧站 font-line-1 未定义（font.scss 为 .font-line-1-0），实际命中 ruoyi.scss 全局 h3 { line-height: 1.1 } */
  line-height: 1.1;
  /* 旧站 vant/lib/index.css 全局重置 h1~h6 margin: 0，与 Nuxt main.css 一致 */
  margin-top: 0;
  font-weight: bold;
  text-shadow: rgba(0, 0, 0, 0.6) 0px 2px 4px;
  margin-bottom: 16px;
}
.level-top p {
  font-size: 18px;
  color: #fff;
}
.level-top i {
  position: absolute;
  top: 0;
  right: -120px;
  transform: translateX(-50%);
  font-size: 180px;
  color: rgba(255, 255, 255, 0.1);
  z-index: 0;
}

/* 容器（container mx-auto px-4 py-12 + UnoCSS 响应式 max-width） */
.container {
  width: 100%;
  margin-left: auto;
  margin-right: auto;
  padding: 3rem 1rem;
}
@media (min-width: 640px) {
  .container { max-width: 640px; }
}
@media (min-width: 768px) {
  .container { max-width: 768px; }
}
@media (min-width: 1024px) {
  .container { max-width: 1024px; }
}
@media (min-width: 1280px) {
  .container { max-width: 1280px; }
}
@media (min-width: 1536px) {
  .container { max-width: 1536px; }
}

/* 章节卡片（section-spacing scroll-mt-24 + bg-white rounded-xl shadow-card p-6 md:p-8 transform transition-custom） */
.section-card {
  scroll-margin-top: 6rem;
  margin-bottom: 3rem;
  padding: 1.5rem;
  background-color: #ffffff;
  border-radius: 0.75rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.section-card.mb-8 {
  margin-bottom: 2rem;
}
.section-title {
  display: flex;
  align-items: center;
  margin-bottom: 1.5rem;
  font-size: 1.5rem;
  line-height: 2rem;
  font-weight: 700;
  color: var(--neutral-800);
}
.section-icon-wrap {
  display: inline-block;
  width: 2.5rem;
  height: 2.5rem;
  margin-right: 0.75rem;
  border-radius: 9999px;
  background-color: var(--theme-green-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.sub-title {
  display: flex;
  align-items: center;
  margin-bottom: 1rem;
  font-size: 1.25rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}

/* 等级表格（w-full min-w-[640px]） */
.table-scroll {
  overflow-x: auto;
}
.tier-table {
  width: 100%;
  min-width: 640px;
  border-collapse: collapse;
}
.tier-cell {
  padding: 1rem 1.5rem;
  text-align: left;
  vertical-align: top;
}
.tier-head {
  font-weight: 600;
  color: var(--neutral-700);
  border-bottom: 1px solid var(--neutral-200);
  vertical-align: middle;
}
.bg-neutral-100 {
  background-color: var(--neutral-100);
}
.tier-row {
  border-bottom: 1px solid var(--neutral-200);
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;
}
.tier-row-last {
  border-bottom: 0;
}
.tier-row:hover {
  background-color: var(--neutral-50);
}
.benefit-list li {
  display: flex;
  align-items: flex-start;
}
.benefit-list li + li {
  margin-top: 0.25rem;
}
.benefit-list .fa-check {
  margin-top: 0.25rem;
  margin-right: 0.5rem;
  flex-shrink: 0;
}

/* 升降级规则卡片 */
.rule-grid {
  display: grid;
}
.promo-card {
  padding: 1rem;
  border-radius: 0.5rem;
  border-left: 4px solid transparent;
}
.promo-card p {
  color: var(--neutral-700);
}
.promo-card-blue {
  background-color: var(--theme-green-bg);
  border-left-color: var(--theme-green);
}
.promo-card-yellow {
  background-color: #fefce8;
  border-left-color: #f59e0b;
}
.promo-card-red {
  background-color: #fef2f2;
  border-left-color: #ef4444;
}
.promo-title {
  display: flex;
  align-items: center;
  margin-bottom: 0.5rem;
  font-size: 12px;
  font-weight: 600;
}
.protection-title {
  display: flex;
  align-items: center;
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}

/* 积分获取卡片 */
.info-card {
  padding: 1.25rem;
  border-radius: 0.5rem;
  background-color: var(--neutral-50);
}
.info-card-head {
  display: flex;
  align-items: center;
  margin-bottom: 1rem;
}
.circle-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  margin-right: 1rem;
  border-radius: 9999px;
}
.info-card-title {
  font-size: 1.125rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}
.bg-purple-100 { background-color: #f3e8ff; }
.bg-red-100 { background-color: #fee2e2; }
.bg-green-100 { background-color: #dcfce7; }
.bg-amber-100 { background-color: #fef3c7; }
.bg-teal-100 { background-color: #ccfbf1; }

/* 积分兑换卡片 */
.redeem-card {
  padding: 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid transparent;
}
.redeem-card-blue {
  background-color: var(--theme-green-bg);
  border-color: #dbeafe;
}
.redeem-card-purple {
  background-color: #faf5ff;
  border-color: #f3e8ff;
}
.redeem-card-green {
  background-color: #f0fdf4;
  border-color: #dcfce7;
}
.redeem-icon {
  margin-bottom: 1rem;
  font-size: 2.25rem;
  line-height: 2.5rem;
}
.redeem-title {
  margin-bottom: 0.75rem;
  font-size: 1.25rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}
.redeem-footer {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid;
}
.border-blue-100 { border-color: #dbeafe; }
.border-purple-100 { border-color: #f3e8ff; }
.border-green-100 { border-color: #dcfce7; }

/* 有效期与查询卡片 */
.validity-card {
  padding: 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid var(--neutral-200);
  background-color: var(--neutral-50);
}
.validity-title {
  display: flex;
  align-items: center;
  margin-bottom: 1rem;
  font-size: 1.25rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}
.validity-row {
  display: flex;
  align-items: center;
  margin-bottom: 1rem;
}

/* 条款列表 */
.term-item {
  padding-left: 1rem;
  border-left: 4px solid var(--theme-green);
}
.term-item + .term-item {
  margin-top: 1.5rem;
}
.term-title {
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
  line-height: 1.75rem;
  font-weight: 600;
  color: var(--neutral-800);
}

/* scale-hover shortcut: hover:scale-105 transition-all duration-300 */
.scale-hover {
  transition: all 0.3s;
}
.scale-hover:hover {
  transform: scale(1.05);
}

@media (min-width: 768px) {
  .section-card {
    padding: 2rem;
  }
  .section-title {
    font-size: 1.875rem;
    line-height: 2.25rem;
  }
  .rule-grid-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .rule-grid-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* 旧站 750px 设备断点覆盖（与 useDevice() 的 winW <= 750 一致） */
@media (max-width: 750px) {
  .level-top {
    padding: 1.3rem 5px 1.3rem;
  }
  .level-top h3 {
    font-size: 1.2rem;
    margin-bottom: 0.8rem;
    text-shadow: none;
  }
  .level-top p {
    font-size: 0.6rem;
  }
  .level-top i {
    font-size: 100px;
    right: -60px;
  }
  .level-rules .section-title {
    font-size: 1rem;
  }
  .level-rules .sub-title,
  .level-rules .redeem-title,
  .level-rules .validity-title,
  .level-rules .fa.text-xl {
    font-size: 0.8rem;
  }
  .level-rules .container {
    padding-top: 1rem;
    padding-bottom: 1rem;
  }
  .level-rules .section-card:last-child {
    margin-bottom: 0;
  }
}
</style>
