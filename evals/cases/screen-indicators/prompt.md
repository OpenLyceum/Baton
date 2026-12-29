Build the view for TitrationLab's Indicators screen. The model, strings (all three languages), colours and constants are done; the whole `src/indicators/view/` folder is missing. `IndicatorsScreen.ts` shows how it's wired: it needs `IndicatorsScreenView(model, options)` and `IndicatorsKeyboardHelpContent`.

What I want on screen:
- top left, a pH slider with its value, and below it a rack of test tubes: every indicator at that pH, in its colour, with its name; click one to select it
- a chart of the colour-change ranges, with the current pH marked
- a panel for the selected indicator (combo box to choose it): the HIn ⇌ H⁺ + In⁻ equilibrium, pK_In, its range, and how much is in each form at this pH
- on the right, "Choosing an indicator": a combo box for the titration, its curve with the selected indicator's range as a band and the endpoint marked, and a table rating every indicator (endpoint, error, good or poor); click a row to select it
- Reset All, the screen summary, and keyboard help

Make it look good and work properly. When it's finished, `npm run lint` and `npm run check` should pass for `src`. Don't commit.
