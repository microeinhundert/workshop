import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, projectPolicies, protectedProject, questionTo } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection names the construct it could not read', (it) => {
  it.effect('names the substitution that builds a refused target', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'cp a.txt "$(git rev-parse --git-dir)/harness-kit/notes.mdx"'));

      assert.include(answer, 'cannot resolve (`$(git rev-parse --git-dir)`)');
    });
  });

  it.effect('names the unquoted parentheses in a refusal of a command the parser could not read', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'cp "$f" $(git rev-parse --git-dir)/harness-kit/(guides)/notes.mdx'));

      assert.include(answer, 'could not read `(`');
    });
  });

  it.effect('names the parentheses and the variable it could not resolve in its question', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const asked = yield* questionTo(list, bashIn(project.root, 'cp "$f" docs/(guides)/other.mdx'));
      const question = Option.getOrThrow(asked);

      assert.include(question, 'could not read `(`');
      assert.include(question, '`$f`');
    });
  });
});
