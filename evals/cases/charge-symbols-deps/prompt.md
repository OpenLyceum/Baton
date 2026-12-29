CapacitorLab: `src/common/view/PlateChargeNode.ts` has the region definitions and `getNumberOfCharges`, but the node itself still has to be written:

```ts
export class PlateChargeNode extends Node {
  constructor(
    capacitor: Capacitor,
    modelViewTransform: CLModelViewTransform3D,
    polarity: PolarityValue,
    maxPlateCharge: number,
    region: PlateChargeRegion,
    options?: PlateChargeNodeOptions,
  )
}
```

It draws a grid of + or − symbols on one region of one plate, `getNumberOfCharges` of them, laid out with `getGridSize` over the region's contact width and the plate depth (inset by one symbol width so nothing overhangs front or back). Put all the symbols in one child Node. The sign is + when the charge and the plate's polarity agree. A single symbol sits where the wire meets the plate, so nudge it back by a sixth of its cell. `chargeNodes.ts` has the symbols and `disposeChildren.ts` clears a parent. Don't commit.
