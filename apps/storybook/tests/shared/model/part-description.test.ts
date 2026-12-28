import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { partDescription } from '#src/shared/model/part-description.ts';

/**
 * The parameters of a part with this comment over its `meta`.
 */
const described = (component: string) => {
  return {
    docs: {
      description: {
        component,
      },
    },
  };
};

describe('partDescription', () => {
  it('leaves out the tags at the end of a comment', () => {
    assert.deepStrictEqual(partDescription(described('A line.\n\n- One a page.\n\n@summary Parts two things.\n@see Page')), Option.some('A line.\n\n- One a page.'));
  });

  it('keeps an @ inside a line', () => {
    assert.deepStrictEqual(partDescription(described('What `@media` changes.')), Option.some('What `@media` changes.'));
  });

  it('has nothing of a part without a comment', () => {
    assert.deepStrictEqual(
      partDescription({
        docs: {},
      }),
      Option.none(),
    );
  });
});
