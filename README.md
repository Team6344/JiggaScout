<div align="center">

<img src="docs/media/yale-jiggawattz.png" width="320" alt="Yale Jiggawattz • FRC Team 6344">

# ⚡ JiggaScout 2027.1.0

**One robot. One observer. One confirmed report.**

Offline-first FRC match scouting, built by **Yale Jiggawattz · Team 6344**.

[Download JiggaScout](https://github.com/Team6344/JiggaScout/releases/tag/v2027.1.0) · [Visual workflow](docs/SCREENSHOTS.md) · [Scout guide](docs/SCOUT.md) · [Junction guide](docs/MENTOR-JUNCTION.md) · [Report an issue](https://github.com/Team6344/JiggaScout/issues)

</div>

## First, credit where it's due

Thank you to **[Nathan Rodriguez-Alvarado](https://github.com/NateRodAlv)** and contributors for **[PitBeacon](https://github.com/NateRodAlv/PitBeacon)**, the original open-source Android foundation. JiggaScout builds on that work via [JiggaGrid](https://github.com/Team6344/Jiggawattz-Pit-Command). Maintained by Team 6344, GPL-3.0-only.

## AI-assisted development disclaimer

JiggaSuite is directed by Yale Jiggawattz (FRC Team 6344). AI-assisted tools, including ChatGPT, have been used to help develop, review, test and document portions of the software. Team 6344 sets the requirements and approves releases. AI-assisted output and automated tests do not guarantee correctness; teams should independently review and test the software before use and follow current FIRST rules and school/team requirements. This disclosure concerns development, not runtime AI use. Refer to each project's documentation for its actual data handling and network behavior.

## Start here

This calendar-version release includes the mentor-tested 1.1.0 Lab Beta 14 workflow and a visually distinct Settings panel. The included game examples teach **2026 REBUILT**; a 2027 game form is not included. A full six-tablet physical rehearsal and current event radio-rule confirmation are still necessary before competition.

| Central Junction | Scout tablet |
| :---: | :---: |
| [![Junction setup readiness](docs/media/v2027.1.0/05-junction-ready.webp)](docs/SCREENSHOTS.md) | [![Scout assigned match](docs/media/v2027.1.0/07-scout-match-ready.webp)](docs/SCREENSHOTS.md) |

Actual bundled UI, with simulated Bluetooth and test observations; not live match results.

1. Install the same signed production 2027.1.0 APK on all participating Android 9+ tablets. Keep Lab separately installed.
2. Pair the Junction and Scout tablets in Android. Open JiggaScout. The **Setup wizard** guides tablet role/name, event and form, then connection readiness. The Junction is Red 1; pair and explicitly approve up to five Scouts.
3. On Junction select event/team, game template or imported form, and import the match schedule (CSV/JSON or optional TBA). After the approved exchange the coach assigns each Scout a unique station.
4. Scouts receive event, form, schedule and assigned station automatically. Do not manually recreate them. The wizard's Ready state requires durable confirmation; Junction completes when all five Scouts are ready. Finish later is available during training.
5. Activate a match on Junction. Verify the displayed team number on every tablet. Use **Scout match** and record every required field, then submit. Junction can review/return and advance.
6. Back up and review team/metric results in **Junction results**. Export confirmed JSON to JiggaGrid over USB or Android's document picker when needed.

### Two different status systems

| Where | Meaning |
| --- | --- |
| Sync button · green | Current connected tablet(s) confirmed a durable sync; Junction green means all five expected Scouts connected and current. |
| Sync button · blue / orange / red | Syncing / waiting or reconnecting / sync error or unavailable Bluetooth. Tap Junction count to open Connections. |
| Match border · neutral / orange | Not started / observing or exact report receipt pending. |
| Match border · blue (Junction) | Junction's own report confirmed; other stations outstanding. |
| Match border · green | Scout's exact report confirmed, or all six exact reports confirmed at Junction. |
| Form cards · green / red | Individual field recorded / required field missing after Submit attempt. |

**Zero**, **No** and **Not observed** are distinct. No report is invented for an absent Scout.

## What's included

- Managed Junction-authoritative setup wizard, unique station assignments and approved bonded tablets; reconnect and resume without entering event details on each Scout.
- Bluetooth Classic persistent, delta-first sync and full recovery, 2/4/8/15-second retry intervals (attempt duration additional), connection test/log and CSV, auto-start/resume Junction and auto-sync by default for new Scouts. Explicit Stop and existing opt-outs persist.
- Compact common JiggaSuite header and navy-blue-gray Settings panel; routine valid edits save on commit, confirmations for connection/approval changes, typed guards for resets. Dimming defaults enabled, 60 seconds, 80% reduction, screen awake; prior settings retained.
- 18-field 2026 REBUILT training form, including seven separate fuel estimates (Auto, transition, Shifts 1–4, endgame) with batch controls. Modular forms and original pinned revisions preserve previous observations.
- Match schedule import and chronological results, exact receipts, return/correct/resubmit, match advancement, form-version-specific metrics, CSV/JSON backup and role-specific export.
- Optional TBA schedule preview/import, ranking/record/results/OPR, Statbotics mirror EPA, and FRC Analytics independent EPA with source/time/missing-data context. **No internet dependency for offline scouting.** Only deliberate Junction requests use fixed native HTTPS endpoints; key remains local and is sent to TBA only.
- Manual one-way confirmed scouting snapshot to JiggaGrid via JSON file. No inter-Junction live Bluetooth transport, Wi-Fi hotspot, QR transfer or retired A/B mode.
- Guarded clear/reset for event records and explicit station release/reassign; typed local Bluetooth role reset preserves records/drafts/forms and Android pairing; separate full app reset deletes only that local package's data.

## Learn and train

- [Printable student/coach quick guides (PDF)](https://github.com/Team6344/JiggaScout/releases/download/v2027.1.0/JiggaScout-2027.1.0-Quick-Guides.pdf)
- [Student quick-start](docs/SCOUT.md) · [Mentor/Junction setup and operation](docs/MENTOR-JUNCTION.md) · [Visual workflow](docs/SCREENSHOTS.md) · [Physical acceptance checklist](docs/TESTING.md)
- [Belleville Q1/Q8/Q16 practice lineup CSV](docs/examples/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv), published 2026 station order; practice observations are not supplied.
- [2026 REBUILT student-training form JSON](docs/examples/JiggaScout-REBUILT-2026-Student-Training-form.json) · [Form templates](docs/FORM-TEMPLATES.md) · [Grid snapshot format](docs/GRID-SNAPSHOT.md) · [Architecture](docs/ARCHITECTURE.md)
- [Release notes](docs/RELEASE-2027.1.0.md) · [Wiki-ready page sources](docs/wiki/)

The REBUILT practice form is independently authored; see [2026 final TU22 manual, §6.4–6.5](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf). Visual estimates are not official sensor/referee scores. For 2027 use the official released game rules and a reviewed custom form.

## Install or upgrade

Production package `org.team6344.jiggascout`, versionCode 20270100, Android 9/API 28+. The previous 1.0.0 stable certificate is retained (SHA-256 `1924f2adfd282fdc92f53130cd25e80e01eec8637c961affad0c5be4652729a4`). Export a backup and use:

    adb install -r JiggaScout-2027.1.0.apk

Update every production tablet together. Older versions do not understand the authoritative setup configuration journal record. Do not mix old and new versions on a live scouting network. A prior production install signed by the earlier lost key may reject an update; **do not uninstall** until useful data has been exported and verified. Existing 1.0.0 release users have the compatible certificate.

The separately installed Lab uses `org.team6344.jiggascout.lab`, a distinct Bluetooth service and independent storage; neither can sync with the other. No automatic Lab-to-production migration. Archive useful Lab records as backup/CSV files; begin production with a new practice event. A backup is not a transfer of Junction authority and should not be restored to create a new owning Junction. Do not delete Lab until backups and stable verification are complete.

## Build and validate

Exact source in the [release source ZIP](https://github.com/Team6344/JiggaScout/releases/download/v2027.1.0/JiggaScout-2027.1.0-source.zip). Android SDK 36/build-tools 36.0.0, JDK 17+ or ECJ; Node 18+ for tests. No application npm dependencies or mandatory network requests.

    node --test tests/model.test.js tests/event-reset.test.cjs tests/tba.test.cjs tests/statbotics.test.cjs tests/analytics.test.cjs tests/setup-wizard.test.cjs tests/legal.test.cjs
    bash android/test-sync-cadence.sh
    bash android/test-public-data-policy.sh

Set `ANDROID_JAR`, `BUILD_TOOLS`, `SCOUT_KEYSTORE`, `SCOUT_KEYSTORE_PASS` and run `bash android/build.sh`. Signing secrets remain private. The build guard requires explicit prerelease versions for Lab packages and stable versions for production. See the physical checklist; automated tests are not an over-the-air acceptance claim.

[LICENSE](LICENSE) · [NOTICE](NOTICE.md). FIRST trademarks identify historical games; no official endorsement implied.
