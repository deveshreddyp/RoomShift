# RoomShift

**Find another classroom without moving the class time.** An on-device scheduling agent for campus coordinators.

[Try RoomShift](https://deveshreddyp.github.io/RoomShift/) · [Watch the 72-second demo](https://deveshreddyp.github.io/RoomShift/demo.html) · [Direct MP4](https://deveshreddyp.github.io/RoomShift/demo.mp4)

A pipe bursts in A101 just before two classes. A102 looks like an easy replacement. It has enough seats, but it has stairs. One cohort needs step-free access. When the next room loses its projector, the coordinator has to start over, check every constraint again and notify the right groups before class.

RoomShift reads a short incident report, identifies affected sessions, searches for a conflict-free assignment and explains its exclusions. A coordinator approves the result before downloading a calendar and notices. Everything runs locally after the page loads. No API keys, personal records or external model service are needed.

[![RoomShift timetable showing the verified recovery plan](poster.jpg)](https://deveshreddyp.github.io/RoomShift/demo.html)

## A one-minute test

1. Select **Run agent** on the fictional North Campus timetable. Data Systems moves to B201, Product Design to A102. Both keep their times, covering 76 seats. Select Data Systems to inspect the rejected options.
2. Select **Add closure**, then **Replan timetable** for the B201 projector outage. Data Systems moves to C301. Compare Original and Proposed. The other 14 classes stay put.
3. Add the next closure, C301. The agent holds Data Systems for human review and blocks export. Remove C301 from the closure list to recover both sessions.
4. Choose **Review plan → Approve plan**. Download the two changed sessions as an iCalendar file or a plain-text notice. No messages are sent.
5. For a different outcome try “Is A101 closed from 10:00 to 12:00?” The agent asks for confirmation and leaves the timetable unchanged.

**Try the lab challenge** below the timetable to see why the agent plans across classes. If Economics takes the nearest room, the Python group loses its only viable computer lab. The joint plan seats all 64 instead of 34. This is a designed example, separate from the benchmark.

## Implementation

- **Observe and classify** — [language.js](language.js) trains a multinomial Naive Bayes classifier from 144 local synthetic phrases using binary word and bigram features. It distinguishes closure, reopening, uncertain and unrelated messages. The score is an uncalibrated routing signal. Format and ambiguity checks can veto a prediction. A reopening needs manual removal from the closure list.
- **Plan** — [planner.js](planner.js) fixes every unaffected class, builds room candidates and uses memoised search over room availability. It maximises occupied seats, then classes placed, then minimises building changes and finally unused capacity. An impossible placement can be held. The search stops with an error if it reaches a resource limit. No partial search result is approved.
- **Check and adapt** — A separate verification pass reconstructs the schedule and checks capacity, required equipment and access, overlap, closure windows and fixed assignments. [app.js](app.js) replans from the original day with all active closures and invalidates prior approval after changes. The agent log shows the input, decisions, rejected reports and verification.
- **Act** — [exports.js](exports.js) builds local notices and iCalendar events for changed sessions only. Events use stable identifiers and UTC timestamps converted from IST. This prototype has no access to a college's systems, authentication, outbound messaging or live bookings.

## Reproduce

Open **index.html** in a modern browser, or run the following from the repository root and open http://localhost:8000.

    python3 -m http.server 8000 --bind 127.0.0.1

The checks use Node.js 20 or later and its built-in test runner. No package installation is required.

    node --test test/*.test.cjs
    node test/benchmark.cjs
    node test/benchmark.cjs --example

The 70 tests include the full two-closure walkthrough, a held class, unsafe plan rejection, iCalendar escaping and a comparison against exhaustive search on 200 seeded small timetables. The classifier routed 8 actionable and withheld 12 non-actionable messages in a separate hand-written synthetic holdout. This does not establish real-world accuracy.

### What does planning buy?

[Benchmark](test/benchmark.cjs), seed 20261226. Across 300 synthetic timetables with 1–4 closures, 1,231 affected classes accounted for 36,192 seat-visits. Both methods passed the verifier for every timetable. The chronological baseline takes a valid same-building room first, then the tightest fit, with more constrained classes prioritised at equal start times.

| Method | Seat-visits placed | Classes placed | Held |
| --- | ---: | ---: | ---: |
| Chronological greedy | 17,117 | 621 | 610 |
| RoomShift | 17,169 | 623 | 608 |

The planner recovered 52 additional seat-visits across four timetables and tied the baseline on 296. A seat-visit counts one occupied seat in one session, so repeated students can count more than once. These are simulated comparisons, not a claim about a real campus.

## Bring a timetable

Use **Import timetable → Download example JSON**. Edit the anonymised sample, then select and load the file. Use a name, an ISO date, 1–30 rooms and 1–200 sessions. Room IDs use uppercase letters followed by digits, for example A101. Each room needs a building, capacity and a list of features. Sessions need a unique ID, title, room, size, required features, start and end. Group and teacher codes are optional. Use integer minutes after midnight IST, 06:00–22:00, at least 30 minutes per class. Only provide the base timetable. Enter closures through the app. File size limit is 256 KB. Refreshing discards local changes.

## Scope and credits

The English classifier handles one confirmed room and one same-day interval at a time. It can misinterpret unfamiliar wording. Verify all changes before use. Step-free access and equipment rely on the supplied inventory. Building changes are a proxy for distance. There is no walking-time model, live room availability check or rescheduling across days. If rooms are scarce the seat-first objective can disadvantage smaller cohorts. A person must resolve holds.

Prepared for Cosmicraft Labs’ AI Agent Hackathon 2026. OpenAI Codex assisted with implementation, synthetic examples, tests, documentation and demo preparation. The walkthrough uses captures of the functioning app, editorial highlights, captions and an AI-generated voice from OpenAI Sound. All campus data is fictional. [DM Sans](fonts/OFL.txt) is included under the SIL Open Font License.
