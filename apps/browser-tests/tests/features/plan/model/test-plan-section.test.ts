import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { testPlanItems } from '#src/features/plan/model/test-plan-section.ts';

describe('Test plan section', () => {
  it('lists the items of the section in order, without their list markers and checkboxes', () => {
    const body = unindent`
      ## Summary
      Adds a filter.

      ## Test plan
      - [ ] The library filters by favorites
      - [x] The empty state shows a reset link
      * A plain bullet
      1. A numbered item

      ## Notes
      - Not a test
    `;

    assert.deepStrictEqual(testPlanItems(body), ['The library filters by favorites', 'The empty state shows a reset link', 'A plain bullet', 'A numbered item']);
  });

  it('reads the heading in any letter case and with Windows line endings', () => {
    assert.deepStrictEqual(testPlanItems('## TEST PLAN\r\n- First\r\n- Second\r\n'), ['First', 'Second']);
  });

  it('keeps sub-headings inside the section and stops at the next section', () => {
    const body = unindent`
      ## Test plan
      ### Library
      - Opens a result
      ### Connection
      - Rejects a bad key
      # Appendix
      - Ignored
    `;

    assert.deepStrictEqual(testPlanItems(body), ['Opens a result', 'Rejects a bad key']);
  });

  it.each([
    {
      body: 'No sections at all.',
      name: 'a body without the section',
    },
    {
      body: '## Test plan\n\nTested by hand.\n',
      name: 'a section without list items',
    },
    {
      body: '### Test plan\n- Nested too deep\n',
      name: 'a heading of another level',
    },
    {
      body: '',
      name: 'an empty body',
    },
  ])('finds no items in $name', ({ body }) => {
    assert.deepStrictEqual(testPlanItems(body), []);
  });
});
