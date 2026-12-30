'use strict'

const fs = require('node:fs')
const path = require('node:path')
const ejs = require('ejs')
const { Parser } = require('htmlparser2')

const icon = name => `<svg aria-hidden="true" class="lib-icon"><use href="/library/icons.svg#${name}"/></svg>`
function render(name, data) {
  const file = path.join(hexo.base_dir, 'layout', name + '.ejs')
  return ejs.render(fs.readFileSync(file, 'utf8'), { ...data, icon, filename: file })
}

// Course names match post tags. Cards with no published posts stay hidden.
const subjects = {
  消化系统: 'stomach', 呼吸系统: 'lungs', 血液系统: 'blood', 精神病学: 'brain',
  泌尿系统: 'kidneys', 内分泌系统: 'thyroid', 生殖系统: 'uterus'
}

function courseOf(post) {
  const tags = post.tags.map(tag => tag.name)
  return tags.find(tag => Object.hasOwn(subjects, tag)) || tags[0] || '其他'
}

// Use the source path as a stable key even if a rebuild changes the permalink date.
const noteId = post => post.study_id || post.source.replace(/^_posts\//, '').replace(/\.md$/, '')
const note = post => ({ id: noteId(post), title: post.title, url: '/' + post.path, subject: courseOf(post) })

function lessonType(stem) {
  if (/CBL/i.test(stem)) return 'CBL 病例'
  return /组胚|解剖|病理|生理|组织结构|药理|功能[（调]|形态结构|免疫|遗传|内分泌$|学基础|环路|生殖系统发生|肝功能不全|水电解质平衡紊乱|酸碱平衡紊乱/.test(stem)
    ? '基础医学' : '临床医学'
}

// One shared order drives the course page, chapter links and adjacent lessons.
hexo.locals.set('curriculum', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(hexo.base_dir, 'layout/chapters.json'), 'utf8'))
  const courses = new Map()
  const navigation = new Map()
  for (const tag of hexo.locals.get('tags').toArray()) {
    if (!Object.hasOwn(subjects, tag.name) || !tag.length) continue
    const posts = tag.posts.toArray().filter(post => courseOf(post) === tag.name)
    if (!posts.length) continue
    const remaining = posts.map(post => {
      const stem = path.parse(post.source).name
      return { ...note(post), stem, type: post.study_type || lessonType(stem) }
    }).sort((a, b) => a.stem.localeCompare(b.stem, 'zh-u-co-stroke', { numeric: true }))
    const groups = []
    for (const [title, keys] of plan[tag.name] || []) {
      const items = []
      for (const key of keys) {
        for (const item of remaining.slice()) {
          if (typeof key === 'number' ? item.stem.startsWith(key + '.') : item.stem === key) {
            items.push(item)
            remaining.splice(remaining.indexOf(item), 1)
          }
        }
      }
      if (items.length) groups.push({ title, items })
    }
    if (remaining.length) groups.push({ title: '其他笔记', items: remaining })
    const lessons = groups.flatMap(group => group.items)
    const course = {
      name: tag.name, icon: subjects[tag.name], url: '/' + tag.path, count: lessons.length,
      term: posts[0].source.match(/-(\d{4}[春夏秋冬])\//)?.[1],
      year: posts[0].tags.map(t => t.name).find(t => /^大.[上下]$/.test(t)),
      groups, lessons
    }
    courses.set(tag.name, course)
    lessons.forEach((item, i) => navigation.set(item.id, {
      course, previous: lessons[i - 1], next: lessons[i + 1], position: i + 1
    }))
  }
  return { courses, navigation }
})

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
  const { courses: catalog, navigation } = site.curriculum
  if (page.type === 'profile') {
    locals.body = render('profile', { config, theme: locals.theme, count: site.posts.length, courses: catalog.size })
    return locals
  }
  const course = catalog.get(page.tag)
  if (course) {
    // Render the full outline at existing tag URLs, including old pagination links.
    page.type = 'syllabus'
    page.toc = false
    locals.body = render('course', { course })
    return locals
  }
  if (page.layout === 'post') {
    // Butterfly builds its TOC from the rendered heading IDs.
    let index = 0
    page.content = page.content.replace(/<h([1-6])>/g, (_, level) =>
      `<h${level} id="lib-section-${++index}">`)
    const nav = navigation.get(noteId(page))
    if (nav) locals.theme = { ...locals.theme, post_pagination: false }
    // Keep reading controls out of the Open Graph description.
    if (!page.description) page.description = plainText(page.excerpt || page.content).slice(0, 150)
    page.content = render('lesson', { id: noteId(page), nav, content: page.content })
  }
  if (!['library', 'study'].includes(page.type)) return locals
  const notes = site.posts.map(note)
  if (page.type === 'study') {
    locals.body = render('study', { notes })
    return locals
  }

  const tags = new Map(site.tags.map(tag => [tag.name, tag]))
  const courses = Object.keys(subjects).map(name => catalog.get(name)).filter(Boolean)
  const recent = site.posts.sort('updated', -1).limit(5).map(post => ({
    title: post.title, url: '/' + post.path, date: post.updated.format('MM-DD'), subject: courseOf(post)
  }))
  page.content = render('library', {
    page, config, tags, recent, courses, notes, count: site.posts.length, questions: quizCount(),
    years: [...new Set(courses.map(c => c.year).filter(Boolean))]
  })
  return locals
})
