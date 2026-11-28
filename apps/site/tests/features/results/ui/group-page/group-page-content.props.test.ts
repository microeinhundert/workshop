import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { groupPageContentProps, isStatusRefreshing, settledImages, shownGroup } from '#src/features/results/ui/group-page/group-page-content.ts';
import { CONTENT_RESULTS, ContentState } from '#tests/helpers/group-page-content-results.ts';

describe('Group page content props', () => {
  it('offers the delete dialog and the followed images only for a loaded group', () => {
    const states = Array.map(ContentState.literals, (state) => {
      const props = groupPageContentProps(CONTENT_RESULTS[state], false);

      return [state, Option.isSome(shownGroup(props)), Option.isSome(settledImages(props)), isStatusRefreshing(props)];
    });

    assert.deepStrictEqual(states, [
      ['empty', true, true, false],
      ['failed', false, false, false],
      ['loaded', true, true, false],
      ['loading', false, false, false],
    ]);
  });
});
