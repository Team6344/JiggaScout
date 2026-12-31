# Troubleshooting and Backups

- Unexpected link failure after working: restart both tablets first; verify Android Bluetooth permission, role, unique station and explicit Junction approval. Return to the app and confirm X/5 Connected. Junction auto-starts when configured; deliberate Stop remains until started.
- The green Sync status confirms current known revision, not simply pairing. A match border confirms that exact observation; Junction green requires all six.
- Use Connections → Connection test/log to capture real session activity/byte counts/timing. Stop before CSV export; never publish keys, student notes or private backups.
- Use Files & backup → Export backup before deliberate removal or any reset. Finish drafts, sync Scouts first. Other apps and Android bonds are separate.
- Open Settings → Connections → Connection recovery → Reset Bluetooth roles only with coach approval; type RESET. Keeps saved scouting history, app identity, drafts/form, local TBA key and Android bonds. Reconfigure and approve again.
- Advanced → Reset application deletes this package's local records/settings/keys, closes the app, and requires fresh setup/permission. Type RESET only after verifying backup. Other apps/tablets and shared files are unaffected.
- Reset a single event only on its owning Junction, after backups; typed confirmation preserves other events and fences stale offline reports.
- TBA/Statbotics/analytics are optional reference. On network or service errors use the last cache if marked stale or manual schedule CSV/JSON. Never bypass TLS.

[Physical acceptance checklist](https://github.com/Team6344/JiggaScout/blob/main/docs/TESTING.md) · [Coach guide](https://github.com/Team6344/JiggaScout/blob/main/docs/MENTOR-JUNCTION.md)
