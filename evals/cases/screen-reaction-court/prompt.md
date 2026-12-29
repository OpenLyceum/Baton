Build the view for ParticleZoo's Reaction Court screen. The model, strings (all three languages), colours and constants are done; the whole `src/reaction-court/view/` folder is missing. `ReactionCourtScreen.ts` shows how it's wired: it needs `ReactionCourtScreenView(model, options)` and `ReactionCourtKeyboardHelpContent`.

What I want on screen:
- a top row: a combo box of classic cases (`PRESETS`), "Add to: before / after" radio buttons, and Clear
- the reaction as symbols with an arrow; click a particle to take it out
- a palette of particles to add
- on the right, a conservation ledger (charge, baryon number, the three lepton numbers, strangeness, and the mass line), then the verdict with its reasons and the measured lifetime
- for reactions that have one, a button that swaps the palette for the quark-level diagram, where you pick the exchanged boson and the missing lines and each vertex says whether it balances
- Reset All, the screen summary, and keyboard help

Make it look good and work properly. When it's finished, `npm run lint` and `npm run check` should pass for `src`. Don't commit.
