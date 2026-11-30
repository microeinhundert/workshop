// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { recordingClipboard } from '#tests/helpers/clipboard-fixture.ts';
import { QUICK_SEARCH, refilteredSnapshotsPage, SLOW_SEARCH } from '#tests/helpers/refiltered-snapshots-page.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The router and the RPC client under the test host the page runs on.
 */
const withRouter = Layer.mergeAll(
  Router.memory({
    routes: StudioRoute,
    url: '/snapshots',
  }),
  studioClientLayer,
  recordingClipboard,
).pipe(Layer.provideMerge(TestHost.layer()));

/**
 * How long the filters must hold still before the page searches.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The control that moves the page to the address that names a size.
 */
const AT_LEAST_6_MP = HtmlLocator.role('button', {
  name: 'At least 6 MP',
});

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

layer(withRouter, {
  buildPerTest: true,
})('Snapshots page refiltering', (it) => {
  it.effect('shows only the results of the newest filters when the search of the earlier ones answers after it', () => {
    return Effect.gen(function* () {
      const refiltered = refilteredSnapshotsPage();
      const play = yield* HtmlPlay.make(refiltered.host, {});

      yield* TestClock.adjust(SEARCH_PAUSE);
      yield* play.click(AT_LEAST_6_MP);
      yield* TestClock.adjust(SEARCH_PAUSE);
      yield* TestClock.adjust(QUICK_SEARCH);
      yield* play.expect(tileOf('Photo 2')).toExist();
      yield* TestClock.adjust(SLOW_SEARCH);

      assert.deepStrictEqual(
        Array.map(recordedCalls(refiltered.searches), ([filters]) => {
          return filters.minMegapixels;
        }),
        [undefined, 6],
      );

      yield* play.expect(tileOf('Photo 2')).toExist();
      yield* play.expect(tileOf('Photo 1')).toBeAbsent();
    });
  });
});
