// @vitest-environment happy-dom

import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { stylesheetCss } from '@studio/test-kit/features/views/lib/stylesheet-css.ts';
import { Array, Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { SnapshotTileHost } from '#tests/helpers/snapshot-tile-host.ts';
import { tileOf } from '#tests/helpers/snapshot-tile-locator.ts';

import styles from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.module.css';
import badgeStyles from '@studio/ui/shared/ui/badge/badge.module.css';

/**
 * The snapshot the tile shows.
 */
const SNAPSHOT = commonsSnapshotTakenOn(1, '2021-11-28');

/**
 * The props of the host of the tile of {@link SNAPSHOT}.
 */
const PROPS = {
  snapshot: SNAPSHOT,
};

/**
 * The tile's thumbnail.
 */
const THUMBNAIL = Locator.tag('img');

/**
 * The crossed-out picture a thumbnail that could not be loaded leaves, without a label of its own.
 */
const FALLBACK = Locator.attr('data-fallback', 'icon');

/**
 * How many times a tile's thumbnail is tried again before its fallback shows.
 */
const RETRIES = 8;

/**
 * The longest pause before a retry, which the clock passes in one step so every retry has run.
 */
const LONGEST_PAUSE = Duration.minutes(1);

layer(TestHost.layer(), {
  buildPerTest: true,
})('Snapshot tile play', (it) => {
  it.effect('draws the thumbnail, inside the frame that sweeps while it loads, and no fallback', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* play.expect(THUMBNAIL).toHaveAttribute('src', SNAPSHOT.thumbnail.url);
      yield* play.expect(FALLBACK).toBeAbsent();
    });
  });

  it.effect('draws nothing in the thumbnail’s place while it pauses before it is tried again', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* play.fire(THUMBNAIL, 'error');

      yield* play.expect(THUMBNAIL).toBeAbsent();
      yield* play.expect(FALLBACK).toBeAbsent();
    });
  });

  it.effect('shows the unlabelled crossed-out picture once the thumbnail could not be loaded', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* Effect.forEach(
        Array.range(1, RETRIES + 1),
        () => {
          return Effect.andThen(play.fire(THUMBNAIL, 'error'), TestClock.adjust(LONGEST_PAUSE));
        },
        {
          concurrency: 1,
        },
      );

      yield* play.expect(THUMBNAIL).toBeAbsent();
      yield* play.expect(FALLBACK).toExist();
    });
  });

  it.effect('keeps the loading sweep over the frame until the thumbnail has loaded', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* play.expect(Locator.attr('data-loaded')).toBeAbsent();
      yield* play.fire(THUMBNAIL, 'load');
      yield* play.expect(Locator.attr('data-loaded')).toHaveCount(1);
    });
  });

  it.effect('names the source in a badge with its glyph over the photograph, which takes no press', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* play.expect(Locator.inside(Locator.attr('class', styles.source), Locator.attr('class', badgeStyles.icon))).toExist();

      yield* play.expect(Locator.attr('class', styles.source)).toHaveText('Commons');
      assert.include(stylesheetCss(), `.${styles.source} {`);
      assert.include(stylesheetCss(), 'pointer-events: none;');
    });
  });

  it.effect('is one button, named after the snapshot alone, which holds the photograph and no text', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SnapshotTileHost, PROPS);

      yield* play.expect(Locator.tag('button')).toHaveCount(1);
      yield* play.expect(tileOf(SNAPSHOT.title)).toHaveText('');
    });
  });
});
