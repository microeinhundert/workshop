import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Layer, Option, Result, String } from 'effect';

import { externalTracker } from '#src/features/tracker/api/external-tracker.ts';
import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';
import { fixtureExecutable, fixtureRecord } from '#tests/helpers/fixture-executables.ts';
import { utcTime } from '#tests/helpers/utc-time.ts';

/**
 * A tracker executable that logs each operation it runs to the file `calls` of its folder and answers from the file
 * `<operation>.json` there, or refuses as `unsupported` when there is none.
 */
const TRACKER_SCRIPT = unindent`
  cat > /dev/null
  dir="$(dirname "$0")"
  echo "$1" >> "$dir/calls"
  if [ -f "$dir/$1.json" ]; then cat "$dir/$1.json"; exit 0; fi
  printf '{"protocol":1,"error":{"kind":"unsupported","message":"no %s"}}' "$1"
  exit 1
`;

/**
 * The capabilities of a tracker that lists the given operations.
 */
const capabilitiesListing = (operations: readonly string[]) => {
  return {
    output: {
      cli_write_patterns: [],
      create_patterns: [],
      issue_url_template: 'https://tracker.example/{key}',
      key_pattern: '[A-Z]+-[0-9]+',
      mcp_write_tools: [],
      operations,
    },
    protocol: 1,
  };
};

/**
 * A tracker executable answering from the given files, and the operations it ran, one per line, once a test is done.
 */
const trackerFixture = Effect.fnUntraced(function* (files: FileTree) {
  const fixture = yield* fixtureExecutable(TRACKER_SCRIPT, files);

  return {
    calls: Effect.map(fixtureRecord(fixture, 'calls'), (text) => {
      return String.split(String.trim(text), '\n');
    }),
    fixture,
  };
});

/**
 * Runs an effect on the tracker the given executable answers.
 */
const onTrackerOf = (fixture: ExternalExecutable) => {
  return Effect.fnUntraced(function* <Success, Failure>(use: Effect.Effect<Success, Failure, Tracker>) {
    const context = yield* Layer.build(externalTracker(fixture));

    return yield* Effect.provideContext(use, context);
  });
};

layer(NodeServices.layer)('External tracker', (it) => {
  it.effect('answers an operation its capabilities list through its executable, asking for the capabilities once', () => {
    return Effect.gen(function* () {
      const { calls, fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities', 'whoami']),
        'whoami.json': {
          output: {
            account_id: 'u-1',
            name: 'Ada',
          },
          protocol: 1,
        },
      });

      const people = yield* Effect.gen(function* () {
        const tracker = yield* Tracker;

        return yield* Effect.all([tracker.whoami({}), tracker.whoami({})], {
          concurrency: 1,
        });
      }).pipe(onTrackerOf(fixture));

      const ran = yield* calls;

      assert.deepStrictEqual([people[0].name, ran], ['Ada', ['capabilities', 'whoami', 'whoami']]);
    });
  });

  it.effect('fails an operation its capabilities do not list as unsupported without running it', () => {
    return Effect.gen(function* () {
      const { calls, fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities']),
      });

      const failure = yield* Effect.gen(function* () {
        const tracker = yield* Tracker;

        return yield* Effect.flip(
          tracker.activeSprint({
            project: 'T',
          }),
        );
      }).pipe(onTrackerOf(fixture));

      assert.strictEqual(failure._tag, 'ExternalUnsupported');
      const ran = yield* calls;

      assert.include(failure.message, 'active_sprint: unsupported: its capabilities do not list it');
      assert.deepStrictEqual(ran, ['capabilities']);
    });
  });

  it.effect('reads the comments of an issue through its executable, with their author and time', () => {
    return Effect.gen(function* () {
      const { calls, fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities', 'get_comments']),
        'get_comments.json': {
          output: {
            comments: [
              {
                author: {
                  account_id: 'u-1',
                  name: 'Ada',
                },
                body_md: 'Looks **good**.',
                created_at: '2026-11-03T09:00:00Z',
              },
              {
                author: null,
                body_md: 'Done.',
                created_at: '2026-11-04T10:00:00Z',
              },
            ],
          },
          protocol: 1,
        },
      });

      const read = yield* Tracker.use((tracker) => {
        return tracker.getComments({
          key: 'T-1',
        });
      }).pipe(onTrackerOf(fixture));

      const ran = yield* calls;

      assert.deepStrictEqual(read, {
        comments: [
          {
            author: Option.some({
              accountId: AccountIdSchema.make('u-1'),
              name: 'Ada',
            }),
            bodyMd: 'Looks **good**.',
            createdAt: yield* utcTime('2026-11-03T09:00:00Z'),
          },
          {
            author: Option.none(),
            bodyMd: 'Done.',
            createdAt: yield* utcTime('2026-11-04T10:00:00Z'),
          },
        ],
      });
      assert.deepStrictEqual(ran, ['capabilities', 'get_comments']);
    });
  });

  it.effect('refuses comments whose time is not a date-time as an answer it cannot read', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities', 'get_comments']),
        'get_comments.json': {
          output: {
            comments: [
              {
                author: null,
                body_md: 'Done.',
                created_at: 'yesterday',
              },
            ],
          },
          protocol: 1,
        },
      });

      const failure = yield* Tracker.use((tracker) => {
        return Effect.flip(
          tracker.getComments({
            key: 'T-1',
          }),
        );
      }).pipe(onTrackerOf(fixture));

      assert.strictEqual(failure._tag, 'ExternalProtocolViolated');
    });
  });

  it.effect('counts by paging through search when its capabilities do not list count', () => {
    return Effect.gen(function* () {
      const { calls, fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities', 'search']),
        'search.json': {
          output: {
            issues: [
              {
                key: 'T-1',
              },
              {
                key: 'T-2',
              },
              {
                key: 'T-3',
              },
            ],
          },
          protocol: 1,
        },
      });

      const counted = yield* Tracker.use((tracker) => {
        return tracker.count({
          query: 'project = T',
        });
      }).pipe(onTrackerOf(fixture));

      const ran = yield* calls;

      assert.deepStrictEqual([counted.count, ran], [3, ['capabilities', 'search']]);
    });
  });

  it.effect('counts by paging through search when the executable answers count as unsupported', () => {
    return Effect.gen(function* () {
      const { calls, fixture } = yield* trackerFixture({
        'capabilities.json': capabilitiesListing(['capabilities', 'count', 'search']),
        'search.json': {
          output: {
            issues: [],
          },
          protocol: 1,
        },
      });

      const counted = yield* Tracker.use((tracker) => {
        return tracker.count({
          query: 'project = T',
        });
      }).pipe(onTrackerOf(fixture));

      const ran = yield* calls;

      assert.deepStrictEqual([counted.count, ran], [0, ['capabilities', 'count', 'search']]);
    });
  });

  it.effect('asks the capabilities again after they failed, remembering only an answer', () => {
    return Effect.gen(function* () {
      const fixture = yield* fixtureExecutable(
        unindent`
          cat > /dev/null
          dir="$(dirname "$0")"
          echo "$1" >> "$dir/calls"
          if [ "$1" = capabilities ] && [ ! -f "$dir/tried" ]; then touch "$dir/tried"; echo "tracker-cli: not signed in" >&2; exit 2; fi
          cat "$dir/$1.json"
        `,
        {
          'capabilities.json': capabilitiesListing(['capabilities', 'whoami']),
          'whoami.json': {
            output: {
              account_id: 'u-1',
              name: 'Ada',
            },
            protocol: 1,
          },
        },
      );

      const [first, second, third] = yield* Tracker.use((tracker) => {
        return Effect.all([Effect.result(tracker.whoami({})), tracker.whoami({}), tracker.whoami({})], {
          concurrency: 1,
        });
      }).pipe(onTrackerOf(fixture));

      const calls = yield* fixtureRecord(fixture, 'calls');

      assert.deepStrictEqual([Result.isFailure(first), second.name, third.name, String.split(String.trim(calls), '\n')], [true, 'Ada', 'Ada', ['capabilities', 'capabilities', 'whoami', 'whoami']]);
    });
  });
});
