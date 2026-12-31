# JiggaScout 2027.1.0 — visual workflow

[Back to README](../README.md) · [Download 2027.1.0](https://github.com/Team6344/JiggaScout/releases/tag/v2027.1.0) · [Scout guide](SCOUT.md) · [Coach guide](MENTOR-JUNCTION.md)

These are actual browser captures of the **exact production-signed 2027.1.0 APK bundled WebView assets**. The setup and Settings images exercise mocked native status and acknowledgments; the six-device observation scenarios use isolated browser contexts and real merge/receipt logic with simulated Bluetooth. Match observation values, aliases, Android details and connection status are test data, not claims about actual robot performance. The documented REBUILT example uses the historical published lineup. Android permission/system picker and physical radio behavior require physical testing.

## 1. Setup wizard: configure one Junction

Name the tablet and choose the role. The Junction chooses the event, team, form and schedule. Connection approval is deliberate, then the unique station and current configuration are pushed to Scouts.

![Tablet identity](media/v2027.1.0/01-tablet-identity.webp)

![Event configuration](media/v2027.1.0/02-event-configuration.webp)

## 2. Scouts connect and receive assignments

The Scout selects the paired Junction and waits for the coach to approve and assign. No independent event/team/station entry. Ready means confirmed configuration, not merely paired.

![Scout connect portrait](media/v2027.1.0/03-scout-connect.webp)

![Scout ready portrait](media/v2027.1.0/04-scout-ready.webp)

![Junction: five Scouts ready](media/v2027.1.0/05-junction-ready.webp)

## 3. Observe a match

The Junction activates a scheduled match. Each Scout watches exactly one robot. Every required field must be recorded; a blank field turns red after Submit. Record zero or No only if observed; Not observed is separately tracked.

![Junction match ready](media/v2027.1.0/06-junction-match-ready.webp)

![Scout portrait assignment](media/v2027.1.0/07-scout-match-ready.webp)

![Required fields red](media/v2027.1.0/08-required-fields-missing.webp)

![AUTO observation](media/v2027.1.0/09-auto-recorded.webp)

![Shift-specific fuel estimates](media/v2027.1.0/10-shift-estimates.webp)

![All fields recorded](media/v2027.1.0/11-all-fields-complete.webp)

## 4. Submit, confirm, correct

The outer match border is independent of the header's Sync status. Orange match border = work or receipt pending. Green Scout = exact report confirmed. Green Junction = all six report receipts; blue Junction = its own Red 1 report confirmed while waiting. The coach can return a selected report with a reason. Scout corrects retained values and resubmits.

![Submitted and pending](media/v2027.1.0/12-submission-pending.webp)

![Six confirmed reports](media/v2027.1.0/13-junction-six-confirmed.webp)

![Scout confirmed](media/v2027.1.0/14-scout-confirmed.webp)

![Review and return](media/v2027.1.0/16-review-return.webp)

![Scout returned report](media/v2027.1.0/17-returned-report.webp)

![Next scheduled match](media/v2027.1.0/18-next-match.webp)

## 5. Junction results and file transfer

Stats use only exact confirmed reports and separate form versions. Optional public data is clearly identified by service and timestamp. Export the confirmed snapshot to Grid over a manually chosen JSON file; no inter-Junction Bluetooth. The snapshot replaces the earlier event snapshot.

![Results and export](media/v2027.1.0/15-results-and-export.webp)

## 6. Settings and recovery

The shared blue-gray Settings panel is differentiated from match cards. The title and Close button stay visible. Routine valid changes save on commit. Connection and approval changes require confirmation; local reset requires an explicit typed token.

![Settings landscape](media/v2027.1.0/settings-wide.webp)

![Settings portrait](media/v2027.1.0/settings-portrait.webp)

![Approval change confirmation](media/v2027.1.0/approval-confirm.webp)

![Connection test/log](media/v2027.1.0/connection-log.webp)

![Typed non-destructive Bluetooth role recovery](media/v2027.1.0/role-reset-guard.webp)

![Typed full local application reset](media/v2027.1.0/full-reset-guard.webp)

See [mentor guide](MENTOR-JUNCTION.md) for the different reset effects, [testing checklist](TESTING.md) for physical validation, and [release notes](RELEASE-2027.1.0.md).
