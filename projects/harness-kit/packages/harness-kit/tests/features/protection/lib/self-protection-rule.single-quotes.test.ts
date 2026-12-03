import { assert, layer } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, type Outcome, outcomeOf, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * How the built-in Policies answer each command run in the given folder of a stand-in project, in order.
 */
const outcomesOf = Effect.fnUntraced(function* (folder: string, commands: readonly string[]) {
  const project = yield* protectedProject(EMPTY_CONFIG);
  const list = yield* projectPolicies(project);

  return yield* Effect.forEach(
    commands,
    (command) => {
      return outcomeOf(list, bashIn(String.concat(project.root, folder), command));
    },
    {
      concurrency: 1,
    },
  );
});

layer(SESSION_STATE_LAYER)('self-protection over single-quoted text', (it) => {
  it.effect('lets an in-place edit of a package file through when its single-quoted script holds $NAME$ or $(…) text', () => {
    return Effect.gen(function* () {
      const commands = ["sed -i 's/x/$TURBO_ROOT$/' turbo.json", "sed -i 's/x/$(harness.config.json)/' turbo.json", `sed -i 's/x/\${HARNESS}/' turbo.json`, `bash -c "sed -i 's/x/\\$TURBO_ROOT\\$/' turbo.json"`, "perl -pi -e 's/x/$ENV{HARNESS}/' turbo.json"];

      const outcomes = yield* outcomesOf('/projects/harness-kit/apps/docs', commands);

      assert.deepStrictEqual(outcomes, Array.replicate<Outcome>('allow', commands.length));
    });
  });

  it.effect('still asks about the same text when a word of the line expands it', () => {
    return Effect.gen(function* () {
      const commands = ["echo '$d/.claude/settings.json'; tee $d/.claude/settings.json", "sed -i 's/x/$d/' $d", "d=a; echo '$d'; sed -i 's/x/y/' $e"];

      const outcomes = yield* outcomesOf('', commands);

      assert.deepStrictEqual(outcomes, ['refuse', 'ask', 'ask']);
    });
  });

  it.effect('refuses a write whose expanded target names a guarded file, naming the construct and the file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, 'echo {} > "$(echo .claude)/settings.json"'));

      assert.include(answer, 'an expansion or command substitution builds (echo .claude/settings.json)');
      assert.include(answer, 'its text names `.claude/settings`');
    });
  });
});
