import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { countIssues } from '#src/features/tracker/lib/issue-count.ts';
import { fixtureExecutable, fixtureRecord } from '#tests/helpers/fixture-executables.ts';

/**
 * A tracker adapter that records each operation it is called with in its file `calls`, answers `capabilities` and
 * `count` with the files of their names, `count` with the exit code in `count.exit`, and `search` with five issues on
 * three pages, the page told by the request's cursor.
 */
const TRACKER = unindent`
  dir="$(dirname "$0")"
  echo "$1" >> "$dir/calls"
  input=$(cat)
  case "$1" in
    capabilities) cat "$dir/capabilities.json" ;;
    count) cat "$dir/count.json"; exit "$(cat "$dir/count.exit")" ;;
    search)
      case "$input" in
        *'"cursor":"2"'*) cat "$dir/page-3.json" ;;
        *'"cursor":"1"'*) cat "$dir/page-2.json" ;;
        *) cat "$dir/page-1.json" ;;
      esac ;;
  esac
`;

/**
 * The three `search` pages of the stand-in tracker; the last ends with a `null` cursor.
 */
const PAGES: FileTree = {
  'page-1.json': {
    output: {
      issues: [
        {
          key: 'T-1',
        },
        {
          key: 'T-2',
        },
      ],
      next_cursor: '1',
    },
    protocol: 1,
  },
  'page-2.json': {
    output: {
      issues: [
        {
          key: 'T-3',
        },
        {
          key: 'T-4',
        },
      ],
      next_cursor: '2',
    },
    protocol: 1,
  },
  'page-3.json': {
    output: {
      issues: [
        {
          key: 'T-5',
        },
      ],
      next_cursor: null,
    },
    protocol: 1,
  },
};

/**
 * A stand-in tracker whose `capabilities` list the given operations and whose `count` prints the given response and
 * exits with the given code.
 */
const tracker = (operations: readonly string[], count: FileTree[string], countExit: number) => {
  return fixtureExecutable(TRACKER, {
    ...PAGES,
    'capabilities.json': {
      output: {
        operations,
      },
      protocol: 1,
    },
    'count.exit': `${countExit}`,
    'count.json': count,
  });
};

/**
 * A `count` refusal of the given kind.
 */
const countRefusal = (kind: string) => {
  return {
    error: {
      kind,
      message: 'No count.',
    },
    protocol: 1,
  };
};

// A live clock, so a fixture that hangs fails the call with ExternalTimedOut instead of waiting on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Issue count', (it) => {
  it.effect('asks the adapter for the count when it supports count', () => {
    return Effect.gen(function* () {
      const adapter = yield* tracker(
        ['count', 'search'],
        {
          output: {
            count: 42,
          },
          protocol: 1,
        },
        0,
      );

      const count = yield* countIssues(adapter, 'project = T');
      const calls = yield* fixtureRecord(adapter, 'calls');

      assert.deepStrictEqual([count, calls], [42, 'capabilities\ncount\n']);
    });
  });

  it.effect('pages through search when the adapter does not list count', () => {
    return Effect.gen(function* () {
      const adapter = yield* tracker(['search'], countRefusal('unsupported'), 1);

      const count = yield* countIssues(adapter, 'project = T');
      const calls = yield* fixtureRecord(adapter, 'calls');

      assert.deepStrictEqual([count, calls], [5, 'capabilities\nsearch\nsearch\nsearch\n']);
    });
  });

  it.effect('pages through search when the adapter answers count with unsupported', () => {
    return Effect.gen(function* () {
      const adapter = yield* tracker(['count', 'search'], countRefusal('unsupported'), 1);

      const count = yield* countIssues(adapter, 'project = T');
      const calls = yield* fixtureRecord(adapter, 'calls');

      assert.deepStrictEqual([count, calls], [5, 'capabilities\ncount\nsearch\nsearch\nsearch\n']);
    });
  });

  it.effect('fails with the refusal of count when it is not unsupported', () => {
    return Effect.gen(function* () {
      const adapter = yield* tracker(['count', 'search'], countRefusal('auth'), 1);

      const failure = yield* Effect.flip(countIssues(adapter, 'project = T'));

      assert.strictEqual(failure._tag, 'ExternalRefused');
    });
  });

  it.effect('fails when the adapter does not answer capabilities', () => {
    return Effect.gen(function* () {
      const adapter = yield* fixtureExecutable(`cat > /dev/null; echo 'no credentials' >&2; exit 2`);

      const failure = yield* Effect.flip(countIssues(adapter, 'project = T'));

      assert.strictEqual(failure._tag, 'ExternalSetupFailed');
    });
  });
});
