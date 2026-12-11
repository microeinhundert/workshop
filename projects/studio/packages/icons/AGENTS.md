# studio-icons: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

## Adding an icon

An icon is a module in `src/shared/ui/` that draws on the frame `OutlineIcon` of `outline-icon.ts` (the stroke width, round ends and corners, and the 24-unit view box come from it). The frame cannot enforce these constraints, so check them:

- **Live area.** Every point a shape passes through lies within 3.5–20.5 on both axes, so all icons look the same size. A narrow shape, such as a chevron, sits near the middle and need not fill the area.
- **Shapes.** `<path>`, `<circle>` and `<rect>` only. Corners are rounded in proportion to the shape: `rx="1.5"` on the small tiles of `LibraryIcon`, `rx="3"` on the folder of `GroupsIcon`.
- **No own color, fill or size.** The element it sits in and the stylesheet that places it decide them.

Before adding an icon, render it next to the existing ones at 16 px and at a large size, and compare its weight and extent with them.
