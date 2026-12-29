ParticleZoo's Reaction Court screen has no screen summary yet. Please write `src/reaction-court/view/ReactionCourtScreenSummaryContent.ts` (already imported by the screen view):

```ts
export class ReactionCourtScreenSummaryContent extends ScreenSummaryContent {
  constructor(model: ReactionCourtModel)
}
```

The four summary regions come from `getReactionCourtA11yStrings()`. Current details give the reaction as symbols ("n → p + e⁻", or the empty-reaction string when nothing is placed) and the verdict sentences from `courtStrings.ts`. When the student's change leads to a new judgement, announce it with `responses.verdictUpdatedPattern`, using this node's `addAccessibleContextResponse`. Dispose what you link. Don't commit.
