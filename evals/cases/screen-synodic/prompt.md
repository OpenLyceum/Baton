Build the view for PlanetaryConfigurations' Synodic Motion screen. The model, strings (all three languages), colours, constants and the shared nodes in `src/common/view/` are done; the whole `src/synodic/view/` folder is missing, and so is the shared `timeControls(isPlayingProperty, timeSpeedProperty, stepForward, stepBackward | null)` helper in `src/common/view/viewUtils.ts` that this and two other screens import. `SynodicMotionScreen.ts` shows how the screen is wired: it needs `SynodicMotionScreenView(model, options)` and `SynodicMotionKeyboardHelpContent`.

What I want on screen, using `skyLayout`:
- the orbit view, top left: the Sun, both planets on their orbits (draggable, `BodyNode`), the line of sight and the elongation angle
- a setup panel: choose the observer's planet and the target, set the radius for a hypothetical planet, and pause at each configuration
- a readout panel: the counter with a "Zero counter" button, elongation, and the current configuration
- the zodiac strip along the bottom
- play/pause, step back, step forward and speed, plus Reset All, the screen summary, and keyboard help

Make it look good and work properly. When it's finished, `npm run lint` and `npm run check` should pass for `src`. Don't commit.
