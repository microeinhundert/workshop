# @microeinhundert/flow-map

This package draws a map of work: groups of blocks, what hangs on a block, and lines for what leads to what. It has one look, light and dark, and you cannot theme it. The package is private.

![A group with its progress on the left. Next to it stand a blue block that goes on now and a white block below it, joined by lines. A yellow block hangs on the first one.](tests/pictures/flow-map-map-map-main.png)

## Usage

Describe the map, and render it on a tinted ground:

```tsx
import { FlowMap, type FlowMapDescription, placeId } from '@microeinhundert/flow-map';
import { Option } from 'effect';

const description: FlowMapDescription = {
  connections: [],
  groups: [
    {
      beside: [],
      id: placeId('morning'),
      line: [],
      progress: Option.none(),
      text: Option.some('Whoever comes at seven finds warm bread.'),
      title: 'The morning',
    },
  ],
};

<FlowMap description={description} />;
```

Import the colours and sizes once, in the stylesheet of your page:

```css
@import '@microeinhundert/flow-map/tokens.css';
```

`@microeinhundert/flow-map/parts` contains the small parts that a page needs next to a map: a text that folds away, a sentence that explains, and a link inside a text.

## Reference

- **The typeface:** the look is made for Hanken Grotesk. Your page loads it. If it does not, the map uses the font of the system.
- **The description:** give the same object as long as nothing changes. For each new object, the map finds the place of every block again.
- **A narrow space:** below 774 pixels, all blocks stand in one column. There, the map draws only the lines with `isInSequence`. Say the others in `next`, which the block then shows.

## Development

`npm run storybook` opens the map and its parts, with an invented example.

Contributors read [`AGENTS.md`](AGENTS.md).
