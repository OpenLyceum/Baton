Build the view for ParticleZoo's Hadron Builder screen. The model, strings (all three languages), colours and constants are done; the whole `src/hadron-builder/view/` folder is missing. `HadronBuilderScreen.ts` shows how the pieces are wired: it needs `HadronBuilderScreenView(model, preferences, options)` and `HadronBuilderKeyboardHelpContent`.

What I want on screen:
- a palette, top left: the five quarks and their antiquarks as round tiles (`QuarkNode`) you can drag or click into the bag
- the bag in the middle, holding up to three quarks that jiggle gently (`timeProperty`, and there's a preference for it); click one to take it out
- an "Empty bag" button under it
- on the right, readouts for charge, baryon number, strangeness, charm, beauty, spin (choosable when there's more than one) and whether it's colour neutral
- under those, what you made: symbol, name, family, mass and lifetime of every match, or why it isn't a hadron
- Reset All, the screen summary, and keyboard help

Make it look good and work properly. When it's finished, `npm run lint` and `npm run check` should pass for `src`. Don't commit.
