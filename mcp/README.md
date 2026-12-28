# Baton MCP

Run `npm ci` here with Node 26. Register a stdio server with command `node` and
the absolute path to `baton.mjs` as its sole argument. Keep simulation and template
checkouts beside Baton. Restart after catalog changes.

The server lists and compares active public simulations, reads local Git status
without fetching, and runs the existing template drift and accessibility auditors.
Use `check_fleet_health` without arguments for a quick required-file inventory or
pass a simulation name for the full compliance script. Check command exit codes
and output for findings. No tool applies fixes or publishes changes.

`capture_prepared_screenshot` executes a trusted local dist build in Chromium,
uses the shared scene when defined and otherwise opens the default screen.
It returns a PNG and removes the temporary capture. Install Baton's own
dependencies and Playwright Chromium for this tool.

Run `npm test` here for integration tests with DiffractionLab, the local template
and an existing OpticsLab dist build. The tests also exercise fleet-wide reads.
