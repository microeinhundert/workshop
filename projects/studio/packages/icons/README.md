# @microeinhundert/studio-icons

The Studio's icons, one Effect UI view function per icon, all drawn as outlines in one style. Private: it is not published.

## Usage

Import an icon from the package and call it with the view builders `h`:

```ts
import { StarIcon } from '@microeinhundert/studio-icons';

const star = StarIcon(h);
```

## Reference

An icon is a decorative 24-unit SVG, hidden from assistive technology (`aria-hidden`):

- **Color.** It sets no color of its own and takes the text color of the element it sits in.
- **Fill.** None; the shapes are outlines. A stylesheet may fill an icon to show a state, such as `StarIcon` with `fill: currentColor`.
- **Size.** The stylesheet that places the icon sets it, with the icon size tokens of `@microeinhundert/studio-ui` (`--size-icon-small`, `--size-icon`, `--size-icon-large`).
- **Name.** An icon has no accessible name; the control that holds it carries the label (`aria-label`, or visible text).

## Entries

- `.`: every icon, from the barrel `src/app/studio-icons.ts`.

## Development

Adding an icon follows [`AGENTS.md`](AGENTS.md).
