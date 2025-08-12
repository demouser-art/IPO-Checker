# IPO Checker — Dev Notes

This file tracks what’s done and the next actions to take. Ping me to open this in the next session so I can continue exactly from here.

## Completed in this session
- Migrated to Expo (Android + Web); no backend required
- Added registrar catalog: KFinTech, Link Intime, Bigshare, Cameo, Skyline
- Implemented unified native WebView helper for registrars with auto-fill and submit via injected JS, and parsing of returned HTML
- KFinTech-specific helpers + IPO options loader and parser
- Generic registrar helpers with heuristics for selects/labels/buttons
- Result parsing to structured rows/objects with table-first, status/visible-text fallback
- History logging per PAN (with timestamp, registrar)
- Dark/Light theme toggle, PAN masking option
- Batch Assist modal to iterate across saved PANs
- Data backup/restore: Export JSON (full data + settings) and Import from clipboard
- NEW: Export History CSV (full), and per-PAN CSV from History modal
- NEW: Better on-device result summaries (concise summary + structured table rendering)

## Known limitations / assumptions
- Browser (Web) cannot scrape due to CORS — use device for automation, “Open” to visit sites on web
- Captcha/anti-bot flows require user interaction; injection only assists
- Parsers are heuristic; accuracy improves once we inspect actual pages/results

## Next session — To Do
1) Per-registrar tuning
   - Observe real DOMs on device and add specific selectors for IPO selects, PAN inputs, and submit triggers
   - Map structured fields per registrar (Applicant Name, Application No, Shares Applied, Allotted, Status)
2) Robust retries and timing
   - Add smarter waits for dynamic content and post-submit spinners
   - Provide visible progress inside modal
3) Batch enhancements
   - Optional delay between PANs, auto-advance toggle
   - Export batch results immediately after run
4) Data features
   - CSV export per registrar or per day
   - Optional CSV import for PANs
5) Privacy & polish
   - PIN/biometric lock to open app
   - Mask PANs by default and unmask on press
6) UI tweaks
   - Dedicated detail screen for a parsed result with copy/share actions
   - Quick actions to repeat last registrar + IPO for a PAN

## How to run (dev)
- npm install
- npm run android (recommended)
- npm run web (UI/debug; scraping blocked in browser)

## Notes for me (engineer)
- Key files to resume:
  - App.js
  - components/RegistrarModal.js, BatchModal.js, HistoryModal.js
  - utils/registrarConfigs.js, kfin.js, scrape.js, parse.js, storage.js
- Start with a real run on Android to capture HTML and refine selectors/parsers.