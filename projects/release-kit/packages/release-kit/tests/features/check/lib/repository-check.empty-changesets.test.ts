import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit } from 'effect';

import { checkedFiles, checkedPullRequest, checkIn, EMPTY_CHANGESET, laterCommit, messageOf, pullRequest } from '#tests/helpers/checked-repository.ts';

layer(NodeServices.layer)('Repository check of empty changesets', (it) => {
  it.effect('passes a change an empty changeset covers', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('passes a change an empty changeset added in a later commit covers', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      yield* laterCommit(pull, {
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
      });

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('passes a change an empty changeset not yet committed covers', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      yield* writeFiles(pull.root, {
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
      }).pipe(Effect.orDie);

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('names a target changed after the commit that added an empty changeset', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      yield* laterCommit(pull, {
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(pull);
      const message = messageOf(exit);

      assert.include(message, '1 problem(s)');
      assert.include(message, '`@acme/widgets` of the Project `widgets` changed with no changeset covering it (packages/widgets/src/index.ts)');
    });
  });

  it.effect('names a changed target where the only empty changeset was pending before the base', () => {
    return Effect.gen(function* () {
      const base = yield* checkedFiles({
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
      });

      const pull = yield* pullRequest(base, {
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      const exit = yield* checkIn(pull);
      const message = messageOf(exit);

      assert.include(message, '`@acme/gadgets` of the Project `gadgets` changed with no changeset covering it (packages/gadgets/src/index.ts)');
    });
  });
});
