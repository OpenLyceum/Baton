On ContourExplorer's Explore screen I want students to predict before they can see the gradient. The model side is done (`checkGuess()`, `guessProperty`, `committedProperty`), and so are the strings (`guessPrompt`, `checkGuess`, `guessRight`, `guessWrong`, `guessFlat`, `gateReveal`) and the `predictFirstProperty` preference. Please add the view in `src/explore/view/ExploreScreenView.ts`:

- a box in the control panel, just above the "Reveal gradient" checkbox, with the prompt, a "Check my direction" button, and the feedback under it
- feedback: right if the guess is within 10° of ∇f, otherwise not quite, or the flat message where ∇f = 0
- the Reveal checkbox stays disabled (and off) until a guess has been checked
- with the "predict first" preference off, hide the box and let Reveal work straight away

Don't commit.
