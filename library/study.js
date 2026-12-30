document.addEventListener('DOMContentLoaded', () => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const all = (selector, root = document) => [...root.querySelectorAll(selector)]
  const prefix = 'crepcom.study.v1:'
  const session = new Map()
  let persistent = true
  const rows = all('.lesson-row')
  const tools = $('.lesson-tools')
  const shelf = $('.personal')
  const syllabus = $('.syllabus')
  const topic = $('.topic')
  const tags = $('.tag-directory')
  const resume = $('.continue-line')
  if (!tools && !resume && !syllabus && !shelf && !topic && !tags) return

  function storageWarning() {
    persistent = false
    const text = '浏览器存储不可用，本次更改仅在当前页面有效。'
    if ($('.storage-note')) $('.storage-note').textContent = text
    else if (!$('.storage-warning')) {
      const banner = document.createElement('div')
      banner.className = 'storage-warning'
      banner.setAttribute('role', 'status')
      banner.textContent = text
      $('#content-inner').before(banner)
    }
  }

  // One entry per note. Always merge into the latest state to preserve
  // a bookmark set by another tab while this article was open.
  function get(id) {
    if (!session.has(id) && persistent) {
      try {
        const raw = localStorage.getItem(prefix + id)
        session.set(id, {})
        if (raw) {
          try {
            const parsed = JSON.parse(raw)
            if (parsed && typeof parsed === 'object') session.set(id, parsed)
          } catch { /* Only skip the damaged entry. */ }
        }
      } catch { storageWarning() }
    }
    return session.get(id) || {}
  }

  function change(id, patch) {
    if (persistent) session.delete(id)
    const data = { ...get(id), ...patch }
    session.set(id, data)
    if (persistent) {
      try { localStorage.setItem(prefix + id, JSON.stringify(data)) }
      catch { storageWarning() }
    }
  }

  function syncButtons(row) {
    const info = get(row.dataset.note)
    const title = $('.lesson-link', row)?.textContent || ''
    for (const [type, active, label, undo] of [
      ['save', info.saved, '收藏', '取消收藏'], ['done', info.done, '标记已读', '标为未读']
    ]) {
      const button = $('[data-' + type + ']', row)
      button.setAttribute('aria-pressed', String(!!active))
      button.title = active ? undo : label
      button.setAttribute('aria-label', button.title + (title ? '《' + title + '》' : ''))
      const span = $('span', button)
      if (span) span.textContent = active ? (type === 'save' ? '已收藏' : '已读') : label
    }
    const status = $('.read-status', row)
    if (status) status.textContent = info.done ? '已读' : info.percent ? '已读 ' + info.percent + '%' : ''
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-done],[data-save]')
    if (!button) return
    const id = button.closest('[data-note]').dataset.note
    const key = button.hasAttribute('data-save') ? 'saved' : 'done'
    const active = get(id)[key]
    if (key === 'done' && active) {
      // An explicit reset should not immediately restore the end of the article.
      allowCompletion = false
      change(id, { done: 0, percent: 0, heading: '', offset: null })
    } else {
      change(id, { [key]: active ? 0 : Date.now() })
    }
    refresh()
  })

  const notes = resume ? JSON.parse(resume.dataset.notes) : []
  function showHome() {
    const recent = notes.filter(n => get(n.id).at && !get(n.id).done)
      .sort((a,b) => get(b.id).at - get(a.id).at)[0]
    resume.hidden = !recent
    if (recent) {
      const link = $('.resume-link', resume)
      link.href = recent.url
      link.textContent = recent.subject + '　/　' + recent.title + '　' + (get(recent.id).percent || 0) + '% →'
    }
    for (const card of all('[data-course]')) {
      const subjects = notes.filter(n => n.subject === card.dataset.course)
      const done = subjects.filter(n => get(n.id).done).length
      const score = $('.course-score', card)
      score.hidden = !subjects.some(n => get(n.id).at || get(n.id).done)
      score.textContent = '已读 ' + done + '/' + subjects.length
      card.style.setProperty('--completed', 100 * done / subjects.length + '%')
    }
  }

  const units = all('.unit')
  const filters = all('[data-filter]')
  const fold = $('.fold-all')
  const contents = all('.outline a[href^="#"]')
  let filter = '全部'
  const state = row => get(row.dataset.note)
  const tagCards = all('.tag-card').map(card => ({ card, ids: JSON.parse(card.dataset.ids) }))
  function showTags() {
    for (const {card, ids} of tagCards) {
      const done = ids.filter(id => get(id).done).length
      const meter = $('.tag-progress', card)
      meter.hidden = done === 0
      meter.style.width = 100 * done / ids.length + '%'
      meter.title = '已读 ' + done + ' / ' + ids.length + ' 篇'
      $('.tag-total', card).textContent = done ? '已读 ' + done + '/' + ids.length : ids.length + ' 篇'
    }
  }
  if (tags) {
    const input = $('.tag-search input')
    const normalize = text => text.toLowerCase().replace(/[\s_-]+/g, '')
    function findTags() {
      const query = normalize(input.value)
      let count = 0
      for (const section of all('.tag-section')) {
        const cards = all('.tag-card', section)
        let visible = 0
        for (const card of cards) {
          const text = $('h2', section).firstChild.textContent + $('.tag-caption', card).textContent
          card.hidden = !normalize(text).includes(query)
          if (!card.hidden) visible++
        }
        $('h2 small', section).textContent = visible
        section.hidden = !visible
        count += visible
      }
      $('.study-empty', tags).hidden = count > 0
      $('.tag-result').textContent = query && count ? '找到 ' + count + ' 个标签' : ''
    }
    input.oninput = findTags
    input.onkeydown = event => {
      if (!event.isComposing && event.key === 'Enter') {
        const matches = all('.tag-card:not([hidden])')
        const exact = matches.find(card => normalize($('strong', card).textContent) === normalize(input.value))
        if (exact) exact.click()
        else if (matches.length === 1) matches[0].click()
        else if (!matches.length) $('.study-empty [data-search]', tags).click()
      }
    }
    $('.study-empty [data-search]', tags).addEventListener('click', () => {
      const search = $('.search-head input')
      search.value = input.value.trim()
      $('.search-head select').value = ''
      search.dispatchEvent(new Event('input'))
    })
    findTags()
  }
  function syncFold() {
    if (fold) fold.textContent = units.some(u => !u.hidden && u.open) ? '全部收起' : '全部展开'
  }

  function showStart() {
    const done = rows.filter(row => state(row).done).length
    const reading = rows.filter(row => !state(row).done && state(row).at).sort((a,b) => state(b).at - state(a).at)[0]
    const next = reading || rows.find(row => !state(row).done) || rows[0]
    const start = $('.study-start')
    start.href = $('.lesson-link', next).href
    start.title = $('.lesson-link', next).textContent
    $('span', start).textContent = done === rows.length ? '从头复习' : reading || done ? '继续阅读' : '开始阅读'
    return done
  }

  function showCourse() {
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter))
    const done = showStart()
    const percent = Math.round(done / rows.length * 100)
    $('.meter-ring').style.setProperty('--percent', percent + '%')
    $('.meter-ring b').textContent = percent + '%'
    $('.course-meter small').textContent = '已读 ' + done + ' / ' + rows.length + ' 篇'

    for (const row of rows) {
      const info = state(row)
      row.hidden = !(filter === '全部' || filter === $('.lesson-meta', row).textContent ||
        (filter === '未读' && !info.done) || (filter === '已收藏' && info.saved))
    }
    units.forEach((unit,i) => {
      const items = all('.lesson-row', unit)
      const visible = items.filter(row => !row.hidden)
      unit.hidden = visible.length === 0
      $('summary small', unit).textContent = visible.length + ' 篇'
      $('small', contents[i]).textContent = items.filter(row => state(row).done).length + '/' + items.length
      contents[i].classList.toggle('filtered', unit.hidden)
    })
    fold.hidden = !units.some(u => !u.hidden)
    syncFold()
    const empty = $('.study-empty')
    empty.hidden = !fold.hidden
    empty.textContent = filter === '未读' ? '这个标签下的笔记已全部读完。' : '暂无收藏。点击笔记右侧的书签即可收藏。'
  }

  function selectFilter(value) {
    filter = value
    for (const unit of units) unit.open = true
    showCourse()
  }
  if (syllabus) {
    for (const button of filters) button.onclick = () => selectFilter(button.dataset.filter)
    for (const unit of units) unit.ontoggle = syncFold
    fold.onclick = () => {
      const open = !units.some(u => !u.hidden && u.open)
      for (const unit of units) if (!unit.hidden) unit.open = open
      syncFold()
    }
    contents.forEach((link,i) => {
      link.onclick = () => {
        if (units[i].hidden) selectFilter('全部')
        units[i].open = true
      }
    })
    const outline = () => {
      const visible = units.filter(u => !u.hidden)
      const current = visible.filter(u => u.getBoundingClientRect().top <= 125).at(-1) || visible[0]
      contents.forEach((a,i) => a.classList.toggle('current', units[i] === current))
    }
    window.addEventListener('scroll', outline, { passive: true })
    new ResizeObserver(outline).observe($('.units'))
  }

  const tabs = all('[data-tab]')
  const subject = $('.study-subject')
  function showShelf() {
    const selected = tabs.find(tab => '#' + tab.dataset.tab === location.hash) || tabs[0]
    const keys = { recent: 'at', saved: 'saved', done: 'done' }
    const key = keys[selected.dataset.tab]
    const filtered = rows.filter(row => !subject.value || $('.lesson-meta', row).textContent === subject.value)
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab === selected))
      $('small', tab).textContent = filtered.filter(row => state(row)[keys[tab.dataset.tab]]).length
    }
    const matches = filtered.filter(row => state(row)[key]).sort((a,b) => state(b)[key] - state(a)[key])
    const list = $('.personal-list')
    list.replaceChildren(...matches)
    list.dataset.ready = 'true'
    list.hidden = !matches.length
    const empty = $('.study-empty')
    empty.hidden = !list.hidden
    empty.textContent = subject.value ? '这个科目暂无相关记录。' : {
      recent: '还没有阅读记录。打开一篇笔记，就能在这里继续阅读。',
      saved: '还没有收藏。在目录或笔记中点击书签即可收藏。',
      done: '还没有已读笔记。读到文末或点击「标记已读」即可完成。'
    }[selected.dataset.tab]
  }
  if (shelf) {
    for (const tab of tabs) tab.onclick = () => { location.hash = tab.dataset.tab }
    window.addEventListener('hashchange', showShelf)
    subject.onchange = showShelf
  }

  function refresh() {
    if (tags) showTags()
    if (topic) showStart()
    if (tools) syncButtons(tools)
    if (resume) showHome()
    for (const row of rows) syncButtons(row)
    if (syllabus) showCourse()
    if (shelf) showShelf()
  }

  function reload() {
    if (persistent) session.clear()
    refresh()
  }
  window.addEventListener('pageshow', event => { if (event.persisted) reload() })
  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith(prefix)) reload()
  })

  let allowCompletion = true
  refresh()
  if (!tools) return
  const id = tools.dataset.note
  const article = $('#article-container')
  const headers = all(':is(h1,h2,h3,h4,h5,h6)[id]', article)
  const nav = $('.lesson-nav')
  if (nav) article.after(nav)
  const saved = get(id)
  change(id, { at: Date.now() })

  // Restore the heading and offset first. A search match, a direct section
  // link or browser history restoration always takes precedence.
  const resumeReading = !location.hash && !saved.done && (saved.percent || saved.heading) &&
    performance.getEntriesByType('navigation')[0]?.type !== 'back_forward'
  let moved = false
  let timer
  function savePosition() {
    if (!moved) return
    moved = false
    const rect = article.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height - innerHeight)))
    const heading = headers.filter(h => h.getBoundingClientRect().top <= 85).at(-1)
    const finished = rect.bottom <= innerHeight + 4 && scrollY > 0
    const patch = {
      at: Date.now(), percent: Math.min(99, Math.round(ratio * 100)),
      heading: heading?.id || '', offset: heading ? -heading.getBoundingClientRect().top : null
    }
    if (!finished) allowCompletion = true
    if (!allowCompletion) return
    if (finished && !get(id).done) patch.done = Date.now()
    change(id, patch)
    syncButtons(tools)
  }

  window.addEventListener('scroll', () => {
    moved = true
    clearTimeout(timer)
    timer = setTimeout(savePosition, 300)
  }, { passive: true })
  window.addEventListener('pagehide', savePosition)
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePosition() })

  if (resumeReading) {
    requestAnimationFrame(() => {
      if (moved || location.hash || scrollY > 0) return
      const heading = saved.heading && document.getElementById(saved.heading)
      const rect = article.getBoundingClientRect()
      const top = heading && article.contains(heading) ? heading.getBoundingClientRect().top + saved.offset :
        rect.top + saved.percent / 100 * Math.max(0, rect.height - innerHeight)
      window.scrollTo({ top, behavior: 'instant' })
    })
  }
  window.dispatchEvent(new Event('resize'))
})
