'use strict'

const fs = require('node:fs')
const path = require('node:path')
const ejs = require('ejs')
const { Parser } = require('htmlparser2')

// Course names match post tags. Cards with no published posts stay hidden.
const subjects = {
  消化系统: 'stomach', 呼吸系统: 'lungs', 血液系统: 'blood', 精神病学: 'brain',
  泌尿系统: 'kidneys', 内分泌系统: 'thyroid', 生殖系统: 'uterus'
}

function courseOf(post) {
  const tags = post.tags.map(tag => tag.name)
  return tags.find(tag => Object.hasOwn(subjects, tag)) || tags[0] || '其他'
}

// Only index rendered posts. Strip markup and exclude scripts, hidden math
// duplicates and line numbers. Keep adjacent inline spans together.
function plainText(html) {
  const parts = []
  const block = /^(p|br|div|li|td|th|tr|h[1-6]|pre|blockquote)$/
  let hidden = 0
  new Parser({
    onopentag(name, attrs) {
      if (hidden || ['script', 'style', 'annotation'].includes(name) ||
          /\b(katex-mathml|gutter)\b/.test(attrs.class || '')) hidden++
      else if (block.test(name)) parts.push(' ')
    },
    onclosetag(name) {
      if (hidden) hidden--
      else if (block.test(name)) parts.push(' ')
    },
    ontext(value) {
      if (!hidden) parts.push(value)
    }
  }).end(html)
  return parts.join('').replace(/\s+/g, ' ').trim()
}

hexo.extend.generator.register('library-search', ({ posts }) => {
  const docs = posts.filter(post => !post.password && !post.encrypt && post.search !== false)
    .map(post => ({
      title: post.title, url: '/' + post.path, subject: courseOf(post),
      body: plainText(post.content)
    }))
  return { path: 'library/search.json', data: JSON.stringify(docs) }
})

// Read the public bundle as data. Never execute scripts or access private banks.
function quizCount() {
  try {
    const bundle = fs.readFileSync(path.join(hexo.source_dir, 'quiz/index.html'), 'utf8')
    const raw = bundle.split('<script>window.BANK=')[1].split(';</script>')[0]
    const [main, extra] = raw.split(';window.EXTRA_BANKS=JSON.parse(')
    const banks = [JSON.parse(main), ...(extra ? JSON.parse(JSON.parse(extra.slice(0, -1))) : [])]
    return banks.reduce((n, bank) => n + bank.questions.length, 0).toLocaleString('en-US')
  } catch {
    hexo.log.warn('未能读取公开题量，首页保留刷题入口。')
    return null
  }
}

hexo.extend.filter.register('template_locals', locals => {
  const { page, site, config } = locals
  if (page.layout === 'post') {
    // Butterfly builds its TOC from the rendered heading IDs.
    let index = 0
    page.content = page.content.replace(/<h([1-6])>/g, (_, level) =>
      `<h${level} id="lib-section-${++index}">`)
  }
  if (page.type !== 'library') return locals

  const tags = new Map(site.tags.map(tag => [tag.name, tag]))
  const courses = Object.entries(subjects).flatMap(([name, icon]) => {
    const tag = tags.get(name)
    if (!tag?.length) return []
    const posts = tag.posts.toArray()
    const term = posts[0].source.match(/-(\d{4}[春夏秋冬])\//)?.[1]
    const year = posts[0].tags.map(t => t.name).find(t => /^大.[上下]$/.test(t))
    return [{ name, icon, url: '/' + tag.path, count: posts.length, term, year }]
  })
  const recent = site.posts.sort('updated', -1).limit(5).map(post => ({
    title: post.title, url: '/' + post.path, date: post.updated.format('MM-DD'), subject: courseOf(post)
  }))
  const template = path.join(hexo.base_dir, 'layout/library.ejs')
  page.content = ejs.render(fs.readFileSync(template, 'utf8'), {
    page, config, tags, recent, courses, count: site.posts.length, questions: quizCount(),
    years: [...new Set(courses.map(c => c.year).filter(Boolean))]
  })
  return locals
})
