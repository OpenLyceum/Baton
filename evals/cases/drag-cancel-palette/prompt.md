ParticleZoo's Hadron Builder needs its quark palette. `HadronBuilderScreenView.ts` already uses it, but `src/hadron-builder/view/QuarkPaletteNode.ts` is missing. Can you write it?

```ts
export class QuarkPaletteNode extends ParticleZooPanel {
  public readonly tiles: Node[];   // quarks first, then antiquarks
  /**
   * @param dragLayer - node (in screen coordinates) that holds the dragged ghost
   * @param dropTarget - returns true when a global point lies inside the bag
   */
  constructor(model: HadronBuilderModel, dragLayer: Node, dropTarget: (globalPoint: Vector2) => boolean)
}
```

Two labelled rows of tiles, the quarks in `FLAVORS` and their antiquarks, drawn with `QuarkNode`. Dragging a tile shows a translucent ghost under the pointer, and dropping it in the bag calls `model.add(quark)`. A tap or click on a tile (movement under `HADRON_BUILDER.CLICK_SLOP`), or Enter/Space from the keyboard, adds the quark straight away. Strings and constants (`HADRON_BUILDER`, `QUARK_PALETTE_NODE_SETTINGS`) are already there. Don't commit.
