# JiggaScout 2027.1.0 — Coach / Central Junction guide

One Central Junction watches Red 1, five Scout tablets watch Red 2, Red 3, Blue 1, Blue 2, Blue 3. For reliable field use confirm rules/FTA and test the full physical network; the software has an offline workflow. The 2026 REBUILT template is for supervised historical training, not 2027 game rules.

## 1. Prepare the tablets

- Export backups of useful records, install matching production 2027.1.0 on all tablets (use `adb install -r` over signed stable 1.0.0). Keep Lab separate. Android 9+; no Google account or Play Store required.
- Pair each Scout with the Junction in Android Bluetooth settings. Do not pair Scouts to each other for app sync.
- Use unique tablet names, short training aliases/initials and test records. Do not put private student data in shared notes or exports.

## 2. Configure the Junction once

1. Fresh install → **Setup wizard → Tablet identity**: choose **Central Junction**, name the tablet and allow Nearby devices when requested.
2. **Event configuration**: choose the event and your team number, lead alias/initials; save. Verify the desired form and import the schedule through **Event & forms**. The form is pinned when a match is activated and prior versions remain intact. For a Jan 4 practice use the included [Belleville lineup](../examples/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv) and 2026 shift training form; for a new game customize the approved form.
3. Start Junction after valid setup. In normal configured use it automatically starts/resumes in foreground unless deliberately stopped.
4. On each Scout use the Setup wizard, select Scout, name it, allow Nearby devices and select the already paired Junction. The coach explicitly approves each device and assigns a unique station after the first durable exchange.
5. Ready requires five current synchronized Scout assignments, not just Bluetooth pairing. Finish later is a training option; absent Scouts remain unconfirmed. Reopen the wizard under Settings if needed.

![Tablet identity](../media/v2027.1.0/01-tablet-identity.webp)
![Event configuration](../media/v2027.1.0/02-event-configuration.webp)
![All 5 Scout devices ready](../media/v2027.1.0/05-junction-ready.webp)

On old configured production tablets the wizard need not force a fresh setup; the owning Junction establishes current configuration once. Verify the event, team, schedule, form and unique stations in Settings and Event & forms before activating a real match. On an event/station change, old drafts and submitted reports stay with their original context.

## 3. Run matches and review

- **Scout match → Activate match**. The Junction and Scouts should all display their assigned robot. A match does not start merely by importing a schedule.
- Orange match border means pending. Blue Junction border means its own Red 1 report is confirmed but other stations are outstanding. Green Junction border means six exact report receipts. Scout green means that exact submission was received.
- **Review** a station, enter a reason to return a report, and ask the Scout to resubmit corrected values. The confirmed count decreases until the new receipt. History and original form revisions remain intact.
- Usually advance only at 6/6. **Advance anyway…** warns about missing stations; never invent their reports.
- **Junction results**: inspect confirmed report counts, compare teams by metric/filter/form version, view match coverage in competition order, export backup and CSV. Not observed is excluded from numeric/boolean metrics; zero/No is observed.

![Six confirmed reports](../media/v2027.1.0/13-junction-six-confirmed.webp)
![Review and return](../media/v2027.1.0/16-review-return.webp)

## 4. Optional public event information

Only the owning Junction with the exact TBA event code can retrieve the public data. In **Event & forms → The Blue Alliance schedule** (or Settings → Event & public data), enter your TBA **read** key locally, explicitly fetch, review the preview and import new complete matches. No automatic match activation; existing lineups/reports are protected. In Junction results, explicitly refresh TBA ranking, results/OPR, Statbotics EPA or selected-team FRC Analytics. Separate timestamps and stale/error labels remain visible. Official alliance results are not individual scouting results. Your key is never broadcast or exported, and no scouting notes go to these services. Offline CSV/JSON and local observations are primary; public retrieval is optional.

## 5. Transfer to JiggaGrid

On owning Junction: **Junction results → Export to JiggaGrid** or **Settings → Files & backup → Export to JiggaGrid**. Review count and privacy warning, save JSON using Android's picker to a local USB drive or other authorized local file destination. On JiggaGrid Drive Team Junction import the file for the matching event. Repeat after later confirmed/corrected reports. A new snapshot replaces that event's prior scouting snapshot, including withdrawing a returned report until re-confirmed. No live Bluetooth between the applications. Notes are included; omit personal details. This file is not a backup or a match schedule.

![Results and snapshot export](../media/v2027.1.0/15-results-and-export.webp)

## 6. Connectivity, display and recovery

Settings is visually separate from the match screen. Tap **Close** to return; routine valid settings edits save automatically and connection changes require confirmation. Connections shows the X/5 count and actual last sync: green = all expected current, blue = actively syncing, orange = waiting/reconnecting, red = error. Tap the Junction count to open Connections; use explicit Stop only when intended. The clock label CJ indicates Junction time, CJ hold last-known time, Local device time.

Start a **Connection test / log** in Settings → Connections for a practice session; stop it before CSV export. It logs received heartbeat/traffic, connection and sync duration/counters, not RSSI or report contents. Configured foreground Junctions auto-resume; deliberate Stop stays paused. If a working link suddenly fails, restart both tablets first, check Android Bluetooth and approval, return to the app, and verify the listener/current role. Full recovery precedes delta sync. No internet is required.

New dimming settings: enabled, 60 seconds, 80% brightness drop. First touch wakes without triggering a control. Existing stored settings are retained.

![Settings landscape](../media/v2027.1.0/settings-wide.webp)

## 7. Backups and destructive actions

- **Files & backup → Export backup** and verify your file before deliberate removal/reset. App backup includes the saved journal; pending local drafts and local settings/keys are not a complete migratable image. Sync all Scouts and finish drafts before transferring installations.
- **Connections → Approved tablets** revokes link access only. Use **Current event Scout assignments → Release station…** separately before assigning a replacement; historical reports remain.
- **Event & forms → Match lineup → Clear matches only** requires CLEAR and refuses if saved observations exist. **Reset matches and observations…** requires RESET, affects only the selected event, and fences old offline reports. Before either action sync Scouts and back up.
- **Connections → Connection recovery → Reset Bluetooth roles…** requires typing RESET, stops local connections/clears app mode, peer, approvals and status. Saved records, forms, drafts, app identity, TBA key, display settings and Android bonds remain. No other tablet is reset. Configure the new role and explicitly approve again. A different Junction cannot silently take ownership of an existing event.
- **Advanced → Reset application…** requires RESET, deletes this package's local app data and closes it. Does not erase Android Bluetooth bonds, another tablet, the separate Lab app, or shared exports. Reopen/setup again. Never reset to troubleshoot unless the coach understands exactly what is being erased.

[Physical acceptance checklist](../TESTING.md) · [Student quick start](SCOUT.md) · [Visual workflow](../SCREENSHOTS.md).
