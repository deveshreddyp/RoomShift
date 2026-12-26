# RoomShift

**Find another classroom without moving the class time.** An on-device scheduling agent for campus coordinators.

[Try RoomShift](https://deveshreddyp.github.io/RoomShift/) · [Watch the 109-second demo](https://deveshreddyp.github.io/RoomShift/demo.html) · [Direct MP4](https://deveshreddyp.github.io/RoomShift/demo.mp4)

A pipe bursts in A101 just before two classes. A102 looks like an easy replacement. It has enough seats, but it has stairs. One cohort needs step-free access. When the next room loses its projector, the coordinator has to start over, check every constraint again and notify the right groups before class.

RoomShift reads a short incident report, identifies affected sessions, searches for a conflict-free assignment and explains its exclusions. A coordinator approves the result before downloading a calendar and notices. Everything runs locally after the page loads. No API keys, personal records or external model service are needed.

[![RoomShift timetable showing the verified recovery plan](poster.jpg)](https://deveshreddyp.github.io/RoomShift/demo.html)

On a phone the timetable opens as a chronological list. Switch between the grid and list with the two view buttons. Type a closure to preview the affected classes before running the agent. **Undo change** restores the previous closures and requires fresh approval before export.

## Try the lab challenge

Select **Lab challenge → Run lab challenge** in the recovery panel. Two classrooms close. Economics starts first and can go to either spare room. Python needs the computers in A103. Taking the nearest room first seats 34 students and leaves the Python group without a room. Planning both moves together seats all 64. This is a designed example.

[Open the solved lab example](https://deveshreddyp.github.io/RoomShift/?example=lab) or choose a chapter in the [captioned demo](https://deveshreddyp.github.io/RoomShift/demo.html). Expand **How the plans compare** below the timetable to inspect each different assignment. Both results are computed and checked on the current schedule, including after new closures and imports. Reset to the demo for the next test.

## A one-minute test

1. Select **Run agent** on the fictional North Campus timetable. Data Systems moves to B201, Product Design to A102. Both keep their times, covering 76 seats. Select Data Systems to inspect the rejected options.
2. Select **Add closure**, then **Replan timetable** for the B201 projector outage. Data Systems moves to C301. Compare Original and Proposed. The other 14 classes stay put.
3. Add the next closure, C301. The agent holds Data Systems for human review and blocks export. Remove C301 from the closure list to recover both sessions.
4. Choose **Review plan → Approve plan**. Download the two changed sessions as an iCalendar file or a plain-text notice. No messages are sent.
5. For a different outcome try “A101 closed 10:00 to 12:00. Please disregard.” The agent asks for confirmation and leaves the timetable unchanged.

## Implementation

- **Observe and classify** — [language.js](language.js) trains a multinomial Naive Bayes classifier from 144 local synthetic phrases using binary word and bigram features. It distinguishes closure, reopening, uncertain and unrelated messages. The score is an uncalibrated routing signal. Checks for withdrawn reports, contradictory statements, dates and ambiguous times can veto a prediction and request clarification. A reopening needs manual removal from the closure list.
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

The automated tests include the full two-closure walkthrough, a held class, unsafe plan rejection, iCalendar escaping and a comparison against exhaustive search on 200 seeded small timetables. The classifier routed 8 actionable and withheld 12 non-actionable messages in a separate hand-written synthetic holdout. This does not establish real-world accuracy.

### What does planning buy?

[Benchmark](test/benchmark.cjs), seed 20261226. Across 300 synthetic timetables with 1–4 closures, 1,231 affected classes accounted for 36,192 seat-visits. Both methods passed the verifier for every timetable. The [chronological baseline](comparison.js) takes a valid same-building room first, then the tightest fit, with more constrained classes prioritised at equal start times.

| Method | Seat-visits placed | Classes placed | Held |
| --- | ---: | ---: | ---: |
| Chronological greedy | 17,117 | 621 | 610 |
| RoomShift | 17,169 | 623 | 608 |

The planner recovered 52 additional seat-visits across four timetables and tied the baseline on 296. A seat-visit counts one occupied seat in one session, so repeated students can count more than once. These are simulated comparisons, not a claim about a real campus.

### What happens on a crowded timetable?

We replayed a published solver schedule for the ITC 2007 curriculum timetabling instance **comp01**. We simulated a full-day closure for each of six rooms on each of five days. All 30 plans passed verification. We also compared each decision with an independent count of vacancies in the original schedule.

| Outcome for the 156 affected lectures | Count |
| --- | ---: |
| Moved into a room with enough seats | 40 |
| Held because every other room was busy | 83 |
| Held because all vacant rooms were too small | 33 |

RoomShift made every feasible move under these constraints. Four of the original 160 lectures were assigned a room one seat too small. We kept their slots blocked and excluded them from scoring. Periods are fixed and we assume no equipment, access or building differences. This is an offline benchmark with simulated disruptions. The app has not been tested in a live deployment.

To reproduce, save the raw [instance](https://github.com/Docheinstein/itc2007-cct/blob/1722616f834e5a5d0faffa25e99ef3a9def922e0/datasets/comp01.ctt) and [solver timetable](https://github.com/Docheinstein/itc2007-cct/blob/1722616f834e5a5d0faffa25e99ef3a9def922e0/results/races/comp01.ctt.sol) from Docheinstein/itc2007-cct. The [replay script](test/udine.cjs) checks both input hashes.

    node test/udine.cjs comp01.ctt comp01.ctt.sol

## Bring a timetable

Use **Import timetable → Download example JSON**. Edit the anonymised sample, then select and load the file. Use a name, an ISO date, 1–30 rooms and 1–200 sessions. Room IDs use uppercase letters followed by digits, for example A101. Each room needs a building, capacity and a list of features. Sessions need a unique ID, title, room, size, required features, start and end. Group and teacher codes are optional. Use integer minutes after midnight IST, 06:00–22:00, at least 30 minutes per class. Only provide the base timetable. Enter closures through the app. File size limit is 256 KB. Refreshing discards local changes.

## Scope and credits

The English classifier handles one confirmed room and one same-day interval at a time. It can misinterpret unfamiliar wording. Verify all changes before use. Step-free access and equipment rely on the supplied inventory. Building changes are a proxy for distance. There is no walking-time model, live room availability check or rescheduling across days. If rooms are scarce the seat-first objective can disadvantage smaller cohorts. A person must resolve holds.

Prepared for Cosmicraft Labs’ AI Agent Hackathon 2026. OpenAI Codex assisted with implementation, synthetic examples, tests, documentation and demo preparation. The walkthrough uses captures of the functioning app, editorial highlights, captions and an AI-generated voice from OpenAI Sound. The campus examples in the app and video are fictional. [DM Sans](fonts/OFL.txt) is included under the SIL Open Font License.
