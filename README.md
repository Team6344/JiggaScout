# JiggaScout — 0.0.1 Lab Beta 7

Offline-first, adaptable FIRST Robotics Competition scouting by **Yale Jiggawattz, Team 6344**. Based on the native Android work in JiggaGrid and ultimately [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by Nathan Rodriguez-Alvarado and contributors. **Independent of JiggaGrid**: separate data, APK, package, service UUID, and devices. No accounts, venue Wi-Fi, internet, cloud server or Google Play required.

## Beta 7: coordinated six-tablet scouting

- **Lab versus production:** this pre-release installs as **JiggaScout Lab BETA**, package org.team6344.jiggascout.lab, with an obvious LAB badge. A future stable build uses org.team6344.jiggascout and a different Bluetooth service. Earlier Beta 2 installed in the original package and cannot sync with Beta 7. Update all existing Lab tablets together; existing records remain readable, but old observations are not counted as confirmed submissions. All test tablets must use Beta 7; old data stays untouched. No production release has been promoted yet.
- **Persistent Bluetooth:** one Central Junction and up to five approved Scout Tablets. Each maintains an authenticated paired RFCOMM connection while foregrounded; saved changes wake the connection, Junction broadcasts new revisions, seven-second heartbeat and one-minute full reconciliation. Fair serialized Junction merges, retry after 2–60 seconds and manual conflict review; no repeated socket reconnect for normal idle checks.
- **Junction app clock:** timestamps can follow the lead's clock while Android system clocks stay untouched. Stale samples display holdover. Set matching time zones before events.
- **More usable tablet UI:** smaller branded header, compact native Sync / Sync Settings / More toolbar, 48/56/64 touch targets, numeric team entry, match-wide border: neutral before first entry/manual start, orange until own report is durably confirmed at the Junction; each scout turns green independently, Junction turns blue while waiting for remaining reports and green after all six. Unrelated remote saves do not remount the active scouting page.
- **Modular form engine:** fields are editable data: count, yes/no, choice and text across Auto, Teleop, Endgame and General. Load generic, 2025 REEFSCAPE or 2026 REBUILT practice templates, customize the schema, save for this event, and distribute it over sync. Export/import a standalone game form JSON for future seasons. Observations carry their original form/version and answers; changing the event form never rewrites old observations. No invented 2027 scoring.
- **Offline schedule import:** read CSV/JSON and already downloaded TBA-style match JSON with both ordered station arrays. One import on Junction; matching existing lineups stay unchanged, duplicate/conflicting labels and more than 250 lineups are rejected atomically. The Junction activates the first schedule match and normally advances after all six reports are confirmed; a deliberate override lists missing stations; scouts automatically receive the next team number by station.
- **Compact records:** reusable form schemas are stored/transmitted once with answer lists, preserving original history and complete backup/CSV. Tested with 1,500 observations (250 six-robot matches) using a forty-field form. Wire budget 1.5 MB per full snapshot; excessively large datasets stay local and can be exported. This is not a claim of physical throughput.

## Workflow

1. On the lead's tablet, pair/approve up to five other tablets, configure and start Central Junction. Others choose Scout Tablet, remember Junction and enable Auto only if event rules permit.
2. Each device chooses the same event; Junction is Red 1, scout tablets choose Red 2, Red 3, Blue 1, Blue 2 or Blue 3 once. Duplicate claims are displayed and block completion. Scout name or initials are entered locally. Choose a comfortable touch preset.
3. Lead loads/edits one form, saves it and imports/enters lineups; let all tablets receive the same form and match assignment before scouting. Avoid editing game forms during a match.
4. Junction activates a scheduled match. The first field entry on any tablet or the lead’s Start match button turns the border orange. Drafts are saved locally by event/match/station. Record every form field (explicit Not observed is different from blank, zero or No); submit. Only the Junction issues a receipt for the correct submitted report revisions. Its dashboard shows tablet, scout, team, connection and receipt status. Each scout turns green when its exact report is confirmed; the Junction turns blue after its own report and green at 6/6. The lead can then advance. If needed, Advance anyway warns which stations are missing and preserves original reports and local drafts. Revisit another match to complete missing reports using the same form. Corrections withdraw the prior report until resubmitted. On Junction, Review opens individual submitted reports; Return report to scout requires a reason and invalidates only that exact submitted revision. The scout receives the reason, retains existing answers and must resubmit before confirmation. Rejection does not delete the observation or affect other scouts. CSV identifies returned reports and reasons; the audit record remains in the JSON backup. Completed required cards tint green immediately; a failed Submit highlights missing cards red until corrected. The local draft retains validation feedback, without changing wire data.
5. Junction results shows confirmed/missing/returned coverage, team-by-team comparisons, numeric averages/ranges, yes/no rates, and choice breakdowns grouped by form version. Select a team to see its metrics and individual reports. Null/Not observed is no data; explicit zero and No count, with sample counts beside metrics. Only Junction-confirmed reports enter statistics. Verify actual six-team records before relying on results. More → Export CSV / Export backup for analysis; More → Export game form creates a reusable standalone template.
6. If connection fails, save work, verify both app versions and recent Sync/Check, bring devices nearer and retry; capture diagnostics then restart both apps if needed. Same-record conflicts require explicit review, not silent overwrite.

See [Testing and setup](docs/TESTING.md), [Modular game forms](docs/FORM-TEMPLATES.md), and [Architecture](docs/ARCHITECTURE.md).

**Beta limitations:** six-device merge, data-size and scheduler/wire simulations are tested. **Physical six-tablet radio, range, sustained throughput, stock Fire OS behavior and actual WebView performance remain unverified.** Keep all active apps foregrounded; confirm current FIRST rules before using Bluetooth. Maintain a paper/export fallback. The example historical forms are practice metrics, not official scores.

## Install the Lab APK

Download the signed APK from Releases. Android 9 (API 28) or later. With USB debugging on:

    adb install -r ~/Downloads/JiggaScout-Lab-0.0.1-beta.7.apk

Use the same Lab build on each tablet. It can coexist with Beta 2 and JiggaGrid. No automatic data migration or cross-app sync; export any previous records before changing devices. Backups contain names/initials, notes and scouting observations and are not encrypted.

## Build

SDK platform 36/build-tools 36.0.0, JDK 17 or Eclipse ECJ, zip and Node 18+.
No app npm dependencies. Use a private keystore and never commit credentials.

    node --test tests/model.test.js
    bash android/test-sync-cadence.sh
    export ANDROID_JAR=/path/to/android.jar
    export BUILD_TOOLS=/path/to/build-tools
    export SCOUT_KEYSTORE=/private/path/to/jiggascout.jks
    export SCOUT_KEYSTORE_PASS=your-private-password
    SCOUT_LAB_BUILD=1 bash android/build.sh

The build rejects attempts to package prerelease versions into production. A future non-prerelease source version builds without the Lab flag. Optional Playwright smoke uses six isolated browser contexts with local assets and simulated native transport; no runtime network request is required.

## License

GPL-3.0-only, without warranty. See [LICENSE](LICENSE), [NOTICE.md](NOTICE.md). Team artwork and game names identify the organization and historical seasons; no trademark rights or FIRST endorsement implied. Corresponding unminified source accompanies the release.
