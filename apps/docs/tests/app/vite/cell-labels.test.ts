import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { rehypeCellLabels } from '#src/app/vite/cell-labels.ts';

/**
 * A cell of a table that holds a text, with the label it has.
 */
const cell = (
  tagName: string,
  value: string,
  properties: {
    readonly dataLabel?: string;
  } = {},
) => {
  return {
    children: [
      {
        type: 'text',
        value,
      },
    ],
    properties,
    tagName,
    type: 'element',
  };
};

/**
 * The heads of the table.
 */
const HEADS = Array.map(['Field', 'Takes', 'Default', 'Description'], (head) => {
  return cell('th', head);
});

/**
 * The line break a page's tree holds between two cells.
 */
const LINE_BREAK = {
  type: 'text',
  value: '\n',
};

/**
 * A page that holds one table of one row with the given cells.
 */
const pageWith = (cells: typeof HEADS) => {
  return {
    children: [
      {
        children: [
          {
            children: [
              {
                children: HEADS,
                tagName: 'tr',
                type: 'element',
              },
            ],
            tagName: 'thead',
            type: 'element',
          },
          {
            children: [
              {
                children: Array.flatMap(cells, (each) => {
                  return [LINE_BREAK, each];
                }),
                tagName: 'tr',
                type: 'element',
              },
            ],
            tagName: 'tbody',
            type: 'element',
          },
        ],
        tagName: 'table',
        type: 'element',
      },
    ],
    type: 'root',
  };
};

describe('rehypeCellLabels', () => {
  it('writes the head of its column on each cell but the first, which names the row, and a description', () => {
    const page = pageWith([cell('td', 'Dimmer'), cell('td', '0 to 1'), cell('td', 'none'), cell('td', 'The intensity.')]);

    const labelled = rehypeCellLabels()(page);

    assert.deepStrictEqual(
      labelled,
      pageWith([
        cell('td', 'Dimmer'),
        cell('td', '0 to 1', {
          dataLabel: 'Takes',
        }),
        cell('td', 'none', {
          dataLabel: 'Default',
        }),
        cell('td', 'The intensity.'),
      ]),
    );
  });
});
