ParticleZoo, Hadron Builder: `src/hadron-builder/view/HadronResultPanel.ts` has `describeParticle`, but the panel class is missing:

```ts
export class HadronResultPanel extends ParticleZooPanel {
  constructor(model: HadronBuilderModel, width: number)
}
```

It names what the bag makes. For each match in `model.matchesProperty`: a card with the symbol (`richSymbol`), "name (family)", mass and lifetime, plus the ambiguous note when there's more than one. Otherwise it explains why there's nothing, following `model.verdictProperty`: empty, net colour, or unknown (adding "try the other spin" when `anySpinMatchesProperty` has something). Fixed width; the `HADRON_RESULT_PANEL_SETTINGS` constants are there. Don't commit.
