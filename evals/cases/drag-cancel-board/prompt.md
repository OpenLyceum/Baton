ElectronConfiguration: the orbital boxes on the editable board (`src/common/view/OrbitalBoardNode.ts`) only respond to the keyboard right now. Please add the pointer interaction for each box:

- a press without real movement (`DRAG_THRESHOLD`) does the same as `activate()`
- dragging an electron (`model.carriedSpin(index)`) carries a floating arrow under the pointer using the existing `beginCarry` / `floating`, with the original arrow dimmed to `DRAG_PREVIEW_OPACITY`
- dropping it on another box (`boxAt`) moves it there; dropping it off the diagram removes it

Only when the board has a model and `canEdit()`. Don't commit.
