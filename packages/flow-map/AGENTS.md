# flow-map: agent instructions

Adds to the root `AGENTS.md`.

- **The map knows no work.** Every word on it comes with the description. A name such as session, ticket or merge belongs to whoever describes the map.
- **`flowMapLayout` alone says where something stands**, from the description, the width and the height of each block. A stylesheet that moves a block breaks the lines, and a second way to draw a map would part from this one.
- **The heights come from outside**: the component asks the browser, since only it knows how high a text is that its reader set larger or spaced wider, and the image calculates them. The layout therefore never guesses one, and no block has a fixed height.
- **The image follows the component.** `lib/drawn-*.ts` say in code what the stylesheets of `ui/` say, so a change to one is a change to both. The tests put the image over the pictures of the `Still` stories: when these pass their limit after a change to a stylesheet, change the image and not the limit.
- **An image holds outlines and no text**, so that it looks the same everywhere. It has nothing to press, and says so by leaving out what belongs to a press.
- **The map is measured as it appears**, not a frame later: until then all blocks lie on each other, which a reader would see and the accessibility checks do.
- **One home for the look.** `tokens.css` holds what the map and a page around it share. A colour or size of the page alone stays with the page.
