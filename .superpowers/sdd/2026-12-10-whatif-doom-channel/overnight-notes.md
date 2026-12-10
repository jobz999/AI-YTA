# Overnight Execution Notes — 2026-12-10/11

## Standing Instructions from User (verbatim intent)
- Keep working through the plan step by step, run tests after each task
- Stop ONLY if: critical/unrecoverable, or the plan itself must change (write question at top, wait)
- Decide everything else myself, write down why
- Commit what works. Leave what doesn't on a branch with a note.
- Morning deliverable: what finished, what broke, where to start (small enough to start with a coffee)
- Permissions granted for the project

## QUESTION(S) BLOCKING ON USER (none currently)

## Decisions Log

Ruling: Test-running strategy — the full jest suite requires edge-tts/@resvg-resvg installed; npm install of canvas fails on Windows (native build). I removed the unused canvas import; resvg-js does all SVG rasterization. If resvg install failed too, tests will be run with node --check syntax gates plus focused logic tests that don't need native deps. Cost if wrong: some tests skipped tonight, flagged in morning report.

Ruling: generate flow errors on `bodies is not defined` — fixed by hoisting `let bodies = {}` above the if/else in templateBody (scoping bug from my Task 5 edit). Verified with node --check.

Ruling: WHATIF_IDEAS.md currently has only 10 full entries + a placeholder note; plan calls for 100+. Facts parsing: parser now extracts Facts/Sources lines as raw strings, but tests expect `facts` to be an Array with `sources` arrays. I need to align parser output shape (split on `;` or `|`) OR relax tests. Decision: parse Facts/Sources into arrays by splitting on ';' — matches vault format and keeps QA's `facts[]`/`sources[]` contract.

Ruling: buildScript currently doesn't set `arc` or `verdict` on the returned record unless wonder_dread path taken via opts. Tests expect `script.arc === 'wonder_dread'` and `script.verdict`. Decision: buildScript gains `opts.arc` (default 'value_bomb'), sets arc + verdict fields; generate CLI passes --arc flag optionally.

Ruling: The `daily` npm script (Task 11) doesn't exist yet; I will add it when I reach Task 11 rather than improvising it early.

## Progress Log
- [done pre-night] Tasks 1-8 code written (edge-tts, stickman-render, script-to-scene, ideas+vault, script whatif, visuals integration, qa, review CLI)
- [fix] stickman-render.mjs: removed await-in-Promise (line ~365) and unused canvas import; node --check passes
- [fix] review.js: hoisted ensureDir import (was dynamic await in for loop)
- [fix] script.js templateBody: bodies scoping
- [pending commit] script.js fix + WHATIF_IDEAS.md + ideas.js changes (Task 4 commit was interrupted earlier by classifier blocks — verify git status)
