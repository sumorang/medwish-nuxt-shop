<script setup lang="ts">
import type { ArticleCategory } from '~/types/shop'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSitePath } from '~/composables/useSitePath'

defineProps<{
  articleCategories: readonly ArticleCategory[]
  isPc: boolean
}>()

const { goNewsCategory, openSiteEntry } = useShopNavigation()
const { sitePath } = useSitePath()

const handleStatic = (path: string) => {
  void openSiteEntry({ path }, 'account')
}
</script>

<template>
  <section
    class="home-article-strip"
    :class="{ 'is-mobile': !isPc }"
    aria-label="Hospital Solutions and Insights"
    data-testid="home-article-strip"
  >
    <div class="strip-inner">
      <div class="strip-heading">
        <h2 class="strip-title">Hospital Solutions &amp; Insights</h2>
        <p class="strip-sub">Served global 4500+ hospitals and medical institutions</p>
      </div>
      <div class="strip-links">
        <button
          v-for="cat in articleCategories.slice(0, 6)"
          :key="cat.id"
          type="button"
          class="strip-pill"
          :data-testid="`home-article-cat-${cat.id}`"
          @click="goNewsCategory(cat)"
        >
          {{ cat.label }}
        </button>
        <a
          :href="sitePath('/about-medwish')"
          class="strip-pill static-link"
          data-testid="home-strip-about"
          @click.prevent="handleStatic('/about-medwish')"
        >
          About Medwish
        </a>
        <a
          :href="sitePath('/contact-us')"
          class="strip-pill static-link primary"
          data-testid="home-strip-contact"
          @click.prevent="handleStatic('/contact-us')"
        >
          Contact Us
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-article-strip {
  margin-top: 20px;
}

.home-article-strip.is-mobile {
  margin: 12px 12px 16px;
}

.strip-inner {
  background: #ffffff;
  border: 1px solid #e6ece7;
  border-radius: 8px;
  padding: 16px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.home-article-strip.is-mobile .strip-inner {
  padding: 14px;
}

.strip-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #1f2d22;
}

.strip-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: #556458;
}

.strip-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.strip-pill {
  display: inline-flex;
  align-items: center;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid #d5e2d7;
  background: #f6faf7;
  color: #213726;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}

.strip-pill:hover {
  border-color: #008016;
  color: #008016;
  background: #edf7ef;
}

.strip-pill.primary {
  background: #008016;
  border-color: #008016;
  color: #ffffff;
}
</style>
