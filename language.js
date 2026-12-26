// RoomShift incident intake. All training data is synthetic and authored here.
// A small English text classifier runs locally. Deterministic safety checks can
// veto a suggested closure. They never turn a different prediction into one.
;(function (root) {
  'use strict'

  // Room IDs and time ranges are stripped before learning or scoring, so the
  // model cannot learn that a particular place or hour implies a closure.
  const examples = {
    close: [
      'close the room',
      'room is closed',
      'closed due to flooding',
      'room blocked',
      'temporarily unavailable',
      'unavailable for maintenance',
      'under repair',
      'closed for repairs',
      'close for repairs',
      'water leak reported',
      'flooding in the room',
      'water leak in ceiling',
      'burst water pipe',
      'pipe burst',
      'power outage',
      'power failure in the hall',
      'power cut due to works',
      'electrical fault room unavailable',
      'lab out of service',
      'building works room closed',
      'room is unusable',
      'shut down the room',
      'block this classroom',
      'room offline',
      'room closure for maintenance',
      'room locked for maintenance',
      'room shut',
      'out of action',
      'block the room for cleaning',
      'unsafe to use',
      'room is out of order',
      'closed for cleaning',
      'closed',
      'blocked',
      'room unavailable',
      'close it',
      'please close',
      'closed for water leak',
      'block it',
      'closed on request',
      'temporarily blocked',
      'room unavailable due to projector fault',
      'projector failure room closed',
      'room is unavailable',
      'closure confirmed',
      'locked',
      'leaking roof',
      'off limits',
    ],
    open: [
      'room is open',
      'it is now available',
      'the room is usable',
      'reopen this room',
      'room reopened',
      'repair is finished',
      'repairs complete',
      'back in service',
      'back online',
      'room now working',
      'power restored',
      'power is back',
      'outage ended',
      'leak fixed',
      'water leak resolved',
      'fault resolved',
      'cancel the closure',
      'closure cancelled',
      'closure canceled',
      'lift the block',
      'cancel room closure',
      'block removed',
      'maintenance finished',
      'unblock this room',
      'ready to use',
      'open again',
      'room unlocked',
      'room cleared',
      'lab has reopened',
      'pipe repaired',
      'access restored',
      'classroom available again',
    ],
    uncertain: [
      'is the room closed',
      'may be closed',
      'possible closure',
      'can we close it',
      'please check this room',
      'verify if available',
      'perhaps under repair',
      'potential outage',
      'check for a leak',
      'suspected water leak',
      'room might be blocked',
      'is maintenance planned',
      'could we use this room',
      'not confirmed',
      'is it open',
      'is it available',
      'can someone confirm',
      'check whether unusable',
      'maybe not working',
      'please investigate',
      'if repairs happen',
      'please verify the report',
      'unconfirmed fault',
      'might need repairs',
      'possible leak reported',
      'should it be closed',
      'is it offline',
      'check the time',
      'any news on this',
      'confirm status',
      'where is the class',
      'can i book this room',
    ],
    other: [
      'reserve the classroom',
      'book a room',
      'meeting in the hall',
      'class starts',
      'projector down',
      'projector broken',
      'laptop not working',
      'class cancelled',
      'move the lecture',
      'class rescheduled',
      'students attending',
      'exam booking',
      'close the window',
      'close the door',
      'close the ticket',
      'door closed',
      'bring a projector',
      'room capacity',
      'faculty meeting',
      'room booking',
      'seminar scheduled',
      'booking confirmed',
      'lunch break',
      'please install software',
      'training session in lab',
      'bring markers',
      'change my class',
      'cancel today lecture',
      'chair broken',
      'schedule a tutorial',
      'the weather is nice',
      'wifi down',
    ],
  }

  const stopwords = new Set(
    'the it that this is was to please a an has from in of at by due for on be'.split(' '),
  )
  const words = (text) =>
    (text.toLowerCase().match(/[a-z]+/g) || []).filter((t) => !stopwords.has(t))
  function features(text) {
    const terms = words(text)
    return [...new Set(terms.concat(terms.slice(1).map((term, i) => terms[i] + ' ' + term)))]
  }

  // Multinomial Naive Bayes with binary unigram/bigram counts, equal class
  // priors and additive smoothing. Train once per page. Scores are relative
  // model preferences, not calibrated probabilities of real-world outages.
  function train(corpus) {
    const vocabulary = new Set()
    const models = Object.entries(corpus).map(([intent, rows]) => {
      const counts = new Map()
      let total = 0
      for (const row of rows) {
        for (const term of features(row)) {
          vocabulary.add(term)
          counts.set(term, (counts.get(term) || 0) + 1)
          total++
        }
      }
      return { intent, counts, total }
    })
    const alpha = 0.22
    return (text) => {
      const tokens = features(text).filter((term) => vocabulary.has(term))
      const scores = models
        .map(({ intent, counts, total }) => ({
          intent,
          value: tokens.reduce(
            (s, token) =>
              s + Math.log(((counts.get(token) || 0) + alpha) / (total + alpha * vocabulary.size)),
            0,
          ),
        }))
        .sort((a, b) => b.value - a.value)
      const best = scores[0]
      const score = 1 / scores.reduce((s, item) => s + Math.exp(item.value - best.value), 0)
      return { intent: tokens.length ? best.intent : 'other', score }
    }
  }
  const classify = train(examples)

  // Parse both endpoints independently. A bare "10" is ambiguous even if
  // the next endpoint says "pm". Do not infer a missing meridiem or date.
  const clock = /\b(?:noon|\d{1,2}:\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m)\b/gi
  function minutes(token) {
    if (token === 'noon') return 720
    const [, hours, mins = '0', meridiem] = token.match(/^(\d+)(?::(\d+))?\s*([ap]m)?$/)
    let h = Number(hours)
    const m = Number(mins)
    if (m > 59 || h > 23 || (meridiem && (h < 1 || h > 12))) return null
    if (meridiem) h = (h % 12) + (meridiem === 'pm' ? 12 : 0)
    return 60 * h + m
  }

  // With only one AM/PM marker, "7:00 to 8:00 pm" might mean 1 or 13
  // hours. Ask instead of silently picking the longer disruption.
  function ambiguousPeriod(times, start, end) {
    const [a, b] = times.map((t) => t[0])
    const marked = (s) => /[ap]m$/.test(s)
    if (marked(a) === marked(b) || a === 'noon' || b === 'noon') return false
    const bare = marked(a) ? end : start
    if (bare < 60 || bare >= 780) return false
    const alternative = bare >= 720 ? bare - 720 : bare + 720
    return marked(a) ? alternative > start : alternative < end
  }

  // Read the entire message here. The classifier's most informative clause
  // may be the original notice, with a correction in a separate sentence.
  function withdrawal(text) {
    return (
      /\b(?:ignored?|disregard(?:ed)?|withdraw(?:n)?|withdrew|retract(?:ed|ion)?|rescinded|revoked|superseded|incorrect|mistake|mistaken(?:ly)?|erroneous|void)\b/.test(
        text,
      ) ||
      /\b(?:scratch that|never mind|nevermind|in error|false alarm|called off|stand down|take it back)\b/.test(
        text,
      )
    )
  }

  function reversal(text) {
    return (
      /\b(?:open|reopen\w*|available|unblock\w*|fixed|resolv\w*|restor\w*|cancel\w*|repaired|ended|lifted|unlocked|finished|completed?|cleared|usable|operational|sorted)\b/.test(
        text,
      ) ||
      /\b(?:back (?:online|in (?:use|service)|to normal)|all (?:clear|good)|as (?:normal|usual)|safe to use|ready (?:for use|to use))\b/.test(
        text,
      ) ||
      /\b(?:(?:fine|ok|okay|working|free) (?:again|now)|(?:now|is|it's) (?:fine|ok|okay|working|free))\b/.test(
        text,
      ) ||
      /\b(?:repairs?|maintenance|work|fix|issue|outage|leak|power) (?:(?:is|are|has|have|been|now|already) )*(?:done|over|back|stopped)\b/.test(
        text,
      )
    )
  }

  function parse(text, rooms) {
    let room = null,
      start = null,
      end = null,
      score = 0
    const result = (intent, error) => ({
      intent,
      room,
      start,
      end,
      ready: !error && intent === 'close',
      error,
      score,
    })
    if (typeof text !== 'string' || !text.trim() || text.length > 500) {
      return result('uncertain', 'Describe one closure in 1–500 characters.')
    }
    const normalized = text
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\b12\s+noon\b/g, 'noon')
      .replace(/[–—−]/g, '-')
      .replace(/[’‘]/g, "'")
      .replace(/\b([ap])\.m\.(?=\s|$|[,;-])/g, '$1m')
    const ids = new Map((rooms || []).map((r) => [r.id.toLowerCase().replace(/[ -]/g, ''), r.id]))
    const times = [...normalized.matchAll(clock)]
    const codes = new Set()
    const message = normalized
      .replace(clock, ' ')
      .replace(/\b(?:[a-z]{1,6}-?|[a-z]\s+)\d{1,4}[a-z]?\b/g, (code) => {
        codes.add(code.replace(/[ -]/g, ''))
        return ' '
      })
    if (codes.size === 1) room = ids.get([...codes][0]) ?? null
    const semantic = message.replace(/\b(?:from|to|until|till|through|between|and)\b/g, ' ')
    // If the report names both an issue and an explicit closure, prefer
    // the status-bearing phrase. A broken projector alone is insufficient.
    const clauses = semantic
      .split(/[.,;!]/)
      .filter((clause) => /\b(?:unavailable|unusable|close|closed|blocked|closure)\b/.test(clause))
    const input = (clauses.length ? clauses.join(' ') : semantic).replace(/\b(?:today|ist)\b/g, ' ')
    // Give a direct request with a named room its object after removing IDs.
    const model = classify(input.replace(/\b(close|block)(?:\s+it)?\s*(?=$|[.,;!-])/g, '$1 room'))
    score = model.score
    if (times.length === 2) {
      const [a, b] = times
      const joiner = normalized.slice(a.index + a[0].length, b.index).trim()
      if (
        /^(?:-|to|until|till|through)$/.test(joiner) ||
        (joiner === 'and' && /\bbetween\s*$/.test(normalized.slice(0, a.index)))
      ) {
        start = minutes(a[0])
        end = minutes(b[0])
      }
    }

    // A question, speculative report or reversal must never create a block.
    const status = message.replace(/\s+/g, ' ')
    const subject = room || 'the room'
    if (withdrawal(status)) {
      return result(
        'uncertain',
        'Is ' +
          subject +
          ' still closed? The report looks withdrawn. Enter a fresh closure to proceed.',
      )
    }
    if (
      /[?]|\b(?:if|possibly|possible|maybe|might|may|could|would|should|can|whether|suspect\w*|potential\w*|unsure|uncertain|perhaps|rumou?r\w*|unconfirmed|check|verify|investigate|tentative\w*|consider|propose\w*|likely|either|or|unless|guess|seems?)\b/.test(
        message,
      ) ||
      /^\s*(?:is|are|was|will|when|why|how|where|does|did)\b/.test(normalized) ||
      /\b(?:no|not|never|without|false|none|avoid|except|do not|dont|cannot|won't|\w+n't)\b/.test(
        message,
      )
    ) {
      return result('uncertain', 'Enter a confirmed closure, without questions or negation.')
    }
    if (reversal(status)) {
      return result(
        model.intent === 'other' ? 'other' : 'open',
        'Is ' +
          subject +
          ' still closed? The report suggests a reopening or cancellation. No changes made.',
      )
    }
    if (
      /\b(?:projector|screen|wifi|wi-fi|laptop|computer|door|window|ticket|entrance|printer|network)\s+(?:(?:is|temporarily|has been|will be|now)\s+)*(?:unavailable|offline|closed|blocked|unusable|out of service)\b/.test(
        message,
      )
    ) {
      return result('uncertain', 'Confirm that the whole room is unavailable.')
    }
    if (codes.size > 1) return result('uncertain', 'Report one room at a time.')
    if (!room && codes.size === 0 && model.intent === 'other') {
      return result('other', 'Describe one room closure with its start and end.')
    }
    if (!room) return result('uncertain', 'Enter a room code shown on the timetable.')
    if (
      /\b(?:tomorrow|yesterday|next|last|monday|tuesday|wednesday|thursday|friday|saturday|sunday|daily|weekly|every|utc|gmt|[ecmp][ds]t|ces?t|bst|sgt|jst|a[ew][sd]t)\b/.test(
        semantic,
      )
    ) {
      return result('uncertain', 'Use one interval on the displayed day, in IST.')
    }
    if (
      start === null ||
      end === null ||
      ambiguousPeriod(times, start, end) ||
      times.some((t) =>
        /(?:~|\b(?:about|around|roughly|approx(?:imately)?\.?))\s*$/.test(
          normalized.slice(0, t.index),
        ),
      )
    ) {
      return result(
        'uncertain',
        'When is ' + subject + ' closed? Use exact times like 10:00–12:00 or 10 am–12 pm.',
      )
    }
    if (start >= end || /\d/.test(semantic)) {
      return result('uncertain', 'Give one start and a later end on the displayed day, in IST.')
    }
    if (model.intent === 'other') return result('other', 'This does not describe a room closure.')
    if (model.intent === 'open' && score >= 0.57)
      return result('open', 'This sounds like a reopening. No closure added.')
    const closureEvidence =
      /\b(?:clos(?:e|ed|ure|ing)|block(?:ed)?|unavailable|unusable|shut|locked|unsafe|offline|off limits|out of (?:action|service|order)|under repair|water leak|pipe burst|burst pipe|power (?:outage|failure|cut)|flooding|leaking roof|ceiling leak)\b/.test(
        semantic,
      )
    if (!closureEvidence || model.intent !== 'close' || score < 0.57) {
      return result('uncertain', 'State that the room is closed or unavailable.')
    }
    return result('close', '')
  }

  const api = Object.freeze({ parse })
  root.RoomLanguage = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})(globalThis)
