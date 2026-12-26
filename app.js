'use strict'
const $ = (id) => document.getElementById(id)
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const pad = (n) => String(n).padStart(2, '0')
const time = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60)
const interval = (s) => time(s.start) + '–' + time(s.end)
const features = (list) =>
  list.map((x) => (x === 'stepfree' ? 'step-free access' : x)).join(', ') || 'No special requirements'
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  door: 'M3 21h18M5 21V3h14v18M14 12h1',
  log: 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17h.01',
  upload: 'M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M3 17v4h18v-4',
  campus: 'M2 9l10-6 10 6H2m3 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  hand: 'M5 3l6 17 2-7 7-2zM13 13l7 7',
  spark: 'M10 3C8 10 8 10 2 12c6 2 6 2 8 9 2-7 2-7 8-9-6-2-6-2-8-9ZM19 2v6m-3-3h6m-3 12v4m-2-2h4',
  shield: 'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6',
  play: 'M7 4l13 8-13 8z',
  external: 'M5 19 19 5M6 5h13v13',
  right: 'm9 6 6 6-6 6',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  plus: 'M5 12h14M12 5v14',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'M4 12l5 5L20 6',
  drop: 'M12 2C11 5 5 10 5 14a7 7 0 1 0 14 0c0-4-6-9-7-12Z',
  zap: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  screen: 'M3 4h18v13H3zM12 17v4m-5 0h10',
  block: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
}
const icon = (name, n = 17) =>
  '<svg aria-hidden="true" width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>'
document
  .querySelectorAll('[data-i]')
  .forEach((el) => (el.innerHTML = icon(el.dataset.i, el.dataset.i === 'spark' ? 25 : 17)))
const samples = [
  ['drop', 'Burst pipe', 'A101 has a burst pipe. Close it from 10:00 to 12:00.'],
  ['screen', 'Projector failure', 'Projector down in B201 from 10:00 to 11:00. Room unavailable.'],
  ['zap', 'Power outage', 'Power outage in B202. Room closed from 10:00 to 12:00.'],
  ['block', 'Maintenance', 'C301 is closed from 10:00 to 11:00.'],
]
const compact = window.matchMedia('(max-width: 735px)')
let agendaMode = compact.matches
let previousClosures = null
let data = campusSample,
  outages = [],
  plan = null,
  log = [],
  revision = 0,
  approved = false,
  original = false,
  composing = false,
  draft = samples[0][2]
const room = (id) => data.rooms.find((r) => r.id === id)
const changeList = () =>
  data.sessions
    .filter((s) => plan && plan.assignments[s.id] !== s.room)
    .sort((a, b) => a.start - b.start)
const act = (a, label, cls = '', k = '') =>
  '<button type="button" data-act="' +
  a +
  '" class="' +
  cls +
  '" data-k="' +
  esc(k) +
  '">' +
  label +
  '</button>'
const item = (title, body) => '<div class="entry"><h3>' + title + '</h3><p>' + body + '</p></div>'
const tag = (s, c = '') => '<span class="tag ' + c + '">' + s + '</span>'
const readable = (d) =>
  new Date(d + 'T00:00Z').toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
function agendaList(show) {
  const rows = data.sessions.map((s, k) => {
    const id = show ? plan.assignments[s.id] : s.room
    const changed = id !== s.room
    const label = id ? esc(id) : 'On hold'
    const name = '<strong>' + esc(s.title) + '</strong>'
    const description = interval(s) + ' · ' + s.size + ' seats'
    const location = (changed ? esc(s.room) + ' ' + icon('arrow', 14) : '') + label
    const entry = act('class', '<span>' + name + '<small>' + description +
      '</small></span><b>' + location + '</b>' + icon('right', 15),
      'agendaItem' + (changed ? (id ? ' movedRow' : ' heldRow') : ''), k)
    return { start: s.start, entry, changed }
  })
  rows.sort((a,b) => Number(b.changed) - Number(a.changed) || a.start - b.start)
  return rows.map((row, i) =>
    ((!i || row.changed !== rows[i-1].changed)
      ? '<h3>' + (row.changed ? 'Affected classes' : show ? 'Unchanged classes' : 'All classes') + '</h3>'
      : '') + row.entry
  ).join('')
}

function board() {
  $('campusName').textContent = data.name
  $('sample').hidden = data !== campusSample && data !== labExample
  $('day').textContent = readable(data.date)
  $('reset').hidden = !outages.length && !log.length && data === campusSample
  const compare = plan && outages.length
  $('boardBar').innerHTML =
    '<div class="meta"><span><b>' +
    data.rooms.length +
    '</b> rooms</span><i></i><span><b>' +
    data.sessions.length +
    '</b> classes</span></div>' +
    '<div class="viewTools"><div class="seg viewMode" role="group" aria-label="Timetable layout">' +
    '<button data-act="gridMode" aria-label="Grid view" aria-pressed="' + !agendaMode + '" class="' +
    (!agendaMode ? 'on' : '') + '">' + icon('grid', 16) + '</button>' +
    '<button data-act="listMode" aria-label="List view" aria-pressed="' + agendaMode + '" class="' +
    (agendaMode ? 'on' : '') + '">' + icon('log', 17) + '</button></div>' +
    (compare
      ? '<div class="seg versions">' +
        act('original', 'Original', original ? 'on' : '') +
        act('new', approved ? 'Approved' : 'Proposed', original ? '' : 'on') +
        '</div>'
      : '<span class="mini">' + icon('clock', 15) + ' IST</span>') + '</div>'
  $('boardBar').querySelectorAll('.versions button').forEach((b) => {
    b.setAttribute('aria-pressed', b.classList.contains('on'))
  })
  const show = compare && !original
  $('agenda').hidden = !agendaMode
  $('agenda').innerHTML = agendaMode ? agendaList(show) : ''
  document.querySelector('.scroll').hidden = agendaMode
  document.querySelector('.footer').hidden = agendaMode
  $('movedKey').hidden = !show || !data.sessions.some((s) =>
    plan.assignments[s.id] && plan.assignments[s.id] !== s.room)
  $('closedKey').hidden = !show
  $('riskKey').hidden = true
  const impact = $('impact')
  impact.hidden = !show || !plan.stats.affected
  impact.innerHTML = impact.hidden ? '' : comparison()
  const times = [...data.sessions, ...outages]
  const low = Math.floor(Math.min(...times.map((x) => x.start)) / 60) * 60
  const high = Math.ceil(Math.max(...times.map((x) => x.end)) / 60) * 60
  const hours = (high - low) / 60
  const place = (o) =>
    '--x:' +
    (100 * (o.start - low)) / (high - low) +
    '%;--w:' +
    (100 * (o.end - o.start)) / (high - low) +
    '%;'
  const grid = $('board')
  grid.style.setProperty('--cols', hours)
  grid.style.minWidth = hours * (data.sessions.some((s) => s.end - s.start < 60) ? 220 : 125) + 94 + 'px'
  grid.innerHTML =
    '<div class="line clock"><span>Room</span><div>' +
    Array.from({ length: hours }, (_, i) => '<span>' + time(low + i * 60) + '</span>').join('') +
    '</div></div>' +
    data.rooms
      .map((r, i) => {
        let cards = ''
        data.sessions.forEach((s, j) => {
          if ((show ? plan.assignments[s.id] : s.room) !== r.id) return
          const moved = show && s.room !== r.id
          const hint = esc(
            s.title +
              ' · ' +
              r.id +
              ' · ' +
              interval(s) +
              ' · ' +
              s.size +
              ' seats · ' +
              features(s.needs),
          )
          cards +=
            '<button data-act="class" data-k="' +
            j +
            '" class="event c' +
            [0, 1, 2, 4, 3, 1, 5, 0, 3, 2, 1, 4, 5, 0, 3, 2][j % 16] +
            (moved ? ' move' : '') +
            '" style="' +
            place(s) +
            '" title="' +
            hint +
            '" aria-label="' +
            hint +
            '"><strong>' +
            esc(s.title) +
            '</strong><small>' +
            (moved ? '↳ from ' + esc(s.room) : esc(s.group || time(s.start)) + ' · ' + s.size) +
            '</small></button>'
        })
        if (show)
          outages.forEach((o, j) => {
            if (o.room === r.id)
              cards +=
                '<button data-act="manage" class="block" style="' +
                place(o) +
                '" aria-label="Review closure ' +
                esc(r.id) +
                ' ' +
                interval(o) +
                '"><strong>' +
                icon('block', 14) +
                'Closed</strong><small>' +
                interval(o) +
                '</small></button>'
          })
        return (
          '<div class="line">' +
          act('room', esc(r.id) + '<small>' + r.capacity + ' seats</small>', 'room', i) +
          '<div class="track">' +
          cards +
          '</div></div>'
        )
      })
      .join('')
}
function modal(title, html) {
  const d = $('dialog')
  d.innerHTML =
    '<div class="dialoghead"><h2 id="heading">' +
    esc(title) +
    '</h2><button class="x" data-act="x" aria-label="Close dialog">' +
    icon('close') +
    '</button></div>' +
    html
  if (!d.open) d.showModal()
  d.scrollTop = 0
}
function trace(title, desc, symbol = 'check') {
  return (
    '<div class="entry logitem"><i class="glyph">' +
    icon(symbol, 19) +
    '</i><div><h3>' +
    title +
    '</h3><p>' +
    desc +
    '</p></div></div>'
  )
}
function viewLog() {
  const entries = log.map(
    (x) =>
      '<div class="card"><strong>' +
      esc(x.title) +
      '</strong><p>' +
      esc(x.text) +
      '</p></div>' +
      x.steps,
  )
  modal(
    'Agent log',
    entries.join('') || '<p>Run the agent to inspect its decisions. The history stays in this tab.</p>',
  )
}
function attempt(next, description, info, isUndo = false) {
  const before = plan
  const started = performance.now()
  try {
    const result = RoomPlanner.solve(data.rooms, data.sessions, next)
    const stats = result.stats
    const diff = data.sessions.filter((s) => s.room !== result.assignments[s.id])
    const total = diff.reduce((n, s) => n + s.size, 0)
    const checked = RoomPlanner.verify(data.rooms, data.sessions, next, result.assignments)
    if (!result.verified || checked.length) throw new Error('Could not verify the proposed assignments.')
    const elapsed = (performance.now() - started).toFixed(2)
    const changes = diff.filter(
      (s) =>
        before &&
        before.assignments[s.id] !== result.assignments[s.id] &&
        before.assignments[s.id] !== s.room,
    )
    const details = changes
      .map(
        (s) =>
          esc(s.title) +
          ' changed from ' +
          esc(before.assignments[s.id] || 'hold') +
          ' to ' +
          esc(result.assignments[s.id] || 'hold') +
          '.',
      )
      .join(' ')
    const steps =
      (info
        ? trace(
            'Classify the report',
            'Naive Bayes detected a room closure. The room and time checks passed.',
            'spark',
          )
        : '') +
      trace(
        'Find affected classes',
        esc(description) +
          ' · ' +
          stats.affected +
          ' of ' +
          data.sessions.length +
          ' classes affected by all active closures.',
        'search',
      ) +
      trace(
        'Search for a plan',
        stats.explored +
          ' decision states explored in ' +
          elapsed +
          ' ms including verification. ' +
          stats.seats +
          ' of ' +
          total +
          ' affected seats placed. ' +
          details,
        'grid',
      ) +
      trace(
        'Verify independently',
        'Checked every placement for seats, access, equipment, closures and clashes. ' +
          (stats.held
            ? stats.held + ' class(es) held. Export blocked.'
            : 'No conflicts. Times unchanged.'),
        'shield',
      )
    log.unshift({ title: 'Plan ' + (revision + 1), text: info?.text || description, steps })
    previousClosures = isUndo ? null : outages
    outages = next
    plan = next.length ? result : null
    approved = false
    original = false
    revision++
    composing = false
    draft = next.length ? '' : defaultText()
    render()
    $('controls').focus({ preventScroll: true })
    if (window.innerWidth <= 940) $('agent').scrollIntoView({ block: 'start' })
    $('live').textContent = stats.seats + ' seats placed. ' + stats.held + (stats.held === 1 ? ' class on hold.' : ' classes on hold.')
  } catch (e) {
    modal('No changes made', '<p>' + esc(e.message) + '</p>')
  }
}
const defaultText = () =>
  data === campusSample
    ? samples[0][2]
    : data.sessions[0].room +
      ' is closed from ' +
      time(data.sessions[0].start) +
      ' to ' +
      time(data.sessions[0].end) +
      '.'
function run(text) {
  const info = RoomLanguage.parse(text, data.rooms)
  const reject = (reason) => {
    log.unshift({
      title: 'Report held for clarification',
      text,
      steps: trace('Timetable unchanged', esc(reason), 'help'),
    })
    $('error').hidden = false
    $('error').textContent = reason
    $('reset').hidden = false
  }
  if (!info.ready) return reject(info.error)
  if (info.start < 360 || info.end > 1320) return reject('Choose a time between 06:00 and 22:00 IST.')
  if (outages.some((o) => o.room === info.room && info.start < o.end && o.start < info.end))
    return reject('This overlaps a saved closure. Remove that closure before replacing it.')
  const { room, start, end } = info
  attempt([...outages, { room, start, end }], room + ' · ' + interval(info), { text })
}
// Preview only. A report must still pass the full checks in run().
function previewReport() {
  const input = $('incident')
  const preview = $('preview')
  if (!input || !preview) return
  const parsed = RoomLanguage.parse(input.value, data.rooms)
  const valid = parsed.ready && parsed.start >= 360 && parsed.end <= 1320 &&
    !outages.some((o) => o.room === parsed.room && parsed.start < o.end && o.start < parsed.end)
  const affected = data.sessions.filter((s) => valid && s.room === parsed.room &&
    s.end > parsed.start && s.start < parsed.end)
  const pending = !plan ? affected : []
  $('riskKey').hidden = !pending.length
  document.querySelectorAll('.event, .agendaItem').forEach((node) => {
    const match = pending.includes(data.sessions[Number(node.dataset.k)])
    node.classList.toggle('atRisk', match)
    if (match) node.setAttribute('aria-describedby', 'preview')
    else node.removeAttribute('aria-describedby')
  })
  const n = affected.length
  const location = esc(parsed.room) + ' · ' + (valid ? interval(parsed) : '')
  preview.hidden = !valid
  preview.innerHTML = valid ? icon('clock', 15) + '<b>' + location + '</b><span>' +
    (plan ? 'New report' : n + (n === 1 ? ' class' : ' classes') + ' affected') + '</span>' : ''
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'incident') {
    $('error').hidden = true
    previewReport()
  }
})
function compose() {
  const extra = outages.length > 0
  const presets = extra ? (outages.some((o) => o.room === 'B201') ? [3, 2] : [1, 2]) : [1, 2]
  const use =
    data === campusSample
      ? presets.filter((k) => !outages.some((o) => samples[k][2].includes(o.room)))
      : []
  return (
    '<h2>' +
    (extra ? 'Add a closure' : 'Which room is out?') +
    '</h2><p class="lead">' +
    (extra
      ? 'The agent will consider all current closures.'
      : 'Find a new room for each class. Keep the same start times.') +
    '</p>' +
    '<form class="form" id="intake"><label for="incident">Incident report</label><textarea id="incident" maxlength="500" rows="2" aria-describedby="preview error" placeholder="Include one room code and start and end times.">' +
    esc(draft) +
    '</textarea><div id="preview" aria-live="polite" hidden></div><div class="alert warn" role="alert" id="error" hidden></div><button type="submit" class="btn primary full">' +
    icon('spark', 20) +
    (extra ? 'Replan timetable' : 'Run agent') +
    '</button></form>' +
    (extra ? act('cancel', 'Back to plan', 'rowlink') :
      previousClosures?.length ? act('undo', icon('reset', 15) + 'Undo removal', 'rowlink') : '') +
    (use.length
      ? '<div class="examples"><div class="row"><span class="label">Try a scenario</span>' +
        (!extra ? act('trial', 'Lab challenge ' + icon('arrow', 15), 'link challenge') : '') +
        '</div>' +
        use
          .map((k) =>
            act(
              'preset',
              '<i class="glyph c' +
                (k === 1 ? 1 : 3) +
                '">' +
                icon(samples[k][0], 19) +
                '</i><span>' +
                samples[k][1] +
                '<small>' +
                esc(samples[k][2].match(/[A-Z]\d{3}/)[0]) +
                ' · ' +
                interval(RoomLanguage.parse(samples[k][2], data.rooms)) +
                '</small></span>' +
                icon('right'),
              'example',
              k,
            ),
          )
          .join('') +
        '</div>'
      : '')
  )
}
// Recompute the alternative for the current closures, including imported timetables.
// This comparison never changes the active assignments or the export.
function comparison() {
  const baseline = roomBaseline({ rooms: data.rooms, sessions: data.sessions, outages })
  if (RoomPlanner.verify(data.rooms, data.sessions, outages, baseline).length) return ''
  const affected = changeList()
  const total = affected.reduce((n, s) => n + s.size, 0)
  const seats = affected.reduce((n, s) => n + (baseline[s.id] ? s.size : 0), 0)
  const delta = plan.stats.seats - seats
  const bar = (label, value) =>
    '<div class="meter"><span>' + label + '</span><div><i style="width:' +
    (100 * value / total) + '%"></i></div><b>' + value + ' / ' + total + '</b></div>'
  const differences = affected.filter((s) => baseline[s.id] !== plan.assignments[s.id])
  const destination = (id) => id ? esc(id) : 'On hold'
  const rows = differences.map((s) =>
    '<tr><th scope="row">' + esc(s.title) + ' · ' + time(s.start) + '</th><td>' +
    destination(baseline[s.id]) + '</td><td>' + destination(plan.assignments[s.id]) + '</td></tr>'
  ).join('')
  return '<div class="row"><h3>Seats recovered</h3>' +
    tag(delta ? '+' + delta + (delta === 1 ? ' seat' : ' seats') : 'Same seat count', 'ok') +
    '</div>' + bar('Nearest first', seats) + bar('RoomShift', plan.stats.seats) +
    '<details><summary>How the plans compare</summary>' +
    '<p>Nearest first takes the first suitable room for each class in time order, favouring the same building and then the tightest fit. RoomShift considers all affected classes together. Both plans are checked against the same constraints.</p>' +
    (rows ? '<table><thead><tr><th>Different moves</th><th>Nearest first</th><th>RoomShift</th></tr></thead><tbody>' +
      rows + '</tbody></table>' : '<p>Both plans make the same room assignments.</p>') +
    '</details>'
}
function results() {
  const stats = plan.stats,
    affected = changeList()
  const total = affected.reduce((n, s) => n + s.size, 0)
  const cards = affected
    .map((s) => {
      const to = plan.assignments[s.id]
      const why = to ? esc(s.room) + ' ' + icon('arrow', 15) + ' ' + esc(to) : 'On hold'
      return act(
        'class',
        '<span><strong>' +
          esc(s.title) +
          '</strong><small>' +
          time(s.start) +
          ' · ' +
          s.size +
          ' seats</small></span><em class="' +
          (to ? '' : 'hold') +
          '">' +
          why +
          '</em>' +
          icon('right', 14),
        'choice',
        data.sessions.indexOf(s),
      )
    })
    .join('')
  const closures = outages
    .map((o, i) =>
      act(
        'manage',
        icon('block', 15) + esc(o.room) + ' · ' + interval(o) + icon('close', 14),
        'chip',
        i,
      ),
    )
    .join('')
  const title = approved
    ? 'Plan approved'
    : stats.held
      ? 'Review needed'
      : stats.affected
        ? 'Recovery plan'
        : 'No classes affected'
  const stat = stats.held
    ? tag(stats.held + ' on hold', 'warn')
    : tag(icon('check', 14) + 'Verified', 'ok')
  const extra = stats.held
    ? '<div class="alert warn">No valid placement for every class. Select a held class to see why. Export is paused.</div>'
    : ''
  const note =
    data === labExample && plan.assignments.c1 === 'B201' && plan.assignments.c2 === 'A103' &&
      outages.length === 2 && outages.every((o) => labExample.outages.includes(o))
      ? '<p class="alert ok">Moving Economics to B201 keeps the only available computer lab free for Python. A closest-room-first choice would leave 30 seats unplaced.</p>'
      : ''
  return (
    '<div class="row"><h2>' +
    title +
    '</h2>' +
    stat +
    '</div>' +
    (stats.affected
      ? '<div class="metrics"><b>' +
        stats.seats +
        ' of ' +
        total +
        ' seats</b> placed · ' +
        stats.rescued +
        ' of ' +
        stats.affected +
        ' classes</div>'
      : '<p class="lead">The room stays blocked for this period.</p>') +
    cards +
    extra +
    note +
    '<div class="summary row"><h3>Closures</h3>' +
    act('add', icon('plus', 16) + 'Add closure', 'link') +
    '</div><div class="chipGroup">' +
    closures +
    '</div>' +
    (approved
      ? act('export', icon('download') + 'Download updates', 'btn primary full')
      : !stats.held && stats.affected
        ? act('review', 'Review plan ' + icon('arrow'), 'btn primary full')
        : act('manage', 'Manage closures', 'btn full')) +
    '<div class="resultLinks">' +
    act('log', icon('log') + 'Agent log', 'rowlink') +
    (previousClosures !== null ? act('undo', icon('reset', 15) + 'Undo change', 'rowlink') : '') +
    '</div>'
  )
}
function render() {
  board()
  $('controls').innerHTML = composing || !plan ? compose() : results()
  previewReport()
}
function classInfo(s) {
  const dest = plan ? plan.assignments[s.id] : s.room,
    isMove = dest !== s.room
  const meta =
    '<div class="card"><h3>' +
    interval(s) +
    ' IST · ' +
    s.size +
    ' seats' +
    (s.group ? ' · ' + esc(s.group) : '') +
    '</h3><p>Needs ' +
    esc(features(s.needs)) +
    '.</p></div>'
  let details = ''
  if (isMove) {
    details =
      '<h3>Room comparison</h3>' +
      plan.alternatives[s.id]
        .map((a) => {
          const r = room(a.room),
            selected = a.room === dest
          const busy = data.sessions.find(
            (other) =>
              other !== s &&
              plan.assignments[other.id] === a.room &&
              other.start < s.end &&
              s.start < other.end,
          )
          const why = a.reasons.length
            ? esc(a.reasons.join(' · '))
            : busy
              ? 'Used by ' + esc(busy.title)
              : selected
                ? 'Meets all requirements'
                : 'Also feasible'
          return (
            '<div class="row entry"><div><b>' +
            esc(r.id) +
            '</b> · ' +
            r.capacity +
            ' seats' +
            (r.id === 'A102' && data === campusSample ? ' · Stairs only' : '') +
            '<p>' +
            why +
            '</p></div>' +
            tag(
              selected ? 'Selected' : a.reasons.length || busy ? 'Excluded' : 'Alternate',
              selected ? 'ok' : a.reasons.length || busy ? 'warn' : '',
            ) +
            '</div>'
          )
        })
        .join('')
  } else
    details =
      item(
        'Room ' + esc(dest),
        esc(room(dest).capacity) + ' seats · ' + esc(features(room(dest).features)),
      ) + act('closeRoom', 'Report closure for this class', 'btn full', data.sessions.indexOf(s))
  modal(s.title + (isMove ? ' · ' + s.room + ' → ' + (dest || 'On hold') : ''), meta + details)
}
function manage() {
  modal(
    'Manage closures',
    '<p>Removing a closure reruns the search. Any existing approval is cleared.</p>' +
      outages
        .map(
          (o, i) =>
            '<div class="entry row"><strong>' +
            esc(o.room) +
            ' · ' +
            interval(o) +
            '</strong>' +
            act('remove', 'Remove', 'link', i) +
            '</div>',
        )
        .join('') +
      act('add', 'Add closure', 'btn full'),
  )
}
function review() {
  if (
    !plan?.verified ||
    plan.stats.held ||
    RoomPlanner.verify(data.rooms, data.sessions, outages, plan.assignments).length
  )
    return
  modal(
    approved ? 'Download updates' : 'Review room changes',
    '<p>' +
      readable(data.date) +
      ' · IST</p><div class="card">' +
      changeList()
        .map(
          (s) =>
            '<div class="row entry"><strong>' +
            esc(s.title) +
            '<br><small>' +
            interval(s) +
            '</small></strong><b>' +
            esc(s.room) +
            ' → ' +
            esc(plan.assignments[s.id]) +
            '</b></div>',
        )
        .join('') +
      '</div>' +
      (approved
        ? '<pre class="preview">' +
          esc(RoomExports.notices(data, plan)) +
          '</pre><div class="links">' +
          act('ics', icon('download') + 'Calendar (.ics)', 'btn primary') +
          act('txt', icon('download') + 'Notices (.txt)', 'btn') +
          '</div>'
        : trace(
            'Capacity and access verified',
            'Every room has enough seats, equipment and required access.',
            'shield',
          ) +
          trace(
            'No schedule conflicts',
            'All start times are unchanged. No room is double-booked or closed during a class.',
            'calendar',
          ) +
          act('approve', icon('check') + 'Approve plan', 'btn primary full')) +
      '<p class="lead">Nothing is sent automatically. Downloads contain changed classes only.</p>',
  )
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function start(d) {
  data = d
  previousClosures = null
  outages = []
  log = []
  plan = null
  approved = original = composing = false
  draft = defaultText()
  render()
  document.querySelector('.scroll').scrollTo(0, 0)
}
function validData(d) {
  const name = (x) => typeof x === 'string' && x.trim() && x.length <= 80 && !/[\x00-\x1f]/.test(x)
  if (
    !d ||
    !name(d.name) ||
    !/^20\d\d-\d\d-\d\d$/.test(d.date) ||
    new Date(d.date + 'T00:00:00Z').toISOString().slice(0, 10) !== d.date
  )
    throw Error('Check the campus name and date (YYYY-MM-DD).')
  if (
    !Array.isArray(d.rooms) ||
    !Array.isArray(d.sessions) ||
    d.rooms.length < 1 ||
    d.rooms.length > 30 ||
    d.sessions.length < 1 ||
    d.sessions.length > 200
  )
    throw Error('Use 1–30 rooms and 1–200 classes.')
  if (
    d.rooms.some(
      (r) =>
        !name(r.id) ||
        !/^([A-Z]{1,6})\d{1,4}[A-Z]?$/.test(r.id) ||
        !name(r.building) ||
        !Array.isArray(r.features) ||
        !r.features.every(name),
    )
  )
    throw Error('Use uppercase room codes like A101, building names and a features list.')
  if (
    d.sessions.some(
      (s) =>
        !name(s.title) ||
        !name(s.id) ||
        s.start < 360 ||
        s.end > 1320 ||
        s.end - s.start < 30 ||
        !Array.isArray(s.needs) ||
        !s.needs.every(name) ||
        [s.group, s.teacher].some((x) => x != null && !name(x)),
    )
  )
    throw Error('Check class fields, duration (30 min or more) and 06:00–22:00 hours.')
  RoomPlanner.solve(d.rooms, d.sessions, [])
  return d
}
function importMenu() {
  modal(
    'Import timetable',
    '<p>Use an anonymised JSON file with one day of classes. The file stays in this tab and replaces the current workspace. Start with our sample to see the format.</p>' +
      act('template', icon('download') + 'Download example JSON', 'btn full') +
      item(
        'One campus day',
        'Use minutes after midnight in IST, from 06:00 to 22:00. Match room features to class needs exactly. The agent checks the original timetable before importing.',
      ) +
      '<div class="card"><label class="label" for="file">Choose a JSON file, up to 256 KB</label><input style="max-width:100%" type="file" id="file" accept=".json,application/json"><div id="fileError" role="alert" hidden class="alert warn"></div></div>' +
      act('load', 'Load timetable', 'btn primary full'),
  )
}
function showComposer(txt) {
  $('dialog').close()
  composing = true
  draft = txt
  render()
  $('incident').focus()
  $('incident').select()
}
function help() {
  modal(
    'How RoomShift works',
    '<p>Try the fictional campus, or import your own anonymised timetable. Everything runs locally once the page loads.</p>' +
      trace(
        'Describe the closure',
        'Give a room and a single time range on the displayed day. The English classifier checks the report and asks for clarification if it is uncertain.',
        'spark',
      ) +
      trace(
        'Inspect the new timetable',
        'The planner maximises seats, then classes, then favours the same building and fewer spare seats. Select a class to compare alternatives.',
        'grid',
      ) +
      trace(
        'Try a second failure',
        'On the demo, run the pipe report, then add the B201 projector failure. Close C301 too to see why the agent stops.',
        'zap',
      ) +
      trace(
        'Review before acting',
        'A separate checker verifies the plan. Review and approve the plan to export it. Reloading clears this tab’s work.',
        'shield',
      ) +
      act('trial', 'Try the lab challenge', 'btn primary full') +
      '<a href="demo.html" class="btn full">' +
      icon('play') +
      'Watch the demo</a>',
  )
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'intake') run($('incident').value.trim())
})
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]')
  if (!b) return
  const { act: a, k } = b.dataset
  const close = () => $('dialog').close()
  switch (a) {
    case 'x':
      close()
      break
    case 'schedule':
      document.querySelector('.board').scrollIntoView({ block: 'nearest' })
      break
    case 'help':
      help()
      break
    case 'rooms':
      modal(
        'Room directory',
        data.rooms
          .map((r) => item(esc(r.id) + ' · ' + r.capacity + ' seats', esc(features(r.features))))
          .join(''),
      )
      break
    case 'room': {
      const r = data.rooms[k]
      modal(
        r.id + ' · ' + r.capacity + ' seats',
        '<p>' +
          esc(features(r.features)) +
          '</p>' +
          data.sessions
            .filter((s) => (plan && !original ? plan.assignments[s.id] : s.room) === r.id)
            .sort((s, t) => s.start - t.start)
            .map((s) => item(esc(s.title), interval(s) + ' · ' + s.size + ' seats'))
            .join('') +
          act('report', 'Report closure', 'btn full', k),
      )
      break
    }
    case 'report':
      showComposer(data.rooms[k].id + ' is closed from 10:00 to 11:00.')
      break
    case 'log':
      viewLog()
      break
    case 'class':
      classInfo(data.sessions[k])
      break
    case 'closeRoom': {
      const s = data.sessions[k]
      showComposer(s.room + ' is closed from ' + time(s.start) + ' to ' + time(s.end) + '.')
      break
    }
    case 'undo':
      if (previousClosures !== null) attempt(previousClosures, 'Undid the last closure change.', null, true)
      break
    case 'listMode':
    case 'gridMode':
    case 'original':
    case 'new':
      if (a === 'listMode' || a === 'gridMode') agendaMode = a === 'listMode'
      else original = a === 'original'
      board()
      previewReport()
      $('boardBar').querySelector('[data-act="' + a + '"]').focus({ preventScroll: true })
      break
    case 'add': {
      const next = [samples[0], samples[1], samples[3], samples[2]].find(
        (s) => !outages.some((o) => s[2].includes(o.room)),
      )
      showComposer(data === campusSample && next ? next[2] : '')
      break
    }
    case 'preset':
      $('incident').value = samples[k][2]
      previewReport()
      $('error').hidden = true
      $('incident').focus()
      break
    case 'manage':
      manage()
      break
    case 'remove':
      close()
      attempt(
        outages.filter((o, i) => i !== Number(k)),
        'Removed ' + outages[k].room + ' · ' + interval(outages[k]),
      )
      break
    case 'cancel':
      composing = false
      render()
      break
    case 'export':
    case 'review':
      review()
      break
    case 'approve':
      if (
        !plan?.verified ||
        plan.stats.held ||
        RoomPlanner.verify(data.rooms, data.sessions, outages, plan.assignments).length
      )
        break
      approved = true
      log.unshift({
        title: 'Approved in this tab',
        text: 'Plan ' + revision + ' approved for download. No messages sent.',
        steps: '',
      })
      render()
      review()
      break
    case 'ics':
    case 'txt':
      if (approved && plan?.verified && !plan.stats.held) {
        download(
          'RoomShift-' + data.date + '.' + a,
          a === 'ics' ? RoomExports.calendar(data, plan, revision) : RoomExports.notices(data, plan),
          a === 'ics' ? 'text/calendar' : 'text/plain',
        )
      }
      break
    case 'data':
      importMenu()
      break
    case 'template':
      download('RoomShift-example.json', JSON.stringify(campusSample, null, 2), 'application/json')
      break
    case 'load': {
      const input = $('file'),
        f = input.files[0]
      try {
        if (!f || f.size > 262144) throw Error('Choose a JSON file under 256 KB.')
        const d = validData(JSON.parse(await f.text()))
        if ($('file') !== input || !$('dialog').open) return
        start(d)
        close()
      } catch (err) {
        if ($('file') === input) {
          $('fileError').hidden = false
          $('fileError').textContent = err.message
        }
      }
      break
    }
    case 'trial':
      modal(
        'Can both groups stay on time?',
        '<p>Two rooms close. Can you keep 64 students in class with only one computer lab?</p>' +
          '<div class="card"><h3>09:00–11:00 · Economics</h3><p>34 students need a projector. Both A103 and B201 work.</p></div>' +
          '<div class="card"><h3>10:00–11:00 · Python Lab</h3><p>30 students need computers. Only A103 has them.</p></div>' +
          '<p>Running this example replaces your current workspace with a fictional four-room timetable.</p>' +
          act('lab', 'Run lab challenge', 'btn primary full'),
      )
      break
    case 'lab':
      close()
      runLab()
      break
    case 'reset':
      modal(
        'Reset workspace?',
        '<p>Clear the current closures, imported data and log, and restore the demo timetable. This only affects this tab.</p>' +
          act('confirmReset', 'Reset to demo', 'btn primary full'),
      )
      break
    case 'confirmReset':
      close()
      start(campusSample)
      break
  }
})
function runLab() {
  start(labExample)
  attempt(labExample.outages, 'A101 · 09:00–11:00 and A102 · 10:00–11:00')
}
compact.addEventListener('change', ({ matches }) => {
  agendaMode = matches
  board()
  previewReport()
})
if (new URLSearchParams(location.search).get('example') === 'lab') runLab()
else render()
