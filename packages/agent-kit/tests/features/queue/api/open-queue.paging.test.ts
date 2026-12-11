import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Ref, type Schema, String } from 'effect';

import { openQueue } from '#src/features/queue/api/open-queue.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { issueJson } from '#tests/helpers/issue-records.ts';

/**
 * The open issues of a repository of 101 issues, the last of which pauses the agents.
 */
const ISSUES = Array.makeBy(101, (index) => {
  return issueJson({
    labels: index === 100 ? ['agent-pause'] : [],
    number: index + 1,
  });
});

/**
 * A GitHub whose issues listing loses its first issue (it was closed) right after the first page was read, which moves
 * the last issue from the second page to the first, where the reader does not look again.
 */
const shiftingReads = Layer.unwrap(
  Effect.gen(function* () {
    const listed = yield* Ref.make<readonly Schema.Json[]>(ISSUES);
    const isShifted = yield* Ref.make(false);

    return GitHub.layerFrom((path) => {
      return Effect.gen(function* () {
        const held = yield* Ref.get(listed);
        const isFirstPage = String.endsWith(path, 'page=1');
        const hasShifted = yield* Ref.getAndSet(isShifted, true);

        if (isFirstPage && !hasShifted) {
          yield* Ref.set(listed, Array.drop(held, 1));
        }

        if (!String.startsWith(path, 'repos/acme/widgets/issues?state=open&per_page=100&page=')) {
          return yield* GitHubFailed.make({
            message: `no answer for ${path}`,
          });
        }

        return Array.take(Array.drop(held, isFirstPage ? 0 : 100), 100);
      });
    });
  }),
);

layer(shiftingReads)('The open issues of the queue', (it) => {
  it.effect('are read again where the listing changed meanwhile, so that an issue shifted off the page that was read still pauses the agents', () => {
    return Effect.gen(function* () {
      const queue = yield* openQueue('acme/widgets');

      assert.deepStrictEqual(queue, {
        pausedBy: [101],
        status: 'paused',
      });
    });
  });
});
