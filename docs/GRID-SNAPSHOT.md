# JiggaScout → JiggaGrid snapshot version 1

One-way, manual offline file fallback; not a Scout backup, peer
snapshot or schedule. An explicit export on the owning Scout Junction
produces a full replacement set for one event (also valid when zero reports).
Only the current exact Junction-confirmed report for each match/station is
included. A returned/withdrawn/uncorrected report is absent until a fresh
receipt. Previous match receipts retain their original form and lineup.

JSON: top-level format `org.team6344.jigga.scouting`, version 1, eventCode
(uppercase Scout event code), exportedAt canonical ISO UTC, reports array.
Each report: id `matchKey:station`, matchKey (Scout label), teamNumber
(1..99999), station (R1–R3 or B1–B3), form object with id `game-form`,
name, revision (original formVersion), fields (id, label, type, phase,
and options for choice fields), answers object with exactly those field IDs,
and notes. Field types: count (integer 0..9999), boolean, choice, text.
Null is not observed; zero and false remain observed values. Never mix form
revisions. Report order is deterministic. Max 3000 reports, 40 fields/report,
8 MiB UTF-8 JSON. Oversize export fails without changing records.

Excluded: scout aliases, device identifiers, peer/receipt/record IDs,
per-report savedAt and rejection reason, other events, raw data and history
metadata. Notes and text answers are included intentionally; avoid personal
details in these. This is observation data, not official FRC scores.

Scout remains source of truth; Grid only reads confirmed snapshots. Repeat
export following any corrections. A manual file must be selected by the
operator. Live Bluetooth transfer between Junctions was retired during Lab Beta 12; exchange the JSON file using the Android document picker and a USB drive.
The Android document picker may momentarily background Scout. Return to the
app and verify the Junction listener before resuming the scouting session.
