document.addEventListener('DOMContentLoaded', () => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const icon = name => `<svg aria-hidden="true" class="lib-icon ${name}-icon"><use href="/library/icons.svg#${name}"/></svg>`
  const article = $('#post #article-container')

  $('#menus').insertAdjacentHTML('beforeend', `
    <div class="nav-tools">
      <button type="button" data-search class="lib-action" aria-label="搜索笔记" title="搜索笔记 (Ctrl K)">${icon('search')}</button>
      <button type="button" id="lib-theme" class="lib-action" aria-label="切换明暗主题" title="切换明暗主题">${icon('moon')}${icon('sun')}</button>
    </div>`)
  $('#lib-theme').onclick = () => $('#darkmode').click()
  const updateNav = () => {
    const current = location.pathname === '/' && location.hash === '#research' ? '/#research' :
      location.pathname.replace(/^\/(tags|categories|archives)\/.*/, '/$1/')
    for (const link of document.querySelectorAll('#nav .menus_items a')) {
      if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
  }
  updateNav()
  window.addEventListener('hashchange', updateNav)

  const terms = document.querySelectorAll('[data-term]')
  for (const button of terms) {
    button.onclick = () => {
      const year = button.dataset.term
      for (const item of terms) item.setAttribute('aria-pressed', String(item === button))
      for (const card of document.querySelectorAll('.course')) card.hidden = !!year && card.dataset.year !== year
    }
  }

  function modal(label, markup) {
    const dialog = document.createElement('dialog')
    dialog.className = 'lib-modal'
    dialog.setAttribute('aria-label', label)
    dialog.innerHTML = markup
    $('.close', dialog).onclick = () => dialog.close()
    dialog.onclick = event => {
      if (event.target === dialog) dialog.close()
    }
    document.body.append(dialog)
    return dialog
  }
  const closeButton = `<button type="button" class="close lib-action" aria-label="关闭">${icon('close')}</button>`
  const search = modal('全文搜索', `
    <div class="search-head">${icon('search')}
      <input type="search" autocomplete="off" maxlength="100" autofocus aria-label="搜索笔记" placeholder="搜索疾病、药物、知识点…" />
      <select aria-label="按课程筛选"><option value="">全部课程</option></select>${closeButton}
    </div>
    <div class="search-status" role="status"></div>
    <div class="search-hits"></div>
    <div class="search-foot">↑ ↓ 选择　 Enter 打开　 Esc 关闭</div>`)
  const input = $('input', search)
  const select = $('select', search)
  const status = $('.search-status', search)
  const hits = $('.search-hits', search)
  const historyKey = 'crepcom.searches'
  let docs, loading, selected
  let recent = []
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey))
    if (Array.isArray(saved)) recent = saved.filter(q => typeof q === 'string').slice(0, 6)
  } catch { /* Storage may be disabled. */ }
  function saveHistory(list) {
    recent = list
    try { localStorage.setItem(historyKey, JSON.stringify(list)) } catch { /* session only */ }
  }

  function highlight(parent, text, pattern) {
    if (!pattern) {
      parent.textContent = text
      return
    }
    let start = 0
    for (const match of text.matchAll(pattern)) {
      const mark = document.createElement('mark')
      mark.textContent = match[0]
      parent.append(text.slice(start, match.index), mark)
      start = match.index + match[0].length
    }
    parent.append(text.slice(start))
  }

  function choose(index) {
    const items = hits.querySelectorAll('a')
    if (!items.length) return
    selected = (index + items.length) % items.length
    for (const item of items) item.classList.toggle('chosen', item === items[selected])
    items[selected].scrollIntoView({ block: 'nearest' })
  }

  function render() {
    if (!docs) return
    const query = input.value.trim()
    hits.replaceChildren()
    hits.scrollTop = 0
    if (!query && !select.value) {
      status.textContent = recent.length ? '最近搜索' : '试试这些关键词'
      for (const word of recent.length ? recent : ['糖尿病', '肺栓塞', '甲状腺', 'CBL', 'RNA-seq']) {
        const chip = document.createElement('button')
        chip.textContent = word
        chip.onclick = () => { input.value = word; render(); input.focus() }
        hits.append(chip)
      }
      if (recent.length) {
        const clear = document.createElement('button')
        clear.textContent = '清空记录'
        clear.onclick = () => { saveHistory([]); render(); input.focus() }
        hits.append(clear)
      }
      return
    }

    const words = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))]
    const matches = []
    for (const doc of docs) {
      if (select.value && doc.subject !== select.value) continue
      const title = doc.title.toLowerCase()
      const subject = doc.subject.toLowerCase()
      let score = 0
      let found = ''
      for (const word of words) {
        if (title.includes(word)) score += title === word ? 10 : 5
        else if (subject.includes(word)) score += 2
        else if (!doc.lower.includes(word)) { score = -1; break }
        if (!found && doc.lower.includes(word)) found = word
      }
      if (score >= 0) matches.push({ doc, score, found })
    }
    status.textContent = matches.length ? `找到 ${matches.length} 篇笔记` : '没有匹配的笔记，试试其他关键词或课程。'
    const pattern = words.length ? new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi') : null
    for (const { doc, found } of matches.sort((a,b) => b.score - a.score)) {
      const link = document.createElement('a')
      link.href = doc.url + (found ? '#find=' + encodeURIComponent(found) : '')
      const label = document.createElement('small')
      label.textContent = doc.subject
      const title = document.createElement('strong')
      highlight(title, doc.title, pattern)
      const summary = document.createElement('p')
      const start = Math.max(0, doc.lower.indexOf(found) - 28)
      highlight(summary, (start ? '…' : '') + doc.body.slice(start, start + 100) + (doc.body.length > start + 100 ? '…' : ''), pattern)
      link.append(label, title, summary)
      link.onclick = () => {
        if (query) saveHistory([query, ...recent.filter(q => q !== query)].slice(0, 6))
        search.close()
        if (link.href === location.href) locate()
      }
      hits.append(link)
    }
    choose(0)
  }

  async function openSearch() {
    if (!search.open) search.showModal()
    input.focus()
    input.select()
    if (!docs) {
      status.textContent = '正在读取笔记索引…'
      try {
        loading ??= fetch('/library/search.json').then(response => {
          if (!response.ok) throw new Error(response.status)
          return response.json()
        }).then(data => {
          docs = data.map(doc => ({ ...doc, lower: doc.body.toLowerCase() }))
          for (const subject of new Set(docs.map(doc => doc.subject))) select.add(new Option(subject, subject))
        })
        await loading
      } catch {
        loading = null
        status.textContent = '暂时无法读取索引，请关闭后重试。'
        return
      }
    }
    render()
  }

  for (const button of document.querySelectorAll('[data-search]')) button.onclick = openSearch
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      openSearch()
    }
  })
  input.oninput = render
  select.onchange = () => { render(); input.focus() }
  input.onkeydown = event => {
    if (event.isComposing || !['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Enter') {
      hits.querySelectorAll('a')[selected]?.click()
    } else choose(selected + (event.key === 'ArrowUp' ? -1 : 1))
  }

  function locate() {
    if (!article || !location.hash.startsWith('#find=')) return
    const query = new URLSearchParams(location.hash.slice(1)).get('find')?.toLowerCase()
    if (!query) return
    const matches = el => el.textContent.toLowerCase().includes(query)
    const match = [...article.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,th,pre,blockquote')]
      .find(el => matches(el) && ![...el.children].some(child =>
        child.matches('ul,ol,p,table,blockquote') && matches(child)))
    if (!match) return
    match.scrollIntoView({ block: 'center' })
    match.animate([{ backgroundColor: '#ffcf5999' }, { backgroundColor: 'transparent' }], 2600)
  }

  if (!article) return
  if ($('#readmode')) {
    $('#post-info').insertAdjacentHTML('afterbegin', `<button class="reading-toggle" type="button">${icon('book')} 专注阅读</button>`)
    $('.reading-toggle').onclick = () => $('#readmode').click()
    document.body.insertAdjacentHTML('beforeend', `
      <div class="focus-controls" role="group" aria-label="专注阅读设置">
        <button type="button" data-size="-1" aria-label="减小字号" title="减小字号">A−</button>
        <button type="button" data-size="0" title="恢复默认字号" aria-label="恢复默认字号"></button>
        <button type="button" data-size="1" aria-label="增大字号" title="增大字号">A+</button>
        <button type="button" class="focus-theme" aria-label="切换明暗主题" title="切换明暗主题">${icon('moon')}${icon('sun')}</button>
        <button type="button" class="focus-exit" title="退出专注阅读 (Esc)">退出</button>
      </div>`)
    const sizes = [16, 18, 20, 22, 24]
    let size = 18
    try {
      const saved = Number(localStorage.getItem('crepcom.font'))
      if (sizes.includes(saved)) size = saved
    } catch { /* Use the default for this visit. */ }
    const applySize = () => {
      article.style.setProperty('--focus-size', size + 'px')
      $('[data-size="0"]').textContent = size
      $('[data-size="-1"]').disabled = size === sizes[0]
      $('[data-size="1"]').disabled = size === sizes.at(-1)
    }
    applySize()
    for (const button of document.querySelectorAll('.focus-controls [data-size]')) {
      button.onclick = () => {
        const anchor = [...article.children].find(el => el.getBoundingClientRect().bottom > 60)
        const before = anchor?.getBoundingClientRect().top
        const step = Number(button.dataset.size)
        size = step ? sizes[sizes.indexOf(size) + step] : 18
        applySize()
        if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' })
        window.dispatchEvent(new Event('resize'))
        try { localStorage.setItem('crepcom.font', size) } catch { /* Session only. */ }
      }
    }
    $('.focus-theme').onclick = () => $('#darkmode').click()
    $('.focus-exit').onclick = () => $('.exit-readmode')?.click()
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !$('dialog[open]')) $('.exit-readmode')?.click()
    })
    new MutationObserver(() => window.dispatchEvent(new Event('resize')))
      .observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }
  // Optional Obsidian callouts in new notes. Leave all other quotations intact.
  const labels = { note: '核心知识点', tip: '临床思维', important: '考试重点', warning: '易错点' }
  for (const p of article.querySelectorAll('blockquote > p:first-child')) {
    const node = p.firstChild
    const prefix = node?.nodeValue?.match(/^\[!(note|tip|important|warning)\]\s*/i)
    if (!prefix) continue
    const kind = prefix[1].toLowerCase()
    p.parentElement.dataset.note = kind
    node.nodeValue = node.nodeValue.slice(prefix[0].length)
    if (!node.nodeValue.trim()) {
      const title = document.createElement('strong')
      title.textContent = labels[kind]
      node.before(title)
    }
  }
  window.addEventListener('hashchange', locate)
  if (location.hash.startsWith('#find=')) requestAnimationFrame(locate)
  const progress = document.createElement('div')
  progress.className = 'reading-progress'
  document.body.append(progress)
  const updateProgress = () => {
    const rect = article.getBoundingClientRect()
    const ratio = -rect.top / Math.max(1, rect.height - innerHeight)
    progress.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`
  }
  window.addEventListener('scroll', updateProgress, { passive: true })
  window.addEventListener('resize', updateProgress)
  updateProgress()

  const viewer = modal('放大查看表格', `<div class="table-heading"><strong></strong>${closeButton}</div><div class="table-frame"></div>`)
  viewer.classList.add('table-viewer')
  for (const wrap of article.querySelectorAll('.table-wrap')) {
    const table = $('table', wrap)
    const expand = document.createElement('button')
    expand.className = 'expand-table'
    expand.innerHTML = icon('expand') + '放大表格'
    wrap.before(expand)
    expand.onclick = () => {
      $('strong', viewer).textContent = $('#post-info h1').textContent
      const copy = table.cloneNode(true)
      copy.removeAttribute('id')
      for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id')
      $('.table-frame', viewer).replaceChildren(copy)
      viewer.showModal()
      $('.table-frame', viewer).scrollTo(0, 0)
    }
  }
  // Butterfly cached TOC positions before the table buttons were inserted.
  window.dispatchEvent(new Event('resize'))
})
