# OpenLyceum accessibility viewer

The viewer pairs a running SceneryStack simulation with its parallel DOM (PDOM)
and a log of ARIA live region updates. Use it to review descriptions and keyboard
navigation during development.

## Start a session

Use Node 26 and install the simulation's dependencies with `npm ci` in the simulation
repo. From Baton, run either command and open the loopback URL printed in the terminal.

```sh
npm run a11y                     # Pick an installed simulation in the browser
npm run a11y -- StandingWaves    # Open a specific catalog entry
```

The picker lists SceneryStack simulations in [the catalog](../../structure/repos.json)
with Vite installed. It closes after one selection. Press Ctrl+C in the terminal
to stop the viewer and run the command again to change simulations.

By default, Baton looks for sibling repositories. When using a separate worktree,
point `FLEET_WORKSPACE` at the directory containing the simulation repos.

```sh
FLEET_WORKSPACE="$HOME/OpenLyceum" npm run a11y -- QuantumPotential
```

## Inspect a simulation

1. Interact with the simulation on the left. Use the width slider to adjust the split.
   On a narrow screen, the inspector appears below the simulation.
2. Read the summary, names, and ARIA relationships in **Formatted view**.
3. Select **Development view** and tab through the simulation to follow focus in
   the markup. Switch screens and check that descriptions change. **Legacy view**
   shows a simpler annotated copy.
4. Review the last 40 live region messages in the activity log. Clear the log
   before repeating an interaction. Slider value changes may appear only in
   `aria-valuetext`.

The inspector shows DOM content. Verify actual speech and navigation separately
with a screen reader. Add simulation query parameters to the viewer URL as usual.
The reserved `?printA11yView` option logs the first development snapshot in the
browser console.

## How it runs

The [launcher](../../scripts/a11y-view.mjs) loads the selected repo's local Vite
and configuration. Use trusted local checkouts. The viewer and simulation share
one loopback origin. Only this server permits same-origin framing via
`frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`. Normal dev, preview,
and deployed builds keep their own settings. Vite may refresh its local caches.

The viewer attaches to the first `.a11y-pdom-root` in the frame and watches for
content, focus and live region changes. If the inspector stays empty, check the
simulation's browser console and verify that it creates a PDOM.

## Browser checks

Install Baton's dependencies and Chromium once with `npm ci` and
`npx playwright install chromium`. Run from Baton with the simulation repos ready.

```sh
node tests/a11y-view.mjs                 # StandingWaves, QuantumPotential, DataLab
node tests/a11y-view.mjs StandingWaves   # One or more named sims
node tests/a11y-view.mjs --fleet         # All cataloged SceneryStack sims
```

These checks exercise the local server, framing headers, inspector modes,
PDOM changes, and live announcements using temporary DOM probes in Chromium.
StandingWaves also exercises a real keyboard interaction and screen change.

## Attribution

The viewer markup, styling and renderers are adapted from SceneryStack's
`projects/scenerystack/src/chipper/wrappers/a11y-view/index.html` in Totality
at revision `7a6bf6d8314`. Copyright 2014 University of Colorado Boulder.
Distributed under the [MIT License](LICENSE). Baton supplies the launcher,
catalog picker, and DOM-based connection to OpenLyceum simulations.
