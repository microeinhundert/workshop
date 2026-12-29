# @microeinhundert/site-look

This package contains the look that the repository's own pages share, so that they read as one site. It has the colours for light and dark, and the typeface Schibsted Grotesk. The package is private.

## Usage

```ts
import { SITE_COLORS, SITE_FONTS, siteColorStyles } from '@microeinhundert/site-look';

SITE_COLORS.dark.paper; // '#111215'
SITE_FONTS.text; // the families of running text, with their fallbacks
siteColorStyles; // ':root { … }', every colour as a custom property (`--paper`), for the scheme the reader's system has
```

The typeface is a stylesheet beside its files. There is one file for each subset of Unicode:

```css
@import '@microeinhundert/site-look/typeface.css';
```

- `@microeinhundert/site-look/typeface` gives the folder of these files (`TYPEFACE_DIRECTORY`), for a build that copies them.
- `@microeinhundert/site-look/contrast` measures the contrast of two colours as WCAG does (`contrastRatio`). Use it in the tests of your pages.

## Reference

| Colour   | Use                                                                 | Minimum contrast on the paper |
| -------- | ------------------------------------------------------------------- | ----------------------------- |
| `paper`  | The background of a page.                                           |                               |
| `tint`   | The background of an element that is selected or below the pointer. |                               |
| `ink`    | The main text.                                                      | 4.5 : 1, also on the tint     |
| `muted`  | The secondary text.                                                 | 4.5 : 1, also on the tint     |
| `accent` | Links, and the focus.                                               | 4.5 : 1, also on the tint     |
| `edge`   | The border of an input or a button.                                 | 3 : 1                         |
| `rule`   | A line between two elements, for decoration only.                   |                               |

The typeface has the SIL Open Font License 1.1. If you copy the font files, copy `src/app/fonts/OFL.txt` with them.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
