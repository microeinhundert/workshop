import { assert, describe, it } from '@effect/vitest';

import { saidText } from '#src/shared/model/said-text.ts';

describe('The text a reader sees', () => {
  it('ends code in a line at a blank line, also where the lines end as a web form writes them', () => {
    const said = 'One ` alone.\n\nBetween.\n\nAnother ` alone.';

    assert.strictEqual(saidText(said), said);
    assert.strictEqual(saidText('One ` alone.\r\n\r\nBetween.\r\n\r\nAnother ` alone.'), said);
  });

  it.each([
    { name: 'the start of a comment in code in a line', text: 'Reads `<!--` too.\nSaid.', visible: 'Reads `` too.\nSaid.' },
    { name: 'the start of a comment in a fence', text: '```html\n<!-- one\n```\nSaid.', visible: '``\nSaid.' },
    { name: 'a fence in a comment', text: '<!--\n```\n-->\nSaid.', visible: '``\nSaid.' },
  ])('lets what opens first hide the rest: $name', ({ text, visible }) => {
    assert.strictEqual(saidText(text), visible);
  });
});
