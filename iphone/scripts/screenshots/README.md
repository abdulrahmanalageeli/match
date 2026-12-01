# Questionnaire screenshot set

Regenerates the full questionnaire screenshot zip from the current build.

1. `npx vite --mode demo --host 127.0.0.1 --port 5190 --strictPort`
2. Node scripts (need Playwright + Chrome; `OUT=<dir>`): `stageC.mjs` (Luna opening, help, all 46 questions, review, confirmation), `stageD.mjs` (suggestion path). `lib.mjs` holds the mocked Luna API.
3. Python scripts (`walkreg.py <chapter>`, `rev.py`, `jp2.py`) capture registration details, criteria, final review and the journey screen.
4. Zip as folders 00-05 and send.

The scripts were written under `.tmp/qs` and use relative imports from there; adjust paths when moving. Run again after any push that changes a screen in the set.
