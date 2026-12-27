# @microeinhundert/site-look

The look the repository's own pages share: ink on warm paper with hairline rules and one accent, light and dark, and the typeface Schibsted Grotesk. The root pages of the documentation site (`apps/docs`) and the Storybook (`apps/storybook`) are drawn from it, so that they read as one site. The package is private.

## Usage

```ts
import { SITE_COLORS, SITE_FONTS, siteColorStyles } from '@microeinhundert/site-look';

SITE_COLORS.dark.paper; // '#111215'
SITE_FONTS.text; // the families of running text, with their fallbacks
siteColorStyles; // ':root { … }', every colour as a custom property (`--paper`), for the scheme the reader's system has
```

The typeface comes as a stylesheet beside its files, one per subset of Unicode:

```css
@import '@microeinhundert/site-look/typeface.css';
```

`@microeinhundert/site-look/typeface` names the folder of these files (`TYPEFACE_DIRECTORY`), for a build that copies them.

`@microeinhundert/site-look/contrast` measures two colours as WCAG does (`contrastRatio`), for the tests of whatever is drawn from these.

## Reference

| Colour   | What it is for                                              | Least contrast on the paper |
| -------- | ----------------------------------------------------------- | --------------------------- |
| `paper`  | The ground of a page.                                       |                             |
| `tint`   | The ground of what the pointer is on, or of what is chosen. |                             |
| `ink`    | What is read.                                               | 4.5 : 1, on the tint too    |
| `muted`  | What is read second.                                        | 4.5 : 1, on the tint too    |
| `accent` | What a reader can follow, and the focus.                    | 4.5 : 1, on the tint too    |
| `edge`   | The edge of something to type in or to press.               | 3 : 1                       |
| `rule`   | A line between two things, which nothing depends on.        |                             |

The typeface is under the SIL Open Font License 1.1 (`src/app/fonts/OFL.txt`), which goes wherever its files go.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
