# Shared settings conventions — JiggaSuite 2027.1.0

The stable Settings panel uses a shared distinct blue-gray palette and persistent Settings title/Close control. Common groups and order for both applications: **Tablet identity & role**, **Connections**, **Display**, **Event & public data**, **Files & backup**, **Advanced**, **About & licenses**. The same compact header shows a single colored Sync/connection-status button, CJ/Local clock source and Settings, and the two-column settings layout stacks into this order at narrower sizes.

| Group | Shared behavior | Purpose-specific controls |
|---|---|---|
| Tablet identity & role | Tablet name (auto-save on committed edit) | JG pit crew role; JS assigned scout station/name |
| Connections | Connection mode, paired tablet, confirmed connection change, automatic sync, refresh, Android Bluetooth settings, approved tablets, sync details, typed role reset | JG Energy Conduits; JS Scout assignments; both include connection test/log and CSV |
| Display | Touch control size, idle dimming switch, delay and reduction (auto-save) | JG card status dots and orientation preferences |
| Event & public data | Exact event, optional TBA read key and public reference | JG team number and schedule; JS forms, match schedule/clear, results; key storage/saving follows each app's existing local architecture |
| Files & backup | Export backup, Import backup | JG battery CSV/schedule import; JS observation CSV/form export/confirmed Scout snapshot |
| Advanced | Explicit, typed Reset application confirmation | JG test mode/date |
| About & licenses | Short version/source/PitBeacon attribution and GPL summary; one expandable offline full-license disclosure | Each app's own repository and original bundled notices |

JG additionally has pit-specific Alerts; both have Offline readiness. Routine Scout settings auto-save after a valid committed edit. Connection mode or peer changes and enabling automatic sync remain explicitly confirmed. Both keep genuine application-specific features, not duplicate or dummy controls. Native confirmation panels use the app theme for shared role/approval actions; Android owns system permission/settings screens.

## Reset operations — not interchangeable

* **Settings → Connections → Connection recovery → Reset Bluetooth roles… → type RESET → Confirm Bluetooth reset**: stops this tablet's connection sessions, clears local Bluetooth mode, selected peer, approved devices and diagnostics. Saved application data, Android pairing, name/identity, local public-data key and display settings remain. No other tablet is reset. Reconfigure and explicitly approve the new role.
* **Settings → Advanced → Reset application… → type RESET → Reset application**: on Android both apps use the system's own-package app-data reset, after stopping connections. The app closes and requires reopening, initial setup and Nearby devices permission again. Local app history, forms/matches, key, identity, preferences, cache and approvals are removed. It does not erase the other app, another tablet, Android Bluetooth bonds or exported shared files. Remove/reapprove stale device identities on other Junctions if necessary. Export a backup first. Browser-only Grid resets its own site data, not Android data. A reset dispatch never sends a reset journal to peers.

New install/reset dimming defaults: enabled, 60 seconds, 80% brightness reduction. Existing stored settings take precedence. The screen remains awake/connected; first touch restores brightness without activating a task.

## Acceptance

Check each shared Settings group, typed reset/cancel, non-destructive role reset/cancel, approval confirmation/cancel, local full-license disclosure, and common touch-target sizes in both orientations. Test Android self-clear only on a disposable practice tablet, verify that re-opening shows a fresh unconfigured app and that the other app and the other Junction still retain their records. Browser/native-scope tests use simulated native state and do not execute a real Android data wipe.

Beta 12: Routine settings save on change/blur with status feedback. Destructive resets require typed confirmation. Live inter-Junction transfer has been retired; export JSON through Files & backup.


Beta 13: configured Junctions automatically start in foreground and resume after Settings/document picker. A deliberate Stop Junction in Connections remains paused until Start Junction. Start/stop does not change pairing or approvals. Scout auto-sync is enabled for new Junction connections by default, while existing explicit settings are preserved. Junction button shows current connected count out of five; green requires every expected peer connected and acknowledged against current known persisted state, not merely Android paired. The clock source is visible (CJ, CJ hold, Local). Connection tests record real received heartbeat activity and completed framed bytes without radio scanning or added traffic. The log can be saved as CSV when stopped and does not contain scouting report contents.
