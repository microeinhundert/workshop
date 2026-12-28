import { layer } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem, printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Function, Layer, Option, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { AppStart } from '#src/features/app-update/model/app-start.ts';
import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { ONLY_OLD, placed, PLAIN, READY } from '#tests/helpers/known-starts.ts';
import { listOffer, type OfferingSource, offeringSource } from '#tests/helpers/offering-source.ts';
import { buildsOf } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, SHORT_MEANS, stagedVersion, startedStandIn } from '#tests/helpers/stand-in-starts.ts';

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

/**
 * The line an app leaves in its log where it cannot learn whether its newer Version was taken back.
 */
const uncheckedFor = (reason: string) => {
  return {
    annotations: {
      reason,
    },
    message: 'kept_version_not_checked',
  };
};

// A test console per case, so each reads only what its own app logged.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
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
      const { logLines, value } = yield* printedBy(startedBeside(others, []));

      deepStrictEqual(value.start, AppStart.Leave());
      deepStrictEqual(logLines, [uncheckedFor('VersionListUntrusted')]);
    });
  });

  it.effect('waits only a moment for a source that never answers, and goes by the last list then', () => {
    return Effect.gen(function* () {
      const source = yield* offeringSource;
      const silent = HttpClient.make(Function.constant(Effect.never));
      const [taken, { logLines, value }] = yield* Effect.timed(printedBy(startedBeside(source, [], silent)));

      deepStrictEqual(value.start, AppStart.Leave());
      deepStrictEqual(logLines, [uncheckedFor('TimeoutError')]);
      assertTrue(Duration.isLessThan(taken, Duration.seconds(8)));
    });
  });

  it.effect('goes by a list that arrived in time, however long the disk takes to keep its number', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const source = yield* offeringSource;

      const slow = overridingFileSystem(fileSystem, {
        rename: (from, to) => {
          return Effect.delay(fileSystem.rename(from, to), Duration.sum(SHORT_MEANS.asking, Duration.seconds(1)));
        },
      });

      const { builds, start } = yield* Effect.provideService(startedBeside(source, []), FileSystem.FileSystem, slow);

      deepStrictEqual(start, PLAIN);
      deepStrictEqual(builds, placed(ONLY_OLD));
    });
  });
});
