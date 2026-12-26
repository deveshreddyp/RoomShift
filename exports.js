/* Local downloads only. No recipients, invitations or remote calendar writes. */
;(function () {
  'use strict'

  const clean = (value) =>
    String(value ?? '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
      .trim()
  const escapeText = (value) => clean(value).replace(/[\\,;]/g, '\\$&')
  const pad = (n) => String(n).padStart(2, '0')
  const clock = (minutes) => pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60)
  const stamp = (date) => date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'

  function changes(data, plan) {
    if (plan?.verified !== true || plan.stats?.held !== 0)
      throw new Error('Only complete, verified plans can be exported.')
    const day = data.date
    const date = new Date(day + 'T00:00:00Z')
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== day
    )
      throw new Error('Invalid calendar date.')
    const rooms = new Set(data.rooms.map((r) => r.id))
    const result = []
    for (const s of data.sessions) {
      if (
        !Object.prototype.hasOwnProperty.call(plan.assignments, s.id) ||
        !rooms.has(plan.assignments[s.id])
      )
        throw new Error('Missing or invalid destination.')
      const dest = plan.assignments[s.id]
      if (dest === s.room) continue
      const details = []
      if (s.group) details.push('Cohort ' + clean(s.group))
      if (s.teacher) details.push('Instructor ' + clean(s.teacher))
      result.push({ s, dest, title: clean(s.title) || clean(s.id), details })
    }
    if (!result.length) throw new Error('No room changes to export.')
    return result.sort((a, b) => a.s.start - b.s.start)
  }

  function notices(data, plan) {
    const entries = changes(data, plan).map(({ s, dest, title, details }) =>
      [
        title + ' · ' + clock(s.start) + '–' + clock(s.end) + ' IST',
        'Please go to ' + clean(dest) + ' instead of ' + clean(s.room) + '. Class time is unchanged.',
        ...details,
      ].join('\n'),
    )
    return [clean(data.name) + ' · Room changes for ' + data.date, ...entries].join('\n\n') + '\n'
  }

  // iCalendar lines carry up to 75 UTF-8 octets including the continuation
  // space. Iterate code points so a fold cannot split a multi-byte character.
  function fold(line) {
    let output = '',
      used = 0
    for (const char of line) {
      const cp = char.codePointAt(0)
      const width = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4
      if (used + width > 75) {
        output += '\r\n '
        used = 1
      }
      output += char
      used += width
    }
    return output
  }

  function calendar(data, plan, revision = 1) {
    if (!Number.isInteger(revision) || revision < 0 || revision > 2147483647)
      throw new RangeError('Invalid calendar revision.')
    const updates = changes(data, plan)
    const startOfDay = Date.parse(data.date + 'T00:00:00+05:30')
    const utc = (minutes) => stamp(new Date(startOfDay + minutes * 60000))
    const created = stamp(new Date())
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//RoomShift//Campus timetable//EN',
      'CALSCALE:GREGORIAN',
    ]
    for (const { s, dest, title, details } of updates) {
      // Keep the identity independent of room, revision and export time.
      const uid = [data.name, data.date, s.id].map(encodeURIComponent).join('/') + '@roomshift.invalid'
      const description = [clean(data.name), 'Moved from ' + clean(s.room), ...details].join(' · ')
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + uid,
        'SEQUENCE:' + revision,
        'DTSTAMP:' + created,
        'DTSTART:' + utc(s.start),
        'DTEND:' + utc(s.end),
        'SUMMARY:' + escapeText(title),
        'LOCATION:' + escapeText(dest),
        'DESCRIPTION:' + escapeText(description),
        'END:VEVENT',
      )
    }
    lines.push('END:VCALENDAR')
    return lines.map(fold).join('\r\n') + '\r\n'
  }

  const api = Object.freeze({ calendar, notices })
  if (typeof module === 'object' && module.exports) module.exports = api
  else globalThis.RoomExports = api
})()
