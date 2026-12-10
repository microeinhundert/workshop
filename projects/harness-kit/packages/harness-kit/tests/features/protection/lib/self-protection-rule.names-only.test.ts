import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, type Outcome, outcomeOf, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * How the built-in Policies answer each command run in the project's folder, in order.
 */
const outcomesOf = Effect.fnUntraced(function* (commands: readonly string[]) {
  const project = yield* protectedProject(EMPTY_CONFIG);
  const list = yield* projectPolicies(project);

  return yield* Effect.forEach(
    commands,
    (command) => {
      return outcomeOf(list, bashIn(project.root, command));
    },
    {
      concurrency: 1,
    },
  );
});

layer(SESSION_STATE_LAYER)('self-protection over commands that only name the harness configuration', (it) => {
  it.effect('lets text that names the configuration through where it is data: a heredoc into another file, an issue body, a commit message, an echo, an in-place edit of another file', () => {
    return Effect.gen(function* () {
      const commands = [
        "cat <<'EOF' > notes.md\nsee harness.config.json\nEOF",
        "gh issue create --body-file - <<'EOF'\nsee harness.config.json\nEOF",
        'gh api repos/owner/repo/issues -f body="see harness.config.json"',
        "git commit -F - <<'EOF'\nedit harness.config.json docs\nEOF",
        'echo "see harness.config.json" > notes.md',
        "sed -i 's/a/harness.config.json/' notes.md",
      ];

      const outcomes = yield* outcomesOf(commands);

      assert.deepStrictEqual(outcomes, Array.replicate<Outcome>('allow', commands.length));
    });
  });

  it.effect('still refuses a real write to the configuration: a redirection, tee, cp, mv and sed -i', () => {
    return Effect.gen(function* () {
      const commands = ['echo {} > harness.config.json', 'echo {} | tee harness.config.json', 'cp notes.md harness.config.json', 'mv notes.md harness.config.json', "sed -i 's/a/b/' harness.config.json"];

      const outcomes = yield* outcomesOf(commands);

      assert.deepStrictEqual(outcomes, Array.replicate<Outcome>('refuse', commands.length));
    });
  });

  it.effect('refuses an interpreter run on code that only names it, and says that the name alone is the cause and that Edit or Write passes', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, "python3 - <<'EOF'\nprint('harness.config.json')\nEOF"));

      assert.include(text, 'refused for naming it, even in a string or a comment, whether or not the code writes there');
      assert.include(text, 'make that change with the Edit or Write tool');
    });
  });
});
