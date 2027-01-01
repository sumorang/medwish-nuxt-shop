<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatBlogDateParts } from '~/api/shop/blog'
import { slugifyCategoryLabel } from '~/utils/shop-navigation'
import type { BlogCategoryNode, BlogListItem } from '~/types/blog'
import type { ShopRouteTarget } from '~/types/shop'
import type { SiteCode } from '~/types'
import CatalogProductImage from '~/components/catalog/CatalogProductImage.vue'

const props = defineProps<{
  siteCode: SiteCode
  isPc: boolean
  status: 'ok' | 'missing' | 'error'
  pending: boolean
  categories: readonly BlogCategoryNode[]
  activeCategory: BlogCategoryNode | null
  items: readonly BlogListItem[]
  total: number
  page: number
  pageSize: number
  searchTitle: string
  bannerImg: string
  h5LoadingMore?: boolean
  h5LoadMoreError?: boolean
  h5Refreshing?: boolean
  h5RefreshError?: boolean
  h5Finished?: boolean
  hrefFor: (target: ShopRouteTarget) => string | undefined
}>()

const emit = defineEmits<{
  (e: 'navigate', ev: MouseEvent, target: ShopRouteTarget, allowDynamic?: boolean): void
  (e: 'search', value: string): void
  (e: 'pageChange', nextPage: number): void
  (e: 'loadMore'): void
  (e: 'refresh'): void
  (e: 'retry'): void
}>()

const searchInput = ref(props.searchTitle)
const mobileCatOpen = ref(false)
const sentinelRef = ref<HTMLElement | null>(null)
const pullStartY = ref<number | null>(null)
const pullDistance = ref(0)
let observer: IntersectionObserver | null = null

watch(
  () => props.searchTitle,
  (val) => { searchInput.value = val }
)

function triggerLoadMoreIfEligible() {
  if (props.isPc || props.pending || props.status !== 'ok') return
  if (props.h5LoadingMore || props.h5Refreshing || props.h5Finished || props.h5LoadMoreError) return
  emit('loadMore')
}

function setupObserver() {
  observer?.disconnect()
  observer = null
  if (import.meta.server || props.isPc || typeof IntersectionObserver === 'undefined') return
  if (!sentinelRef.value) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        triggerLoadMoreIfEligible()
      }
    },
    { rootMargin: '120px' }
  )
  observer.observe(sentinelRef.value)
}

watch(
  [() => props.isPc, sentinelRef],
  () => { setupObserver() }
)

onMounted(() => {
  setupObserver()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})

function onTouchStart(ev: TouchEvent) {
  if (props.isPc || props.h5Refreshing || window.scrollY > 0) return
  const touch = ev.touches[0]
  if (!touch) return
  pullStartY.value = touch.clientY
  pullDistance.value = 0
}

function onTouchMove(ev: TouchEvent) {
  if (pullStartY.value === null || props.isPc || props.h5Refreshing) return
  const touch = ev.touches[0]
  if (!touch) return
  const delta = touch.clientY - pullStartY.value
  if (delta > 0 && window.scrollY <= 0) {
    pullDistance.value = Math.min(96, Math.round(delta * 0.55))
  } else {
    pullDistance.value = 0
  }
}

function onTouchEnd() {
  if (pullStartY.value === null) return
  const shouldRefresh = pullDistance.value >= 60 && !props.h5Refreshing
  pullStartY.value = null
  pullDistance.value = 0
  if (shouldRefresh) {
    emit('refresh')
  }
}

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / Math.max(1, props.pageSize))))

const headingTitle = computed(() => {
  if (props.searchTitle) return `Search: ${props.searchTitle}`
  if (props.activeCategory) return props.activeCategory.label
  return 'Medical Equipment News & Blog'
})

function categoryTarget(cat: BlogCategoryNode): ShopRouteTarget {
  if (cat.langCode) {
    const slug = slugifyCategoryLabel(cat.langCode)
    if (slug) return { path: `/blog/${slug}` }
  }
  if (cat.id === '3') return { path: '/blog/hospital-projects-register' }
  return { path: '/blog', query: { id: cat.id } }
}

function articleTarget(item: BlogListItem): ShopRouteTarget {
  if (item.langCode) return { path: `/blog/${item.langCode}` }
  return { path: '/blog-detail', query: { id: item.id } }
}

function handleCategoryClick(ev: MouseEvent, cat: BlogCategoryNode) {
  mobileCatOpen.value = false
  emit('navigate', ev, categoryTarget(cat), Boolean(cat.langCode))
}

function handleArticleClick(ev: MouseEvent, item: BlogListItem) {
  if (item.webUrl) return
  emit('navigate', ev, articleTarget(item), Boolean(item.langCode))
}

function submitSearch() {
  emit('search', searchInput.value.trim())
}
</script>

<template>
  <section
    class="blog-list-page"
    :class="isPc ? 'blog-pc' : 'blog-h5'"
    data-testid="blog-list"
    :data-site-code="siteCode"
    :data-status="pending ? 'pending' : status"
    :data-page-size="pageSize"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
    <div
      v-if="!isPc && (pullDistance > 0 || h5Refreshing)"
      class="h5-pull-indicator"
      data-testid="blog-h5-pull-status"
      :style="pullDistance > 0 && !h5Refreshing ? { height: `${Math.max(28, pullDistance)}px` } : undefined"
    >
      {{ h5Refreshing ? 'Refreshing articles…' : (pullDistance >= 60 ? 'Release to refresh' : 'Pull down to refresh') }}
    </div>
    <div v-if="bannerImg" class="blog-banner">
      <CatalogProductImage :src="bannerImg" :alt="headingTitle" />
    </div>

    <div class="blog-container">
      <nav class="blog-crumbs" aria-label="Breadcrumb">
        <a :href="hrefFor({ path: '/index' })" @click="emit('navigate', $event, { path: '/index' }, false)">Home</a>
        <span class="sep" aria-hidden="true">/</span>
        <a
          v-if="activeCategory"
          :href="hrefFor({ path: '/blog' })"
          @click="emit('navigate', $event, { path: '/blog' }, false)"
        >
          Blog
        </a>
        <span v-else class="current">Blog</span>
        <template v-if="activeCategory">
          <span class="sep" aria-hidden="true">/</span>
          <span class="current">{{ activeCategory.label }}</span>
        </template>
      </nav>

      <h1 class="blog-heading">{{ headingTitle }}</h1>

      <!-- H5 Category Dropdown + Pull/Button Refresh -->
      <div v-if="!isPc" class="h5-toolbar">
        <div v-if="categories.length" class="h5-cat-bar">
          <button
            type="button"
            class="h5-cat-toggle"
            :aria-expanded="mobileCatOpen"
            @click="mobileCatOpen = !mobileCatOpen"
          >
            <span>{{ activeCategory?.label || 'All Categories' }}</span>
            <span aria-hidden="true">{{ mobileCatOpen ? '▲' : '▼' }}</span>
          </button>
          <ul v-if="mobileCatOpen" class="h5-cat-list">
            <li>
              <a
                :class="{ active: !activeCategory }"
                :href="hrefFor({ path: '/blog' })"
                @click="mobileCatOpen = false; emit('navigate', $event, { path: '/blog' }, false)"
              >
                All Articles
              </a>
            </li>
            <template v-for="cat in categories" :key="cat.id">
              <li>
                <a
                  :class="{ active: activeCategory?.id === cat.id }"
                  :href="hrefFor(categoryTarget(cat))"
                  @click="handleCategoryClick($event, cat)"
                >
                  {{ cat.label }}
                </a>
              </li>
              <li v-for="child in cat.children" :key="child.id" class="sub-item">
                <a
                  :class="{ active: activeCategory?.id === child.id }"
                  :href="hrefFor(categoryTarget(child))"
                  @click="handleCategoryClick($event, child)"
                >
                  {{ child.label }}
                </a>
              </li>
            </template>
          </ul>
        </div>
        <div class="h5-refresh-row">
          <button
            type="button"
            class="h5-refresh-btn"
            data-testid="blog-h5-refresh"
            :disabled="h5Refreshing"
            @click="emit('refresh')"
          >
            {{ h5Refreshing ? 'Refreshing…' : '↻ Refresh' }}
          </button>
          <span v-if="h5RefreshError" class="h5-inline-error" data-testid="blog-h5-refresh-error">
            Refresh failed.
          </span>
        </div>
      </div>

      <div class="blog-layout">
        <!-- PC Left Category Sidebar -->
        <aside v-if="isPc" class="blog-sidebar" aria-label="Article Categories">
          <nav class="cat-nav">
            <a
              class="cat-item"
              :class="{ active: !activeCategory }"
              :href="hrefFor({ path: '/blog' })"
              @click="emit('navigate', $event, { path: '/blog' }, false)"
            >
              <span>All Articles</span>
              <span class="arrow" aria-hidden="true">›</span>
            </a>
            <template v-for="cat in categories" :key="cat.id">
              <template v-if="cat.children.length">
                <div class="cat-group-title" :class="{ active: activeCategory?.id === cat.id }">
                  <span>{{ cat.label }}</span>
                </div>
                <a
                  v-for="child in cat.children"
                  :key="child.id"
                  class="cat-item is-child"
                  :class="{ active: activeCategory?.id === child.id }"
                  :href="hrefFor(categoryTarget(child))"
                  @click="handleCategoryClick($event, child)"
                >
                  <span>{{ child.label }}</span>
                  <span class="arrow" aria-hidden="true">›</span>
                </a>
              </template>
              <a
                v-else
                class="cat-item"
                :class="{ active: activeCategory?.id === cat.id }"
                :href="hrefFor(categoryTarget(cat))"
                @click="handleCategoryClick($event, cat)"
              >
                <span>{{ cat.label }}</span>
                <span class="arrow" aria-hidden="true">›</span>
              </a>
            </template>
          </nav>
        </aside>

        <!-- Main Article Feed -->
        <div class="blog-main">
          <form class="blog-search" role="search" @submit.prevent="submitSearch">
            <input
              v-model="searchInput"
              type="search"
              placeholder="Please enter title"
              aria-label="Search articles by title"
              data-testid="blog-search-input"
            >
            <button type="submit" class="search-btn" data-testid="blog-search-btn">Search</button>
          </form>

          <div v-if="pending" class="blog-state" role="status">
            <p>Loading articles…</p>
          </div>

          <div v-else-if="status === 'error'" class="blog-state" role="status" data-testid="blog-error">
            <p>Unable to load articles right now. Please try again shortly.</p>
            <button type="button" class="btn-retry" @click="emit('retry')">Try Again</button>
          </div>

          <div v-else-if="status === 'missing'" class="blog-state" role="status" data-testid="blog-missing">
            <p>Article category not found.</p>
            <a
              class="btn-retry"
              :href="hrefFor({ path: '/blog' })"
              @click="emit('navigate', $event, { path: '/blog' }, false)"
            >
              View All Articles
            </a>
          </div>

          <div v-else-if="items.length === 0" class="blog-state" role="status" data-testid="blog-empty">
            <p>No articles found.</p>
          </div>

          <template v-else>
            <div class="blog-grid" data-testid="blog-items">
              <article v-for="item in items" :key="item.id || item.title" class="blog-card" data-testid="blog-card">
                <a
                  class="blog-card-link"
                  :href="item.webUrl || hrefFor(articleTarget(item))"
                  :target="item.webUrl ? '_blank' : undefined"
                  :rel="item.webUrl ? 'noopener noreferrer' : undefined"
                  @click="handleArticleClick($event, item)"
                >
                  <div class="card-cover">
                    <CatalogProductImage
                      v-if="item.mainImage"
                      :src="item.mainImage"
                      :alt="item.title"
                    />
                    <div v-else class="cover-placeholder">MedWish Blog</div>
                  </div>
                  <div class="card-meta">
                    <div v-if="formatBlogDateParts(item.publicationTime)" class="date-badge">
                      <span class="year">{{ formatBlogDateParts(item.publicationTime)?.year }}</span>
                      <span class="md">{{ formatBlogDateParts(item.publicationTime)?.monthDay }}</span>
                    </div>
                    <h2 class="card-title">{{ item.title }}</h2>
                  </div>
                </a>
              </article>
            </div>

            <!-- PC Pagination (10 per page) -->
            <nav v-if="isPc && totalPages > 1" class="blog-pagination" aria-label="Pagination" data-testid="blog-pagination">
              <button
                type="button"
                class="page-btn"
                :disabled="page <= 1"
                @click="emit('pageChange', page - 1)"
              >
                Prev
              </button>
              <span class="page-info">Page {{ page }} / {{ totalPages }} ({{ total }} articles)</span>
              <button
                type="button"
                class="page-btn"
                :disabled="page >= totalPages"
                @click="emit('pageChange', page + 1)"
              >
                Next
              </button>
            </nav>

            <!-- H5 Infinite Scroll Append + Failure Recovery (20 per batch) -->
            <div v-else-if="!isPc" ref="sentinelRef" class="h5-feed-footer" data-testid="blog-h5-sentinel">
              <div v-if="h5LoadingMore" class="h5-feed-status" data-testid="blog-h5-loading-more">
                Loading more articles…
              </div>
              <div v-else-if="h5LoadMoreError" class="h5-feed-error" data-testid="blog-h5-load-error">
                <span>Failed to load more articles.</span>
                <button
                  type="button"
                  class="btn-retry-inline"
                  data-testid="blog-h5-retry-more"
                  @click="emit('loadMore')"
                >
                  Retry Load More
                </button>
              </div>
              <div v-else-if="h5Finished" class="h5-feed-status" data-testid="blog-h5-finished">
                No more articles
              </div>
              <button
                v-else
                type="button"
                class="h5-load-more-btn"
                data-testid="blog-h5-load-more"
                @click="emit('loadMore')"
              >
                Load More ({{ items.length }} / {{ total }})
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.blog-list-page {
  background: #fff;
  color: #333;
  padding: 20px 0 48px;
}

.blog-banner {
  max-width: 1200px;
  margin: 0 auto 20px;
  padding: 0 16px;
  max-height: 220px;
  overflow: hidden;
}

.blog-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 16px;
}

.blog-crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  color: #666;
  margin-bottom: 12px;
}

.blog-crumbs a {
  color: #008016;
  text-decoration: none;
}

.blog-crumbs a:hover {
  text-decoration: underline;
}

.blog-crumbs .sep {
  color: #aaa;
}

.blog-heading {
  font-size: 24px;
  line-height: 1.35;
  margin: 0 0 18px;
  color: #222;
}

.blog-layout {
  display: flex;
  gap: 24px;
  align-items: flex-start;
}

.blog-sidebar {
  width: 240px;
  flex-shrink: 0;
}

.cat-nav {
  background: #f6f6f6;
  border-radius: 8px;
  padding: 12px 16px;
  position: sticky;
  top: 20px;
}

.cat-group-title {
  padding: 8px 0 4px;
  font-size: 14px;
  font-weight: 600;
  color: #333;
}

.cat-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  font-size: 14px;
  color: #555;
  text-decoration: none;
  border-bottom: 1px solid #ececec;
}

.cat-item:last-child {
  border-bottom: 0;
}

.cat-item.is-child {
  padding-left: 14px;
}

.cat-item:hover,
.cat-item.active {
  color: #008016;
  font-weight: 600;
}

.blog-main {
  flex: 1;
  min-width: 0;
}

.blog-search {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
}

.blog-search input {
  flex: 1;
  height: 40px;
  padding: 0 12px;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  font-size: 14px;
}

.search-btn {
  height: 40px;
  padding: 0 18px;
  background: #008016;
  color: #fff;
  border: 0;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
}

.blog-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.blog-h5 .blog-grid {
  grid-template-columns: 1fr;
  gap: 16px;
}

.blog-card {
  border: 1px solid #eee;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  transition: box-shadow 0.2s ease;
}

.blog-card:hover {
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
}

.blog-card-link {
  display: block;
  color: inherit;
  text-decoration: none;
}

.card-cover {
  height: 170px;
  overflow: hidden;
  background: #f5f7f5;
}

.cover-placeholder {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #7a8a7a;
  font-size: 14px;
}

.card-meta {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
}

.date-badge {
  flex-shrink: 0;
  width: 68px;
  padding: 4px 6px;
  border: 1px solid #b2b2b2;
  text-align: center;
  color: #666;
}

.date-badge .year {
  display: block;
  font-weight: 600;
  font-size: 15px;
  line-height: 1.2;
}

.date-badge .md {
  display: block;
  font-size: 13px;
  line-height: 1.2;
}

.card-title {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  color: #333;
  font-weight: 500;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-state {
  padding: 40px 20px;
  text-align: center;
  background: #fafafa;
  border: 1px solid #eee;
  border-radius: 8px;
  color: #666;
}

.btn-retry {
  display: inline-block;
  margin-top: 12px;
  padding: 8px 18px;
  background: #008016;
  color: #fff;
  border: 0;
  border-radius: 6px;
  text-decoration: none;
  cursor: pointer;
}

.blog-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  margin-top: 24px;
}

.page-btn {
  padding: 6px 14px;
  border: 1px solid #d9d9d9;
  background: #fff;
  border-radius: 4px;
  cursor: pointer;
}

.page-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.page-info {
  font-size: 13px;
  color: #666;
}

.h5-cat-bar {
  margin-bottom: 14px;
  border: 1px solid #e5e5e5;
  border-radius: 6px;
  background: #fff;
}

.h5-cat-toggle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: transparent;
  border: 0;
  font-size: 14px;
  font-weight: 600;
  color: #008016;
  cursor: pointer;
}

.h5-cat-list {
  list-style: none;
  margin: 0;
  padding: 0 14px 10px;
  border-top: 1px solid #eee;
}

.h5-cat-list li a {
  display: block;
  padding: 8px 0;
  color: #444;
  text-decoration: none;
  font-size: 14px;
}

.h5-cat-list li.sub-item a {
  padding-left: 14px;
}

.h5-cat-list li a.active {
  color: #008016;
  font-weight: 600;
}

.h5-pull-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  font-size: 13px;
  color: #008016;
  background: #f3faf4;
  border-bottom: 1px solid #d9f0dd;
}

.h5-toolbar {
  margin-bottom: 14px;
}

.h5-toolbar .h5-cat-bar {
  margin-bottom: 8px;
}

.h5-refresh-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.h5-refresh-btn {
  padding: 6px 12px;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  background: #fff;
  color: #333;
  font-size: 13px;
  cursor: pointer;
}

.h5-refresh-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.h5-inline-error {
  font-size: 12px;
  color: #c62828;
}

.h5-feed-footer {
  margin-top: 20px;
  padding: 14px 10px;
  text-align: center;
}

.h5-feed-status {
  font-size: 13px;
  color: #777;
}

.h5-feed-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #c62828;
}

.btn-retry-inline,
.h5-load-more-btn {
  padding: 8px 18px;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
}

.btn-retry-inline {
  background: #008016;
  color: #fff;
  border: 0;
}

.h5-load-more-btn {
  background: #fff;
  color: #008016;
  border: 1px solid #008016;
}
</style>
