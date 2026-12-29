# JiggaScout 1.0 · Mentor / Junction quick guide
**Team 6344 | 2026 REBUILT replay training | Student replay training**

## Physical gate before students
- Install the same signed **JiggaScout 1.0** production-package APK on participating tablets. Verify a physical smoke test for the intended training setup first. Keep Lab installed separately; Lab and production cannot sync and have separate data. Do not uninstall Lab. If an old 0.0.1 Beta 2 production-package installation conflicts with the new certificate, export useful records before any deliberate removal.
- Use fictional practice records and initials/training aliases, not student personal details. Keep paper or local backup if Bluetooth is unreliable. Test 1 Junction + 1 Scout minimum for controlled training, and all six when available; competition use requires full physical rehearsal, live reliability evidence and event radio-rule clearance.
- Restart both tablets first if a previously working connection suddenly fails. Keep JiggaScout foreground; if toggling Bluetooth leaves the app, return and tap Start Junction again.

## Configure once
1. In Android Bluetooth settings pair the lead tablet with the five scouting tablets. Open **JiggaScout**.
2. Junction: **Sync Settings → Set up Central Junction Tablet**, approve only the participating paired Scouts, then **Start Junction**. Each Scout: **Sync Settings → Set up Scout Tablet**, select the Junction, Save, enable auto-sync for the training session.
3. All tablets: **Event & forms** → same code, e.g. `2026 REBUILT PRACTICE` → initials/alias → assigned station. Junction owns Red 1; five Scouts choose Red 2, Red 3, Blue 1, Blue 2, Blue 3 once. No duplicates.
4. On Junction, verify the auto-created **2026 REBUILT · Student training (by shift)** form with seven fuel counters (AUTO, transition, Shifts 1–4, endgame). Leave it for the drill. A simplified combined-TELEOP template remains selectable for separate practice events, but this shift-specific default is preferred for Monday. To customize later, choose/Edit a game template then **Save game form** before scouting; form revisions preserve prior reports.
5. Put the supplied `JiggaScout-REBUILT-Belleville-Practice-Lineups.csv` on the Junction, then **Event & forms → Import schedule CSV/JSON**. Verify Q1, Q8, Q16. **Scout match → Activate match**. All devices follow the active assignment automatically.
6. Optionally More → Idle screen dimming, choose delay and reduction; first tap wakes without activating a control.

## Three replay drills
Use real published station lineups, without preloading any robot-level results. Ask each student to watch one robot independently:
- [Q1](https://frc-events.firstinspires.org/2026/MIBEL/qualifications/1): Red 9735, 7220, 4395; Blue 6618, 5067, 6344.
- [Q8](https://frc-events.firstinspires.org/2026/MIBEL/qualifications/8): Red 6344, 4391, 6120; Blue 4395, 11505, 3098.
- [Q16](https://frc-events.firstinspires.org/2026/MIBEL/qualifications/16): Red 6344, 5708, 7247; Blue 6120, 5053, 7220.

Official pages are replay/reference starting points (video playback availability may vary). Observe blind first; afterwards use official alliance totals as a sanity check only. The official system scores active-hub fuel via sensors, includes boundary grace, and awards tower points using referee criteria; student observations are estimates, not per-robot official scores.

## Run the station dashboard
- The lead also scouts Red 1. Orange = work or receipt pending; Junction blue = its own report confirmed but others outstanding; green only when all six exact reports are confirmed.
- Ask Scouts to submit, inspect **Review** and correct one intentionally returned training report with a written reason. Verify the Scout retains answers and the match waits until fresh receipt.
- Normally advance only with 6/6. If fewer tablets are available, **Advance anyway** warns which slots are missing; never invent reports for missing tablets.
- For link problems, tap the Bluetooth status row for listener status, last failure, and TX/RX counts. Stable 1.0.0 recovery retries the listener while enabled and foreground; if stopped intentionally or the app left foreground, restart Junction manually. Use fictional records to test disconnect/rejoin.
- Export via **More → Export CSV** and **Export backup**. Open Junction results, compare confirmed robot observations by metric and form version, review returned reports and distinguish unobserved/zero. Do not distribute individual student details. Keep export private.

References: [Team 6344 official 2026 event page](https://frc-events.firstinspires.org/2026/team/6344); [2026 final TU22 game manual, §6.4–6.5](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf); [official REBUILT game overview](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-game-overview.pdf?hsLang=en).
