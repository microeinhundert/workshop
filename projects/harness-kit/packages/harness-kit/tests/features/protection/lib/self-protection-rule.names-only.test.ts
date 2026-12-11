import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, type Outcome, outcomeOf, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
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

      const answers = yield* outcomesOf(commands);

      assert.deepStrictEqual(answers, Array.replicate<Outcome>('allow', commands.length));
    });
  });

  it.effect('still refuses a real write to the configuration: a redirection, tee, cp, mv and sed -i', () => {
    return Effect.gen(function* () {
      const commands = ['echo {} > harness.config.json', 'echo {} | tee harness.config.json', 'cp notes.md harness.config.json', 'mv notes.md harness.config.json', "sed -i 's/a/b/' harness.config.json"];

      const answers = yield* outcomesOf(commands);

      assert.deepStrictEqual(answers, Array.replicate<Outcome>('refuse', commands.length));
    });
  });

  it.effect('lets interpreter code through that names another file whose name or path holds a protected name: a longer name, another folder, another extension', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'tools/edit.py': "text = open('notes.md').read()\nopen('notes.md', 'w').write(text.replace('fixtures/harness.config.json', 'x'))\n",
      });

      const list = yield* projectPolicies(project);

      const commands = [
        'python3 tools/edit.py',
        `python3 -c "print('my-harness.config.json')"`,
        `python3 -c "print('harness.config.json.bak')"`,
        `python3 -c "print('fixtures/harness.config.json')"`,
        `python3 -c "print('/elsewhere/harness.config.json')"`,
        `node -e "console.log('docs.claude/settings.json')"`,
        `node -e "console.log('.claude/settings.json.example')"`,
        `node -e "console.log('webhooks/hooks.json')"`,
        `node -e "console.log('bare.git/harness-kit-notes')"`,
      ];

      const answers = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(answers, Array.replicate<Outcome>('allow', commands.length));
    });
  });

  it.effect('still refuses interpreter code that names a protected file where it may be the file: bare, from the project, absolute, behind a relative step, or appended to a built folder', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        `python3 -c "print('harness.config.json')"`,
        `python3 -c "print('./harness.config.json')"`,
        `python3 -c "print('tools/../harness.config.json')"`,
        `python3 -c "print('${project.root}/harness.config.json')"`,
        `python3 -c "import os; print(os.getcwd() + '/harness.config.json')"`,
        `python3 -c "print(f'{root}/harness.config.json')"`,
        `node -e "console.log('docs/.claude/settings.json')"`,
        `node -e "console.log('plugin/hooks/hooks.json')"`,
        `node -e "console.log('.git/harness-kit/state')"`,
      ];

      const answers = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(answers, Array.replicate<Outcome>('refuse', commands.length));
    });
  });

  it.effect('reads a mention at the very start of the code, with nothing before it: refused where it may be the place, let through where a name goes on after it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'config-backup.py': 'harness.config.json.bak\n',
        'config.py': 'harness.config.json\n',
        'settings-example.mjs': '.claude/settings.json.example\n',
        'settings.mjs': '.claude/settings.json\n',
      });

      const list = yield* projectPolicies(project);
      const commands = ['python3 config.py', 'node settings.mjs', 'python3 config-backup.py', 'node settings-example.mjs'];

      const answers = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(answers, ['refuse', 'refuse', 'allow', 'allow']);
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
