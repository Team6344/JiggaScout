# JiggaScout 2027.1.0 — release notes

Calendar version 2027.1.0 promotes the mentor-tested 1.1.0 Lab Beta 14 workflow into production and adds a visually distinct Settings panel (issue #6). No new TBA key-file import or duplicate-event-prompt change (issue #7 remains a future Lab item).

## Highlights

- Three-step guided tablet setup with Junction-owned event/team, form, schedule and station assignments; explicit approval and durable readiness. Scout devices receive configuration instead of entering it independently. Setup can resume; unsent work and history are retained on changes.
- Compact unified header, current per-tablet and Junction X/5 Sync status, clock source, auto-start/resume Junction, auto-sync default on new Scout connections, explicit persistent stop; bounded reconnect and listener recovery.
- Connection test and CSV, clear/consistent Settings groups, routine acknowledged autosave, configurable idle dimming, red typed reset guards (Bluetooth roles only versus app-wide data).
- Event reset fences and current station release/reassign, report return/correction and exact Junction receipts, chronological results, local backups, game forms and CSV export.
- Optional public data on owning Junction: TBA schedule preview/import, ranking, alliance results and OPR, Statbotics and independent FRC Analytics. Explicit requests only; keys stay local except the TBA read header.
- **Manual offline confirmed JSON export to JiggaGrid.** No live Bluetooth between Junctions, Wi-Fi/QR transfer or automatic online dependency.
- Real 2026 REBUILT practice examples; the 2027 model/form is not included.

## Update precautions

Android 9+; production package `org.team6344.jiggascout`; versionCode 20270100. The signing certificate matches the published 1.0.0 APK exactly: SHA-256 `1924f2adfd282fdc92f53130cd25e80e01eec8637c961affad0c5be4652729a4`. Use an in-place update from compatible stable. Back up first, keep Lab separate, update every production tablet together. Older releases cannot interpret the new configuration record. Do not uninstall a legacy incompatible certificate installation without verified backup.

## Evidence and limitations

65 model tests and 341 native policy assertions passed; full Android compilation and APK signature/identity/alignment verification. The final signed APK's bundled assets were compared byte-for-byte and browser scenarios tested with mock native transport. These are not physical Bluetooth, Android picker, USB, Internet-service reachability or actual touchscreen tests. Earlier mentor-reported JS three-tablet endurance passed over 12 hours; full six-device physical acceptance remains outstanding before competition. Confirm the current event rules and FTA guidance, use a practice event first.
