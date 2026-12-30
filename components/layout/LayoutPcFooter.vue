<script setup lang="ts">
import { SHOP_LINKS, SHOP_SOCIAL_LINKS } from '~/config/shop-links'
import botPay from '~/assets/images/layout/bot-pay.png'
import logoLogin from '~/assets/images/layout/logoLogin.png'
import type { ArticleCategory } from '~/types/shop'

withDefaults(
  defineProps<{
    newsCategories?: ArticleCategory[]
  }>(),
  {
    newsCategories: () => [],
  }
)

const { navigateOrDefer, goNewsCategory, resolveSiteTarget } = useShopNavigation()
const { sitePath } = useSitePath()
const { notifyDeferred } = useShopDeferred()

const buyLinks = [
  { label: 'Privacy Policy', path: '/privacy-policy' },
  { label: 'Transaction Rules', path: '/transaction-rules' },
  { label: 'Certifications', path: '/certifications' },
  { label: 'Shipping Policy', path: '/shipping-policy' },
]

const platformLinks = [
  { label: 'About Medwish.com', path: '/about-medwish' },
  { label: 'Contact Us', path: '/contact-us' },
  { label: 'Intellectual Property Policy', path: '/pntellectual-property-policy' },
  { label: 'Logistics Terms', path: '/logistics-terms' },
  { label: 'Terms & Conditions', path: '/terms-and-conditions' },
  { label: 'Return and Refund Policy', path: '/return-and-refund-policy' },
]

function goStatic(path: string) {
  void navigateOrDefer({ path }, 'article')
}

function isMigrated(path: string): boolean {
  return resolveSiteTarget({ path }).migrated
}

function notifyDeferredRegister() {
  void notifyDeferred('register', { path: '/profiles-add' })
}
</script>

<template>
  <footer class="footer-box">
    <div class="footer-cont">
      <div class="footer-main">
        <div class="footer-nav-box">
          <div class="footer-nav-item first">
            <div class="title-box">Medwish.com Project Services</div>
            <a
              v-if="isMigrated('/financing-services')"
              :href="sitePath('/financing-services')"
              class="link-box"
              data-testid="footer-financing"
              @click.prevent="navigateOrDefer({ path: '/financing-services' }, 'financing')"
            >
              Medwish.com Financing Services
            </a>
            <button
              v-else
              type="button"
              class="link-box"
              data-testid="footer-financing"
              @click="navigateOrDefer({ path: '/financing-services' }, 'financing')"
            >
              Medwish.com Financing Services
            </button>
            <button
              v-for="item in newsCategories"
              :key="item.id"
              type="button"
              class="link-box"
              @click="goNewsCategory(item)"
            >
              {{ item.label }}
            </button>
          </div>
          <div class="footer-nav-item">
            <div class="title-box">Buy on Medwish.com</div>
            <button
              type="button"
              class="link-box"
              @click="notifyDeferredRegister"
            >
              Register
            </button>
            <template v-for="link in buyLinks" :key="link.path">
              <a
                v-if="isMigrated(link.path)"
                :href="sitePath(link.path)"
                class="link-box"
                :data-testid="`footer-${link.path.slice(1)}`"
                @click.prevent="goStatic(link.path)"
              >
                {{ link.label }}
              </a>
              <button
                v-else
                type="button"
                class="link-box"
                :data-testid="`footer-${link.path.slice(1)}`"
                @click="goStatic(link.path)"
              >
                {{ link.label }}
              </button>
            </template>
          </div>
          <div class="footer-nav-item">
            <div class="title-box">Platform Information</div>
            <template v-for="link in platformLinks" :key="link.path">
              <a
                v-if="isMigrated(link.path)"
                :href="sitePath(link.path)"
                class="link-box"
                :data-testid="`footer-${link.path.slice(1)}`"
                @click.prevent="goStatic(link.path)"
              >
                {{ link.label }}
              </a>
              <button
                v-else
                type="button"
                class="link-box"
                :data-testid="`footer-${link.path.slice(1)}`"
                @click="goStatic(link.path)"
              >
                {{ link.label }}
              </button>
            </template>
          </div>
        </div>
        <div class="submit-box">
          <div class="title-box">Get social</div>
          <div class="social-box">
            <a
              v-for="social in SHOP_SOCIAL_LINKS"
              :key="social.key"
              class="social-btn"
              data-testid="footer-social"
              :href="social.url"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="social.label"
              :title="social.label"
            >
              <span class="social-icon" :class="`social-${social.icon}`" aria-hidden="true" />
            </a>
          </div>
          <div class="title-box">we accept</div>
          <div class="btn-img">
            <img :src="botPay" alt="Accepted payment methods" />
          </div>
        </div>
      </div>

      <div class="footer-divider" />
      <div class="footer-text">
        <span class="footer-text-img">
          <img :src="logoLogin" alt="Medwish.com" />
        </span>
        <span>© 2018 - 2024 Medwish.com. All rights reserved.</span>
        <LayoutDropdown label="English" title="English" placement="top" class="footer-lang">
          <template #trigger>
            <span class="footer-lang-label">English <span class="footer-lang-arrow" aria-hidden="true" /></span>
          </template>
          <button type="button" class="footer-lang-option">English</button>
        </LayoutDropdown>
      </div>
    </div>
  </footer>
</template>

<style scoped>
@font-face {
  font-family: 'Legacy Shop Icons';
  font-style: normal;
  font-weight: normal;
  font-display: block;
  src: url('~/assets/fonts/icon-shop-diadema.woff2') format('woff2');
}
.footer-box {
  padding: 36px 0 15px;
  font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif;
  background-color: #f9f9f9;
}

.footer-cont {
  width: 1266px;
  max-width: 96%;
  margin: 0 auto;
}

.footer-main {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.footer-nav-box {
  display: grid;
  grid-template-columns: 40% 30% 30%;
  gap: 0;
  flex: 1;
}

.footer-nav-item {
  min-width: 0;
  padding-right: 30px;
  line-height: 20px;
  text-align: left;
}

.title-box {
  margin-bottom: 8px;
  text-transform: capitalize;
  color: #000000;
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
}

.link-box {
  display: block;
  margin-bottom: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(0, 0, 0, 0.6);
  font-size: 14px;
  font-family: inherit;
  line-height: 20px;
  text-align: left;
  text-transform: capitalize;
  cursor: pointer;
  transition: color 0.3s ease, transform 0.3s ease;
}

.link-box:hover {
  color: var(--theme-green);
  transform: translateX(-10px);
}

.submit-box {
  width: 168px;
  flex-shrink: 0;
}

.submit-box .title-box {
  margin-bottom: 12px;
}

.social-box {
  display: flex;
  gap: 10px;
  padding-bottom: 30px;
}

.social-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #1890ff;
  color: #ffffff;
}

.social-icon {
  font-family: 'Legacy Shop Icons';
  font-size: 18px;
  line-height: 1;
}

/* Original font glyphs, matching the legacy footer. */
.social-f::before { content: '\e636'; }
.social-photo::before { content: '\e638'; }
.social-x::before { content: '\e63a'; }
.social-in::before { content: '\e637'; }
.social-video::before { content: '\e639'; }

.btn-img img {
  width: 100%;
}

.footer-divider {
  clear: both;
  height: 1px;
  margin: 60px 0 24px;
  background: #e5e7eb;
}

.footer-text {
  display: flex;
  align-items: center;
  gap: 0;
  color: rgba(0, 0, 0, 0.6);
  font-size: 12px;
  line-height: 36px;
}

.footer-text-img {
  width: 190px;
  flex-shrink: 0;
}

.footer-text-img img {
  display: block;
  width: 100%;
}

.footer-lang {
  margin-left: auto;
  border: 1px solid var(--theme-green);
  border-radius: 4px;
  color: var(--theme-green);
}

.footer-lang-label {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  line-height: 1;
}

.footer-lang-arrow {
  width: 7px;
  height: 7px;
  margin-top: -4px;
  border: solid currentColor;
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
}

.footer-lang :deep(.dropdown-panel) {
  min-width: 100px;
}

.footer-lang-option {
  display: block;
  width: 100%;
  padding: 5px 10px;
  border: 0;
  background: transparent;
  color: var(--theme-green);
  font-size: 14px;
}

@media (max-width: 900px) {
  .footer-main {
    flex-direction: column;
  }

  .submit-box {
    width: 100%;
  }

  .footer-text {
    flex-wrap: wrap;
  }

  .footer-lang {
    margin-left: 0;
  }
}
</style>
