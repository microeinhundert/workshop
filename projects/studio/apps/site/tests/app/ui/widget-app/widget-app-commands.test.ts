import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, pipe, Result, String } from 'effect';

import { openSiteLink } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { BridgeRequest, recordingBridge } from '#tests/helpers/recording-bridge.ts';

/**
 * Asks to open each URL in order against a bridge that records the links it is asked to open, and answers them.
 */
const openedFor = Effect.fnUntraced(function* (origin: string, urls: readonly string[]) {
  const { bridge, requests } = recordingBridge();

  yield* Effect.forEach(
    urls,
    (url) => {
      return openSiteLink(bridge, origin, url);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.filterMap(MutableRef.get(requests), (request) => {
    if (!BridgeRequest.$is('OpenLink')(request)) {
      return Result.failVoid;
    }

    return Result.succeed(request.url);
  });
});

describe('Opening a widget link', () => {
  it.effect('asks the host to open the parsed href of a link on the Studio origin', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor(STUDIO_ORIGIN, [`${STUDIO_ORIGIN}/results/../download/draft-1/request-1`]);

      assert.deepStrictEqual(opened, [`${STUDIO_ORIGIN}/download/draft-1/request-1`]);
    });
  });

  it.effect('opens a link on the configured origin and none on the Studio origin the widget was not served with', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor('https://studio.example.org', ['https://studio.example.org/download/draft-1/request-1', `${STUDIO_ORIGIN}/download/draft-1/request-1`]);

      assert.deepStrictEqual(opened, ['https://studio.example.org/download/draft-1/request-1']);
    });
  });

  it.effect('opens no link on another origin, over plain http, with userinfo or that is no URL', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor(STUDIO_ORIGIN, ['https://evil.example/results', pipe(STUDIO_ORIGIN, String.replace('https://', 'http://')), pipe(STUDIO_ORIGIN, String.replace('https://', 'https://user:secret@')), 'file:///etc/passwd', 'not a url']);

      assert.deepStrictEqual(opened, []);
    });
  });
});
