import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandRuns, failing, type FileTree, printedBy, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Layer, Path, Record, Ref, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcessSpawner } from 'effect/process';

import { dashboardCommand } from '#src/app/cli/dashboard-command.ts';

/**
 * An invented ID of the owner's page.
 */
const PAGE_ID = '00000000-0000-4000-8000-000000000001';

/**
 * Reads what a session hands to `db_write`.
 */
const decodeCall = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Runs `dashboard` in a home folder with the address of the page and these files, where GitHub answers so.
 */
const run = Effect.fnUntraced(function* (args: readonly string[], files: FileTree = {}, github: ProcessAnswer = failing('no network')) {
  const path = yield* Path.Path;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const home = yield* temporaryDirectory({
    '.config/owner-dashboard/page': PAGE_ID,
    ...files,
  });

  const placed = Array.map(args, (argument) => {
    if (Record.has(files, argument)) {
      return path.join(home, argument);
    }

    return argument;
  });

  return yield* commandRuns(dashboardCommand)(placed).pipe(
    Effect.result,
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(github))),
    withEnvironment({
      HOME: home,
    }),
    printedBy,
    Effect.bind('programs', () => {
      return Ref.get(started);
    }),
  );
});

/**
 * The arguments of `compare` for these files.
 */
const COMPARE = ['compare', '--log', 'log', '--merges', 'merges', '--streams', 'streams', '--tasks', 'tasks'];

/**
 * A page that waits for one merge.
 */
const SAVED = {
  log: '',
  merges: '{"data":{"pullRequest":12,"title":"The oven"},"id":"oven","notice":"Written by others","updatedAt":"2026-04-15T10:00:00Z","version":3}',
  streams: '{"data":{"tickets":[{"issue":7,"state":"waiting"},{"title":"No ticket yet"}]},"id":"bread","version":2}',
  tasks: '{"data":{"links":[{"to":"issues/8"},{"to":"pull/12"}]},"id":"taste","version":1}',
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('dashboard', (it) => {
  it.effect.each([
    {
      args: ['write', 'merges/oven', '{"order":1,"pullRequest":12,"state":"waiting","title":"The oven","waits":null}'],
      name: 'a new document, which no other may have written',
      op: {
        data: {
          order: 1,
          pullRequest: 12,
          state: 'waiting',
          title: 'The oven',
        },
        op: 'set',
        path: 'merges/oven',
      },
    },
    {
      args: ['write', 'merges/oven', '{"expected":{"from":"2026-04-15T12:00:00Z","note":null,"to":"2026-04-15T13:00:00Z"},"state":"ready","waits":null}', '--if-version', '3'],
      name: 'a change of its own fields alone, on the version it was made on',
      op: {
        data: {
          expected: {
            from: '2026-04-15T12:00:00Z',
            note: {
              __delete__: true,
            },
            to: '2026-04-15T13:00:00Z',
          },
          state: 'ready',
          waits: {
            __delete__: true,
          },
        },
        ifVersion: 3,
        op: 'update',
        path: 'merges/oven',
      },
    },
  ])('write prints the call for $name', ({ args, op }) => {
    return Effect.gen(function* () {
      const { logText } = yield* run(args);
      const call = yield* decodeCall(logText);

      assert.deepStrictEqual(call, {
        ops: [op],
        slug: PAGE_ID,
      });
    });
  });

  it.effect.each([
    {
      args: ['write', 'merges/oven', '{"ticked":true,"colour":"blue"}', '--if-version', '3'],
      says: ['Only the owner writes: ticked', 'colour'],
    },
    {
      args: ['write', 'cakes/oven', '{}'],
      says: ['cakes/oven'],
    },
    {
      args: ['write', 'merges/../oven', '{}'],
      says: ['merges/../oven'],
    },
  ])('write refuses $args, and prints no call', ({ args, says }) => {
    return Effect.gen(function* () {
      const { errorText, logText } = yield* run(args);

      assert.notInclude(logText, PAGE_ID);

      Array.forEach(says, (part) => {
        assert.include(errorText, part);
      });
    });
  });

  it.effect('compare marks the last merge once GitHub has it merged, and says so in the log', () => {
    return Effect.gen(function* () {
      const { errorText, logText } = yield* run(COMPARE, SAVED, printing('{"data":{"repository":{"open":{"nodes":[]},"n12":{"__typename":"PullRequest","state":"MERGED","mergedAt":"2026-04-15T12:00:00Z"}}}}'));
      const call = yield* decodeCall(logText);

      assert.strictEqual(errorText, 'Pull request 12 is merged, and the page still has it.');

      assert.deepStrictEqual(call, {
        ops: [
          {
            data: {
              state: 'merged',
            },
            ifVersion: 3,
            op: 'update',
            path: 'merges/oven',
          },
          {
            data: {
              at: '2026-04-15T12:00:00Z',
              links: [
                {
                  label: 'Pull request 12',
                  to: 'pull/12',
                },
              ],
              text: 'Merged: The oven.',
            },
            op: 'set',
            path: 'log/merged-12',
          },
        ],
        slug: PAGE_ID,
      });
    });
  });

  it.effect('compare asks GitHub one question, about everything the page names', () => {
    return Effect.gen(function* () {
      const { programs } = yield* run(COMPARE, SAVED);

      const asked = Array.map(programs, ({ line }) => {
        return Array.map([...String.matchAll(line, /issueOrPullRequest\(number: (\d+)\)/gu)], ([, number]) => {
          return number;
        });
      });

      assert.deepStrictEqual(asked, [['12', '7', '8']]);
    });
  });

  it.effect.each([
    {
      answer: printing('{"data":{"repository":{"open":{"nodes":[]},"n12":null}},"errors":[{"type":"NOT_FOUND"}]}'),
      name: 'a number it does not know',
      says: 'There is no pull request 12',
    },
    {
      answer: printing('{"data":{"repository":{"open":{"nodes":[]},"n12":null}},"errors":[{"type":"RATE_LIMITED"}]}'),
      name: 'any other fault, which says nothing about the number',
      says: 'GitHub gave no answer that can be read',
    },
    {
      answer: failing('no network'),
      name: 'nothing',
      says: 'GitHub gave no answer that can be read. no network',
    },
  ])('compare stores nothing where GitHub answers with $name', ({ answer, says }) => {
    return Effect.gen(function* () {
      const { errorText, logText } = yield* run(COMPARE, SAVED, answer);

      assert.strictEqual(logText, '');
      assert.include(errorText, says);
    });
  });

  it.effect('compare stops on a file that is no saved list', () => {
    return Effect.gen(function* () {
      const { errorText, logText } = yield* run(COMPARE, {
        ...SAVED,
        merges: '{"id":"oven"}',
      });

      assert.strictEqual(logText, '');
      assert.include(errorText, 'merges is no list of documents');
    });
  });
});
