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
  return { courses, navigation, ...buildTags(hexo.locals.get('tags').toArray(), courses) }
})

const displayTag = name => name.toLowerCase() === 'rna-seq' ? 'RNA-seq' : name

function topicPreview(post) {
  if (post.password || post.encrypt) return ''
  const intro = post.content.split(/<\/h[1-6]>/i)[1] || post.content
  const paragraph = intro.match(/<p\b[^>]*>[\s\S]*?<\/p>/i)?.[0]
  const text = plainText(post.excerpt || post.description || paragraph || post.content)
  return text.length > 170 ? text.slice(0, 170) + '…' : text
}

// Derive membership from Hexo's tags, not from the current ten-post page.
function buildTags(tags, courses) {
  const directory = new Map()
  const uniqueNotes = new Set()
  for (const tag of tags) {
    if (!tag.length) continue
    const posts = tag.posts.sort('-date').toArray()
    const ids = posts.map(noteId)
    ids.forEach(id => uniqueNotes.add(id))
    const related = new Map()
    for (const post of posts) {
      for (const other of post.tags.toArray()) {
        if (other.name !== tag.name) related.set(other.name, { name: displayTag(other.name), url: '/' + other.path })
      }
    }
    const info = {
      name: displayTag(tag.name), url: '/' + tag.path, count: posts.length, ids,
      related: [...related.values()]
    }
    const course = courses.get(tag.name)
    if (course) {
      Object.assign(info, { kind: '医学课程', icon: course.icon, hint: [course.year, course.term].filter(Boolean).join(' · ') })
    } else if (/^大[一二三四五六七八九十][上下]$/.test(tag.name)) {
      const remaining = new Set(ids)
      const groups = []
      for (const subject of Object.keys(subjects)) {
        const member = courses.get(subject)
        if (!member) continue
        const items = member.lessons.filter(item => remaining.delete(item.id))
        if (items.length) groups.push({ title: member.name, url: member.url, term: member.term, items })
      }
      const extra = posts.filter(post => remaining.has(noteId(post))).map(note)
      if (extra.length) groups.push({ title: '其他笔记', items: extra })
      const terms = [...new Set(groups.map(g => g.term).filter(Boolean))]
      const term = terms.join('、')
      Object.assign(info, {
        kind: '学期', semester: true, icon: tag.name.endsWith('上') ? 'book' : 'grid',
        term, groups, lessons: groups.flatMap(g => g.items),
        hint: [term, groups.map(g => g.title).join('、')].filter(Boolean).join(' · ')
      })
    } else {
      Object.assign(info, {
        kind: '科研与自学', icon: tag.name === '自学' ? 'pen' : 'dna',
        hint: posts[0].title, items: posts.map(post => ({
          ...note(post), date: post.date.format('YYYY-MM-DD'), excerpt: topicPreview(post)
        }))
      })
    }
    directory.set(tag.name, info)
  }
  const order = Object.keys(subjects)
  const groups = ['学期', '医学课程', '科研与自学'].map(title => ({
    title,
    entries: [...directory.values()].filter(t => t.kind === title).sort((a,b) =>
      order.indexOf(a.name) - order.indexOf(b.name) || a.name.localeCompare(b.name, 'zh-u-co-stroke'))
  })).filter(group => group.entries.length)
  return { directory, groups, taggedCount: uniqueNotes.size }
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
  const { courses: catalog, navigation } = site.curriculum
  if (page.type === 'profile') {
    locals.body = render('profile', { config, theme: locals.theme, count: site.posts.length, courses: catalog.size })
    return locals
  }
  const { directory, groups, taggedCount } = site.curriculum
  if (page.type === 'tags') {
    locals.body = render('tags', { groups, count: directory.size, taggedCount })
    return locals
  }
  const tag = directory.get(page.tag)
  if (tag) {
    const course = tag.semester ? tag : catalog.get(page.tag)
    page.type = course ? 'syllabus' : 'topic'
    page.toc = false
    locals.body = course ? render('course', { course, directory }) : render('topic', { tag })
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
