import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const vue = require('vue')
const { parse, compileScript } = require('vue/compiler-sfc')
const { transformSync } = require('esbuild')
const root = resolve(import.meta.dirname, '..')
const allFallback = '/assets/navAll.webp'
const itemFallback = '/assets/productImg.jpg'

function compileComponent(file, stubs) {
  const filename = resolve(root, file)
  const parsed = parse(readFileSync(filename, 'utf8'), { filename })
  assert.deepEqual(parsed.errors, [])
  const script = compileScript(parsed.descriptor, { id: file, inlineTemplate: true })
  const { code } = transformSync(script.content, { loader: 'ts', format: 'cjs' })
  const mod = { exports: {} }
  const load = id => {
    if (id === 'vue') return vue
    assert.ok(Object.hasOwn(stubs, id), 'Unexpected dependency: ' + id)
    return stubs[id]
  }
  // LayoutNavAll uses Nuxt's Vue auto-imports; reproduce only those imports.
  new Function('require', 'module', 'exports', 'ref', 'computed', 'watch', code)(
    load, mod, mod.exports, vue.ref, vue.computed, vue.watch
  )
  return mod.exports.default
}

function createMemoryRenderer() {
  const element = tag => ({ tag, props: {}, dataset: {}, style: {}, children: [], parent: null })
  const detach = node => {
    if (node.parent) {
      node.parent.children = node.parent.children.filter(child => child !== node)
      node.parent = null
    }
  }
  const renderer = vue.createRenderer({
    createElement: element,
    createText: text => ({ text, parent: null }),
    createComment: () => ({ parent: null }),
    insert(node, parent, anchor) {
      detach(node)
      node.parent = parent
      const index = parent.children.indexOf(anchor)
      if (index < 0) parent.children.push(node)
      else parent.children.splice(index, 0, node)
    },
    remove: detach,
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.children = [{ text, parent: node }] },
    patchProp(node, key, _old, value) {
      node.props[key] = value
      if (key === 'data-category-source') node.dataset.categorySource = value
    },
  })
  const findAll = (node, predicate) => [
    ...(predicate(node) ? [node] : []),
    ...(node.children ?? []).flatMap(child => findAll(child, predicate)),
  ]
  const text = node => (node.text ?? '') + (node.children ?? []).map(text).join('')
  return { renderer, element, findAll, text }
}

const CardImage = compileComponent('components/layout/CategoryCardImage.vue', {
  '~/assets/images/layout/navAll.webp': allFallback,
  '~/assets/images/layout/productImg.jpg': itemFallback,
})

test('PC category fallback assets match the legacy develop originals', () => {
  const blobHash = name => {
    const bytes = readFileSync(resolve(root, 'assets/images/layout', name))
    return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
  }
  assert.equal(blobHash('navAll.webp'), 'c7b9225ff32532f481a581e44ba5b6e3c81a4b5f')
  assert.equal(blobHash('productImg.jpg'), 'c1cc5396c972a4bc5ea27cb3f72ebb94543435a5')
})

test('PC category image chooses the correct fallback, recovers and ignores a stale error', async () => {
  const { renderer, element, findAll } = createMemoryRenderer()
  const props = vue.reactive({ src: '', pic: '', viewAll: false })
  const container = element('root')
  const app = renderer.createApp({ render: () => vue.h(CardImage, { ...props }) })
  app.mount(container)
  const image = () => {
    const images = findAll(container, node => node.tag === 'img')
    assert.equal(images.length, 1)
    assert.equal(Number(images[0].props.width), 82)
    assert.equal(Number(images[0].props.height), 82)
    return images[0]
  }
  const change = async values => { Object.assign(props, values); await vue.nextTick() }
  const fail = async node => { node.props.onError({ currentTarget: node }); await vue.nextTick() }
  try {
    assert.equal(image().props.src, itemFallback)
    await change({ viewAll: true })
    assert.equal(image().props.src, allFallback)
    assert.match(image().props.class, /is-view-all-fallback/)
    await change({ src: ' ', pic: '/images/pic.jpg' })
    assert.equal(image().props.src, '/images/pic.jpg')
    await change({ src: '/images/first.jpg' })
    const first = image()
    assert.equal(first.props.src, '/images/first.jpg')
    await fail(first)
    assert.equal(image().props.src, allFallback)
    const fallbackNode = image()
    await fail(fallbackNode)
    assert.equal(image(), fallbackNode, 'a failed fallback is not repeatedly re-rendered')
    await change({ src: '/images/second.jpg' })
    assert.equal(image().props.src, '/images/second.jpg')
    await fail(first)
    assert.equal(image().props.src, '/images/second.jpg', 'late error must not hide a new image')
    await change({ viewAll: false })
    await fail(image())
    assert.equal(image().props.src, itemFallback)
  } finally {
    app.unmount()
  }
})

test('Both PC category menus render real images and both kinds of fallback', async () => {
  const source = [{ id: 1, label: 'Medical Imaging', children: [
    { id: 11, label: 'Ultrasound', imgUrl: '/images/ultrasound.jpg', children: [
      { id: 111, label: 'Probe', imgUrl: '/images/probe.jpg' },
      { id: 112, label: 'Missing product image' },
      { id: 113, label: 'Broken product image', imgUrl: '/images/broken-product.jpg' },
    ] },
    { id: 12, label: 'X-ray', children: [] },
    { id: 13, label: 'Broken category image', imgUrl: '/images/broken-category.jpg', children: [] },
  ] }]
  const stubs = {
    '~/components/layout/CategoryCardImage.vue': CardImage,
    '~/composables/useShopNavigation': { useShopNavigation: () => ({
      goCategory() {}, goAllCategories() {}, openSiteEntry() {},
    }) },
    '~/composables/useSitePath': { useSitePath: () => ({ sitePath: path => path }) },
  }

  for (const [file, props, isHome] of [
    ['components/home/HomeCategorySidebar.vue', { categories: source }, true],
    ['components/layout/LayoutNavAll.vue', { items: source, visible: true }, false],
  ]) {
    const { renderer, element, findAll, text } = createMemoryRenderer()
    const Menu = compileComponent(file, stubs)
    const container = element('root')
    const app = renderer.createApp({ render: () => vue.h(Menu, props) })
    app.mount(container)
    try {
      if (isHome) {
        findAll(container, node => node.tag === 'aside')[0].props.onMouseenter()
        await vue.nextTick()
      }
      const imageOf = button => {
        const images = findAll(button, node => node.tag === 'img')
        assert.equal(images.length, 1, file + ': ' + text(button))
        return images[0]
      }
      const buttons = label => findAll(container, node => node.tag === 'button' && text(node).trim() === label)
      const check = (label, expected) => assert.deepEqual(buttons(label).map(button => imageOf(button).props.src), expected, file + ': ' + label)
      check('View all', ['/images/ultrasound.jpg', allFallback, '/images/broken-category.jpg'])
      check('Probe', ['/images/probe.jpg'])
      check('Missing product image', [itemFallback])
      check('Broken product image', ['/images/broken-product.jpg'])
      for (const button of [buttons('View all')[2], buttons('Broken product image')[0]]) {
        const img = imageOf(button)
        img.props.onError({ currentTarget: img })
      }
      await vue.nextTick()
      check('View all', ['/images/ultrasound.jpg', allFallback, allFallback])
      check('Broken product image', [itemFallback])
    } finally {
      app.unmount()
    }
  }
})
