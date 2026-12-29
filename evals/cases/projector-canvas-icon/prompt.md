HRDiagram's Star Samples legend needs small swatches that look exactly like the markers in the point cloud: same shape, colour, outline and radius. Please add `src/common/view/MarkerIconNode.ts` (the screen view already imports it):

```ts
export class MarkerIconNode extends CanvasNode {
  constructor(style: PointStyle)
}
```

Reuse `traceMarker` from `PointCloudNode.ts` so the two can't drift apart. Make the canvas `2 * radius * POINT_CLOUD.ICON_PAD_FACTOR + POINT_CLOUD.ICON_PAD` on a side with the marker in the centre. Don't commit.
