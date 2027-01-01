<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatBlogDateParts } from '~/api/shop/blog'
import { slugifyCategoryLabel } from '~/utils/shop-navigation'
import type { BlogCategoryNode, BlogDetailData } from '~/types/blog'
import type { ShopRouteTarget } from '~/types/shop'
import type { SiteCode } from '~/types'
import CatalogProductImage from '~/components/catalog/CatalogProductImage.vue'

const props = defineProps<{
  siteCode: SiteCode
  isPc: boolean
  status: 'ok' | 'missing' | 'error'
  pending: boolean
  article: BlogDetailData | null
  category: BlogCategoryNode | null
  hrefFor: (target: ShopRouteTarget) => string | undefined
}>()

const emit = defineEmits<{
  (e: 'navigate', ev: MouseEvent, target: ShopRouteTarget, allowDynamic?: boolean): void
  (e: 'retry'): void
}>()

const openFaqIndex = ref(0)

const publishedDisplay = computed(() => {
  if (!props.article?.publicationTime) return ''
  return formatBlogDateParts(props.article.publicationTime)?.full || ''
})

const categoryTarget = computed<ShopRouteTarget | null>(() => {
  const cat = props.category
  if (!cat) return null
  if (cat.langCode) {
    const slug = slugifyCategoryLabel(cat.langCode)
    if (slug) return { path: `/blog/${slug}` }
  }
  if (cat.id === '3') return { path: '/blog/hospital-projects-register' }
  return { path: '/blog', query: { id: cat.id } }
})
</script>

<template>
  <article
    class="blog-detail-page"
    :class="isPc ? 'detail-pc' : 'detail-h5'"
    data-testid="blog-detail"
    :data-site-code="siteCode"
    :data-status="pending ? 'pending' : status"
  >
    <div class="detail-container">
      <nav class="detail-crumbs" aria-label="Breadcrumb">
        <a :href="hrefFor({ path: '/index' })" @click="emit('navigate', $event, { path: '/index' }, false)">Home</a>
        <span class="sep" aria-hidden="true">/</span>
        <a :href="hrefFor({ path: '/blog' })" @click="emit('navigate', $event, { path: '/blog' }, false)">Blog</a>
        <template v-if="category && categoryTarget">
          <span class="sep" aria-hidden="true">/</span>
          <a
            :href="hrefFor(categoryTarget)"
            @click="emit('navigate', $event, categoryTarget, Boolean(category.langCode))"
          >
            {{ category.label }}
          </a>
        </template>
        <template v-if="article">
          <span class="sep" aria-hidden="true">/</span>
          <span class="current">{{ article.title }}</span>
        </template>
      </nav>

      <div v-if="pending" class="detail-state" role="status">
        <p>Loading article…</p>
      </div>

      <div v-else-if="status === 'missing'" class="detail-state" role="status" data-testid="blog-detail-missing">
        <h1>Article Not Found</h1>
        <p>Article unavailable. Contact support for details.</p>
        <div class="state-actions">
          <a
            class="btn-primary"
            :href="hrefFor({ path: '/blog' })"
            @click="emit('navigate', $event, { path: '/blog' }, false)"
          >
            Browse Articles
          </a>
          <a
            class="btn-secondary"
            :href="hrefFor({ path: '/contact-us' })"
            @click="emit('navigate', $event, { path: '/contact-us' }, false)"
          >
            Contact Us
          </a>
        </div>
      </div>

      <div v-else-if="status !== 'ok' || !article" class="detail-state" role="status" data-testid="blog-detail-error">
        <h1>Article Temporarily Unavailable</h1>
        <p>Unable to load this article right now. Please try again shortly.</p>
        <div class="state-actions">
          <button type="button" class="btn-primary" @click="emit('retry')">Try Again</button>
          <a
            class="btn-secondary"
            :href="hrefFor({ path: '/blog' })"
            @click="emit('navigate', $event, { path: '/blog' }, false)"
          >
            Browse Articles
          </a>
        </div>
      </div>

      <template v-else>
        <header class="detail-header">
          <h1 class="detail-title">{{ article.title }}</h1>
          <div v-if="publishedDisplay" class="detail-meta">
            <time :datetime="article.publicationTime">{{ publishedDisplay }}</time>
          </div>
        </header>

        <div v-if="article.mainImage" class="detail-hero-img">
          <CatalogProductImage :src="article.mainImage" :alt="article.title" />
        </div>

        <div
          v-if="article.contentHtml"
          class="detail-body"
          :class="{ 'is-ai-body': article.isAiBody }"
          data-testid="blog-detail-body"
          v-html="article.contentHtml"
        />

        <section v-if="article.faq.length" class="detail-faq" data-testid="blog-detail-faq">
          <h2>Frequently Asked Questions</h2>
          <div
            v-for="(item, idx) in article.faq"
            :key="item.name"
            class="faq-item"
            :class="{ open: openFaqIndex === idx }"
          >
            <button
              type="button"
              class="faq-q"
              :aria-expanded="openFaqIndex === idx"
              @click="openFaqIndex = openFaqIndex === idx ? -1 : idx"
            >
              <span>{{ item.name }}</span>
              <span aria-hidden="true">{{ openFaqIndex === idx ? '−' : '+' }}</span>
            </button>
            <div v-show="openFaqIndex === idx" class="faq-a">
              {{ item.text }}
            </div>
          </div>
        </section>

        <footer class="detail-footer">
          <a
            class="back-link"
            :href="hrefFor({ path: '/blog' })"
            @click="emit('navigate', $event, { path: '/blog' }, false)"
          >
            ← Back to All Articles
          </a>
        </footer>
      </template>
    </div>
  </article>
</template>

<style scoped>
.blog-detail-page {
  background: #fff;
  color: #333;
  padding: 24px 0 56px;
}

.detail-container {
  width: 1200px;
  max-width: 96%;
  margin: 0 auto;
  font-size: 16px;
  line-height: 1.7;
}

.detail-crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  color: #666;
  margin-bottom: 16px;
}

.detail-crumbs a {
  color: #008016;
  text-decoration: none;
}

.detail-crumbs a:hover {
  text-decoration: underline;
}

.detail-crumbs .sep {
  color: #aaa;
}

.detail-title {
  margin: 0;
  font-size: 26px;
  line-height: 1.45;
  font-weight: 700;
  color: #222;
}

.detail-h5 .detail-title {
  font-size: 21px;
}

.detail-meta {
  margin-top: 8px;
  font-size: 13px;
  color: #888;
}

.detail-hero-img {
  width: 60%;
  max-width: 720px;
  margin: 18px auto 0;
  overflow: hidden;
  border-radius: 6px;
}

.detail-h5 .detail-hero-img {
  width: 100%;
}

.detail-body {
  padding-top: 18px;
  word-break: break-word;
}

.detail-body :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 4px;
}

.detail-body :deep(h2),
.detail-body :deep(h3),
.detail-body :deep(h4) {
  margin: 22px 0 10px;
  line-height: 1.4;
  color: #222;
}

.detail-body :deep(p) {
  margin: 0 0 14px;
}

.detail-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 16px 0;
}

.detail-body :deep(th),
.detail-body :deep(td) {
  border: 1px solid #e0e0e0;
  padding: 8px 10px;
  text-align: left;
}

.detail-faq {
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid #eee;
}

.detail-faq h2 {
  font-size: 20px;
  margin: 0 0 14px;
}

.faq-item {
  border: 1px solid #e8e8e8;
  border-radius: 6px;
  margin-bottom: 10px;
  overflow: hidden;
}

.faq-q {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  background: #f9faf9;
  border: 0;
  font-size: 15px;
  font-weight: 600;
  color: #222;
  text-align: left;
  cursor: pointer;
}

.faq-a {
  padding: 12px 14px;
  font-size: 14px;
  color: #555;
  background: #fff;
}

.detail-footer {
  margin-top: 32px;
  padding-top: 16px;
  border-top: 1px solid #eee;
}

.back-link {
  color: #008016;
  text-decoration: none;
  font-weight: 600;
  font-size: 14px;
}

.back-link:hover {
  text-decoration: underline;
}

.detail-state {
  padding: 40px 20px;
  text-align: center;
  background: #fafafa;
  border: 1px solid #eee;
  border-radius: 8px;
}

.detail-state h1 {
  font-size: 22px;
  margin: 0 0 10px;
}

.state-actions {
  margin-top: 18px;
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.btn-primary,
.btn-secondary {
  display: inline-block;
  padding: 9px 18px;
  border-radius: 6px;
  text-decoration: none;
  font-size: 14px;
  cursor: pointer;
}

.btn-primary {
  background: #008016;
  color: #fff;
  border: 0;
}

.btn-secondary {
  background: #fff;
  color: #008016;
  border: 1px solid #008016;
}
</style>
