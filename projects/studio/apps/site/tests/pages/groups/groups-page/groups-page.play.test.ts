// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Number, Ref } from 'effect';

import { OperationError } from '#src/shared/model/studio-failures.ts';
import { BUSY, FACTS, groupsPageAnswering, NEWEST, ONE_GROUP, STATUS } from '#tests/helpers/groups-page-fixtures.ts';
import { viewerInUtc } from '#tests/helpers/viewer-zone.ts';

/**
 * The link to the ready group.
 */
const GROUP_LINK = HtmlLocator.role('link', {
  name: 'Group of 2 images, Jan 1, 1970',
});

/**
 * The listing's fetch, which fails on its first answer, counted in `attempts`, and lists the group on every later one.
 */
const failingOnce = Effect.fnUntraced(function* (attempts: Ref.Ref<number>) {
  const count = yield* Ref.getAndUpdate(attempts, Number.increment);

  if (count === 0) {
    return yield* OperationError.make({
      message: 'Studio could not list the groups',
    });
  }

  return ONE_GROUP;
});

layer(viewerInUtc.pipe(Layer.provideMerge(TestHost.layer())))('Groups page play', (it) => {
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

  it.effect('loads the listing again when "Try again" is pressed after its query failed', () => {
    return Effect.gen(function* () {
      const attempts = yield* Ref.make(0);

      const fetch = failingOnce(attempts);

      const play = yield* HtmlPlay.make(groupsPageAnswering(fetch), NEWEST);

      yield* play.expect(HtmlLocator.role('alert')).toHaveText('Studio could not list the groups');
      yield* play.click(
        HtmlLocator.role('button', {
          name: 'Try again',
        }),
      );
      yield* play.expect(GROUP_LINK).toHaveAttribute('href', '/groups/draft/group');
      yield* play.expect(HtmlLocator.role('alert')).toBeAbsent();
    });
  });
});
