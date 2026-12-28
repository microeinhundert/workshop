import { layer } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, Function, Option, String } from 'effect';
import { HttpClient } from 'effect/http';

import { AppStart } from '#src/features/app-update/model/app-start.ts';
import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { ONLY_OLD, placed, PLAIN, READY } from '#tests/helpers/known-starts.ts';
import { listOffer, type OfferingSource, offeringSource } from '#tests/helpers/offering-source.ts';
import { buildsOf } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, stagedVersion, startedStandIn } from '#tests/helpers/stand-in-starts.ts';

/**
 * Serves a list of editors at a source.
 */
const listEditors = listOffer(EDITOR);

/**
 * Starts an editor with a newer one ready beside it, whose source lists these: what it is to do, and which builds lie
 * where then.
 */
const startedBeside = Effect.fnUntraced(function* (source: OfferingSource, listed: readonly MacAppVersion[], network?: HttpClient.HttpClient) {
  const places = yield* leftHandOver({
    builds: READY,
  });

  yield* listEditors(source, listed);

  const start = yield* startedStandIn({
    network: network ?? (yield* HttpClient.HttpClient),
    places,
    source: Option.some(source.source),
    version: '1.4.0',
  });

  return {
    builds: yield* buildsOf(places),
    start,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('The start of an app whose newer one is ready', (it) => {
  it.effect('changes over to one that the list still names', () => {
    return Effect.gen(function* () {
      const source = yield* offeringSource;
      const { builds, start } = yield* startedBeside(source, [stagedVersion('1.5.0'), stagedVersion('1.3.0')]);

      deepStrictEqual(start, AppStart.Leave());
      deepStrictEqual(builds, placed(READY));
    });
  });

  it.effect.each<{
    readonly listed: readonly MacAppVersion[];
    readonly what: string;
  }>([
    {
      listed: [],
      what: 'was taken back',
    },
    {
      listed: [
        {
          ...stagedVersion('1.5.0'),
          sha256: String.repeat('a', 64),
        },
      ],
      what: 'has another archive in the list by now',
    },
  ])('opens and removes one that $what', ({ listed }) => {
    return Effect.gen(function* () {
      const source = yield* offeringSource;
      const { builds, start } = yield* startedBeside(source, listed);

      deepStrictEqual(start, PLAIN);
      deepStrictEqual(builds, placed(ONLY_OLD));
    });
  });

  it.effect('goes by the last list where the new one is signed with a key it does not trust', () => {
    return Effect.gen(function* () {
      const source = yield* offeringSource;

      const others = {
        ...source,
        keyFile: `${source.keyFile}-other`,
      };

      yield* createSigningKey(others.keyFile);
      const { start } = yield* startedBeside(others, []);

      deepStrictEqual(start, AppStart.Leave());
    });
  });

  it.effect('waits only a moment for a source that never answers, and goes by the last list then', () => {
    return Effect.gen(function* () {
      const source = yield* offeringSource;
      const [taken, { start }] = yield* Effect.timed(startedBeside(source, [], HttpClient.make(Function.constant(Effect.never))));

      deepStrictEqual(start, AppStart.Leave());
      assertTrue(Duration.isLessThan(taken, Duration.seconds(8)));
    });
  });
});
