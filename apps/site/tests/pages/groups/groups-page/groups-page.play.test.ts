// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { BUSY, FACTS, groupsPageAnswering, NEWEST, ONE_GROUP, STATUS } from '#tests/helpers/groups-page-fixtures.ts';

/**
 * The link to the ready group.
 */
const GROUP_LINK = HtmlLocator.role('link', {
  name: 'Group of 2 images, Jan 1, 1970',
});

layer(TestHost.layer())('Groups page play', (it) => {
  it.effect('lists the groups its query answers with, linking to each, under the count and its title', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);

      yield* play.expect(STATUS).toHaveText('');
      yield* play.expect(GROUP_LINK).toHaveAttribute('href', '/groups/draft/group');
      yield* play.expect(FACTS).toHaveText('1 group');
      yield* play.expect(BUSY).toBeAbsent();
      assert.strictEqual(play.root.head().title, 'Groups');
    });
  });
});
