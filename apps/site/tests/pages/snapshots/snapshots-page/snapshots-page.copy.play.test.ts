// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { answerNext, recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Duration, Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ClipboardWrites, recordingClipboard, refusedClipboardWrite } from '#tests/helpers/clipboard-fixture.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { ToastedSnapshotsPage } from '#tests/helpers/toasted-snapshots-page.ts';

/**
 * The router, the RPC client and the recording clipboard under the test host the page's tree runs on; each test builds
 * its own recording, which it reads back as `ClipboardWrites`.
 */
const withClipboard = Layer.mergeAll(
  Router.memory({
    routes: StudioRoute,
    url: '/snapshots',
  }),
  studioClientLayer,
  recordingClipboard,
).pipe(Layer.provideMerge(TestHost.layer()));

/**
 * How long the page waits before it searches with the defaults it has just read.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The page's route with the lightbox closed.
 */
const GALLERY = {
  route: StudioRoute.Snapshots(),
};

/**
 * The Copy ID button of the tile of Photo 2.
 */
const COPY_ID_OF_PHOTO_2 = HtmlLocator.role('button', {
  name: 'Copy ID of Photo 2',
});

describe('Snapshots page copy play', () => {
  layer(withClipboard, {
    buildPerTest: true,
  })('with a clipboard that takes the write', (it) => {
    it.effect('writes the ID of the tile exactly and confirms it in a toast', () => {
      return Effect.gen(function* () {
        const clipboardWrites = yield* ClipboardWrites;
        const play = yield* HtmlPlay.make(ToastedSnapshotsPage, GALLERY);

        yield* TestClock.adjust(SEARCH_PAUSE);
        yield* play.expect(COPY_ID_OF_PHOTO_2).toExist();
        yield* play.click(COPY_ID_OF_PHOTO_2);

        yield* play.expect(Locator.text('Snapshot ID copied')).toExist();
        assert.deepStrictEqual(recordedCalls(clipboardWrites), [['commons:2']]);
      });
    });
  });

  layer(withClipboard, {
    buildPerTest: true,
  })('with a clipboard that refuses the write', (it) => {
    it.effect('tells the person to copy the ID by hand in a toast', () => {
      return Effect.gen(function* () {
        const clipboardWrites = yield* ClipboardWrites;

        answerNext(clipboardWrites, refusedClipboardWrite);

        const play = yield* HtmlPlay.make(ToastedSnapshotsPage, GALLERY);

        yield* TestClock.adjust(SEARCH_PAUSE);
        yield* play.expect(COPY_ID_OF_PHOTO_2).toExist();
        yield* play.click(COPY_ID_OF_PHOTO_2);

        yield* play.expect(Locator.text('The ID could not be copied. Select it and copy it by hand.')).toExist();
      });
    });
  });
});
