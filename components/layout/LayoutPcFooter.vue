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
              <svg v-if="social.icon === 'f'" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.3-1.5 1.6-1.5h1.6V3.6c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.3H7.6V13h2.7v8h3.2z"/></svg>
              <svg v-else-if="social.icon === 'photo'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>
              <svg v-else-if="social.icon === 'x'" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.4L5.1 21H2l7.3-8.3L1.7 3h6.4l4.4 5.9L17.8 3zm-1.1 16.1h1.7L7.1 4.8H5.3l11.4 14.3z"/></svg>
              <svg v-else-if="social.icon === 'in'" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M6.5 8.5H3.8V21h2.7V8.5zM5.1 3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm4.1 5.5V21h2.7v-6.8c0-1.8.9-2.7 2.3-2.7s2.1.9 2.1 2.7V21h2.7v-7.2c0-3.2-1.5-5-4.1-5-1.5 0-2.5.7-3 1.6V8.5H9.2z"/></svg>
              <svg v-else viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8zM10 15.2V8.8l5.2 3.2-5.2 3.2z"/></svg>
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
        <div class="footer-lang">
          <span>English</span>
          <span aria-hidden="true">▾</span>
        </div>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.footer-box {
  padding: 36px 0 15px;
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
  gap: 24px;
}

.footer-nav-box {
  display: grid;
  grid-template-columns: 1.33fr 1fr 1fr;
  gap: 30px;
  flex: 1;
}

.title-box {
  margin-bottom: 10px;
  color: #000000;
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
}

.link-box {
  display: block;
  margin-bottom: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(0, 0, 0, 0.6);
  font-size: 14px;
  font-family: inherit;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
  transition: color 0.15s ease;
}

.link-box:hover {
  color: var(--theme-green);
}

.submit-box {
  width: 168px;
  flex-shrink: 0;
}

.social-box {
  display: flex;
  gap: 10px;
  padding-bottom: 16px;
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

.btn-img img {
  width: 100%;
}

.footer-divider {
  clear: both;
  height: 1px;
  margin: 24px 0 12px;
  background: #e5e7eb;
}

.footer-text {
  display: flex;
  align-items: center;
  gap: 16px;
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
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 2px 10px;
  border: 1px solid var(--theme-green);
  border-radius: 4px;
  color: var(--theme-green);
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
