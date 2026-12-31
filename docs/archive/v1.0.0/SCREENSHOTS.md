# JiggaScout 1.0.0 — visual workflow

[Back to README](../../../README.md) · [Download stable APK](https://github.com/Team6344/JiggaScout/releases/tag/v1.0.0) · [Scout quick guide](SCOUT.md) · [Mentor/Junction guide](MENTOR-JUNCTION.md)

These are actual captures of the **1.0.0 production release** web-view assets, not mockups or captures of the 1.1 Lab build. Six isolated browser contexts exercise the real app and its real merge/receipt bridge with simulated Bluetooth transport, at 1280×800 tablet resolution. All event names, scout aliases, robot numbers and observations in these images are synthetic. No results represent a real team or match. The native Android Sync Settings, permission dialogs and brightness controls aren't part of the captured web view.

One Junction is both the lead and Red 1 observer. Five Scout Tablets each observe one of Red 2, Red 3, Blue 1, Blue 2, Blue 3. On physical devices, pair using Android and configure roles in Sync Settings before following this walkthrough.

## 1. Set up event and station

### Junction: device and schedule

In **Event & forms**, assign Red 1 to the Junction, enter a unique practice event and a training alias. Import a schedule once on Junction; verify the form before activating the first match.

[![Junction device assignment and schedule importer](../../media/v1.0.0/01-junction-event-and-schedule.webp)](../../media/v1.0.0/01-junction-event-and-schedule.webp)

### Junction: default REBUILT game form

New Junction events automatically install the 18-field **2026 REBUILT · Student training (by shift)** form. The form editor supports templates, independent labels, phases, types, guidance and batch buttons. Save edits before activating matches.

[![Game form editor showing template and guidance](../../media/v1.0.0/02-configure-game-form.webp)](../../media/v1.0.0/02-configure-game-form.webp)

### Scout: device assignment

On a Scout Tablet, use the same event code and a unique non-Junction station. Scout Tablets do not edit the schedule or game form.

[![Scout device assignment, Red 2](../../media/v1.0.0/03-scout-device-assignment.webp)](../../media/v1.0.0/03-scout-device-assignment.webp)

### Junction: ready for the first match

Open **Scout match → Activate match**. The Junction's dashboard shows all six stations, team numbers, aliases and receipt states. Confirm each device's station before students begin.

[![Junction with six assigned stations awaiting reports](../../media/v1.0.0/04-junction-ready.webp)](../../media/v1.0.0/04-junction-ready.webp)

## 2. Observe the assigned robot

### Scout: match and robot assignment

The active lineup follows the Junction. Verify the event, match, alliance position and team number on the Scout tablet before recording.

[![Scout Red 2, new observation](../../media/v1.0.0/05-scout-match-ready.webp)](../../media/v1.0.0/05-scout-match-ready.webp)

### Scout: required-field feedback

Do not guess. Pressing **Submit observation** with missing required fields shows red cards and a validation summary. Record explicit zero/No when observed, or **Not observed** when unsure. A missing value is not zero.

[![Required fields highlighted red](../../media/v1.0.0/06-required-fields-missing.webp)](../../media/v1.0.0/06-required-fields-missing.webp)

### Scout: AUTO and independent shift estimates

Green cards mean individual fields have been recorded; the outer border represents match/report state, not official game score. Use the ±1, ±5 and ±10 controls to estimate fuel. Observe only the assigned robot.

[![Recorded AUTO fields, including zero and No](../../media/v1.0.0/07-auto-recorded.webp)](../../media/v1.0.0/07-auto-recorded.webp)

[![Separate TELEOP shift counts and Not observed](../../media/v1.0.0/08-teleop-shift-counters.webp)](../../media/v1.0.0/08-teleop-shift-counters.webp)

### Scout: endgame

The endgame fuel estimate is a separate counter; record the observed tower result and climb attempt, then general observations. Optional notes may describe capabilities or faults.

[![Endgame and general observations](../../media/v1.0.0/09-endgame-observations.webp)](../../media/v1.0.0/09-endgame-observations.webp)

## 3. Submit and confirm

### Scout: local report submitted

An orange border indicates pending work or a pending receipt. A report remains on the tablet even if the Bluetooth connection temporarily drops. Do not duplicate it.

[![Submitted locally, waiting on the Junction](../../media/v1.0.0/10-scout-submitted-pending.webp)](../../media/v1.0.0/10-scout-submitted-pending.webp)

### Junction: blue while awaiting other stations

Blue means the Junction's own report is confirmed but some other reports are missing. Wait for the remaining stations or review an explicit override.

[![Junction own report confirmed and other stations outstanding](../../media/v1.0.0/11-junction-waiting-blue.webp)](../../media/v1.0.0/11-junction-waiting-blue.webp)

### Scout: green upon exact receipt

Green means the Junction confirmed this Scout's exact submitted revision. The entire match need not be complete for an individual Scout to be green.

[![Scout confirmed, green border](../../media/v1.0.0/12-scout-confirmed-green.webp)](../../media/v1.0.0/12-scout-confirmed-green.webp)

### Junction: six confirmed

Junction green means all six reports have been confirmed. Only Junction can normally advance the full match. Do not manufacture a report for a missing station.

[![Six of six stations received, green Junction border](../../media/v1.0.0/13-junction-six-confirmed.webp)](../../media/v1.0.0/13-junction-six-confirmed.webp)

## 4. Review, return and resubmit

### Junction: review a report

Select **Review** on a submitted Scout report. Read the actual field values and add a clear reason before returning it. The returned report no longer counts toward match completion or confirmed statistics until freshly submitted and received.

[![Junction review of synthetic report](../../media/v1.0.0/14-junction-review.webp)](../../media/v1.0.0/14-junction-review.webp)

### Scout: correct the existing report

A returned report shows the reason and keeps the existing answers. Correct the disputed field, resubmit and wait for the new exact receipt. Other Scouts' confirmed reports are unaffected.

[![Scout returned report with correction reason and previous answers](../../media/v1.0.0/15-scout-returned.webp)](../../media/v1.0.0/15-scout-returned.webp)

## 5. Results, history and next match

### Junction results

Compare a metric across teams, then choose a team to see its phase-specific breakdown, observation count, missing observations and report history. Only confirmed records enter statistics; zero and No count, Not observed does not.

[![Junction results with confirmed coverage and team comparison](../../media/v1.0.0/16-junction-results.webp)](../../media/v1.0.0/16-junction-results.webp)

[![Selected team breakdown by phase](../../media/v1.0.0/17-team-breakdown.webp)](../../media/v1.0.0/17-team-breakdown.webp)

### Advance and follow

The Junction can now advance. The Scouts follow the new active assignment and receive a clean form; previous reports remain available. The Junction can export CSV and JSON backups from Android's **More** menu.

[![Next match with fresh observations](../../media/v1.0.0/18-next-match.webp)](../../media/v1.0.0/18-next-match.webp)

## Validation boundaries

- Stable source: [v1.0.0 tag](https://github.com/Team6344/JiggaScout/tree/v1.0.0), corresponding source ZIP SHA-256 `c6bf86c0cc69f843b87d0ad09e0e2ad139cbdb0051db9ee9d1e8687fd497ce17`.
- Screenshots are compressed losslessly for documentation, not altered UI; running the browser walkthrough also exercised rejection/resubmission, delta reconstruction, all six stations, and five viewport sizes.
- Four hours of two-tablet physical use without disconnecting were reported by the mentor; full six-tablet physical validation, Android permissions and real range/throughput still require testing.
- Rehearse with fictional data before deploying, keep paper fallback, and check event radio rules. Data shown is non-official replay practice; only FIRST event officials determine official scores.
