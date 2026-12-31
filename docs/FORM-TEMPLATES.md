# Modular scouting forms

JiggaScout renders fields from a small, season-independent schema. The game form may be customized entirely offline on the Junction, then shared with the five Scout Tablets. Do not change the form while scouts have unsaved observations.

## Practice templates

Open **Event & forms**. Choose a template and tap **Load template to edit**.
This only edits the local draft; review fields and tap **Save game form** to publish it to the current event dataset. Use Generic FRC practice for an unannounced game.

- Generic: counters, yes/no, defense and reliability.
- 2025 REEFSCAPE: separate autonomous and teleop coral levels, algae processor/net, reef clearing, barge result and general reliability/defense.
- 2026 REBUILT student training (new-event default): estimated active-hub fuel separately in AUTO, transition, Shifts 1–4 and endgame, seven batch counters, autonomous movement and observed level 1, scoring runs, feeding, crossing, pickup source, final tower level, defense, reliability and estimate confidence. The previous simplified combined-TELEOP form and legacy shift-by-shift REBUILT form remain available unchanged. Use Not observed if you cannot estimate.
- Future seasons: rename/add/remove/edit fields and choose their phase/type, or import a reusable JSON form. No code changes are needed for ordinary metrics. Specialized timers, drawing or game-specific scoring formulas could be added later as new reusable field components.

These are independently authored practice metrics, not official scoring or endorsement. References: [FIRST 2025 REEFSCAPE overview](https://www.firstinspires.org/hubfs/web/volunteer/frc/2025-reefscape-overview.pdf), [FIRST 2026 REBUILT overview](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-game-overview.pdf), and [2026 scoring reference](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-cheat-sheet.pdf). Verify the current game manual before competition.

## Reuse a form

In Settings → Files & backup, **Export game form** saves the current *saved* form only, without names, notes, match records or device identity. In Event & forms, **Import form JSON** loads a validated form into the editable draft; Save game form is still explicit. A form can be distributed as a file and reused at a different event.

Download portable practice forms: [2025 REEFSCAPE](examples/JiggaScout-REEFSCAPE-2025-Practice-form.json), [2026 REBUILT student training](examples/JiggaScout-REBUILT-2026-Student-Training-form.json), [2026 REBUILT combined practice](examples/JiggaScout-REBUILT-2026-Combined-Practice-form.json), [2026 REBUILT legacy shift-by-shift](examples/JiggaScout-REBUILT-2026-Practice-form.json). Optional guidance and quick batch steps can be edited on the Junction. New events receive the REBUILT default once; existing event data and schemas are never rewritten.

Example:

    {"format":"jiggascout-form-v1","form":{"name":"Practice game","fields":[
      {"id":"auto-action","phase":"Auto","label":"Successful actions","type":"count"},
      {"id":"endgame","phase":"Endgame","label":"Completed objective","type":"boolean"},
      {"id":"role","phase":"General","label":"Robot role","type":"choice","options":["Scoring","Defense","Mixed"]},
      {"id":"note","phase":"General","label":"Other observation","type":"text"}
    ]}}

Unique stable field IDs, four phases, at most 40 fields, 2–15 distinct options per choice. A blank answer is incomplete, explicit Not observed is recorded as unknown, and zero and No are actual observations. Optional hint strings up to 240 characters and one/two unique 2–100 quickSteps on a count field are supported. Imported forms are validated before loading. Each saved observation preserves its own full form/version and labels, even after the current game form changes. Averages are grouped by version so unlike measures are not combined.

## Schedule import

Select **Import schedule CSV/JSON** in Event & forms after saving assignment.
Use one Junction as the schedule source. Compact example:

    match,red1,red2,red3,blue1,blue2,blue3
    Q1,6344,254,1678,118,2056,1323
    Q2,111,222,333,444,555,666

JSON can contain a matches array with label and ordered stations.red/blue arrays, or TBA's downloaded match array (alliances.red/blue.team_keys). The app does not request TBA directly. Each team appears only once per lineup. Repeat identical import is safe; a conflicting existing lineup must be edited manually. More than 250 lineup rows/event and invalid/duplicate rows are rejected before any save.

Training fixture: [Belleville historical lineups](examples/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv), verified against [Team 6344's official 2026 event page](https://frc-events.firstinspires.org/2026/team/6344), with only Q1/Q8/Q16 station numbers. No results or student data.
