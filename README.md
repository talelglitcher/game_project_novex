# Verified (working title)

A browser decision game. You are a verification agent at the support desk of **Novex**, a fictional crypto exchange. Call after call, decide whether the caller is really the account holder: genuine stressed customers, fraudsters with leaked data, coached impostors, scam victims and a fake "colleague from security". Inspired by the gameplay loop of *Papers, Please*.

This is a vertical slice: one working day of 8 calls (10–15 minutes), with a debrief screen.

## Play
Open `index.html` in a desktop or tablet browser. No build, no dependencies, no network.

## Files
- `index.html`: page structure
- `style.css`: visual design and animations (respects `prefers-reduced-motion`)
- `game.js`: engine (call flow, actions, gauges, rule checks, data validator, debrief, debug mode)
- `data.js`: all content (questions, freeze reasons, daily rules, the 8 calls, manager messages, next-day teaser). Add a day by adding an entry to `days`.

## Debug mode
Press `F2` (or `` ` ``), or run `Verified.debug()` in the console, to show the hidden truth, the grade of each decision, valid freeze reasons and clues for the current call. `Verified.validate()` checks that every call has a defensible correct decision.

## Disclaimer
Everything is fictional: the exchange, customers, phone numbers, addresses, devices and amounts. The game teaches players to spot fraud signals; it does not describe real techniques for bypassing verification.

## Credits
Interface icons are from [Lucide](https://lucide.dev) (ISC License), inlined as SVG in `index.html`.
