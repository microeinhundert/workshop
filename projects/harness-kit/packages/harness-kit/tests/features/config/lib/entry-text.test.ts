import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { answerTo, bashIn, editIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with one `self-protection` entry that carries the given entry-level fields.
 */
const selfProtection = (fields: { readonly [Field in string]: string }) => {
  return {
    policies: [
      {
        id: 'self-protection',
        use: 'self-protection',
        ...fields,
      },
    ],
  };
};

layer(SESSION_STATE_LAYER)('the text an entry gives its refusals', (it) => {
  it.effect("an entry's hint replaces the fix and keeps the kit's reason, with the Bash call's command filled in", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        selfProtection({
          hint: 'Ask in #platform before running `{command}`.',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, 'echo {} > .claude/settings.json'));

      assert.include(answer, 'would write');
      assert.include(answer, 'Fix: Ask in #platform before running `echo {} > .claude/settings.json`.');
      assert.notInclude(answer, 'hand the change to the person');
    });
  });

  it.effect("an edit's file fills {path}, and the branch the working copy is on fills {branch}", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        selfProtection({
          hint: 'Do not edit {path} on {branch}.',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, editIn(project.root, 'Write', `${project.root}/.claude/settings.json`));

      assert.include(answer, `Fix: Do not edit ${project.root}/.claude/settings.json on main.`);
    });
  });

  it.effect('a ruleDoc is named after the fix, with or without a hint', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        selfProtection({
          ruleDoc: 'docs/harness.md',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, 'echo {} > .claude/settings.json'));

      assert.include(answer, 'hand the change to the person running the session');
      assert.include(answer, 'See docs/harness.md.');
    });
  });

  it.effect("a Policy's own hint option wins over the entry's hint for its case, and the entry's hint covers the rest", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            hint: 'Entry-level fix.',
            id: 'protected-paths',
            options: {
              hint: 'Policy-level fix.',
              paths: ['secrets/**'],
            },
            use: 'protected-paths',
          },
          {
            hint: 'Entry-level fix for hook bypasses.',
            id: 'hook-bypass',
            use: 'hook-bypass',
          },
        ],
      });

      const list = yield* projectPolicies(project);
      const own = yield* answerTo(list, bashIn(project.root, 'echo x > secrets/key.txt'));
      const other = yield* answerTo(list, bashIn(project.root, 'git commit --no-verify -m x'));

      assert.include(own, 'Fix: Policy-level fix.');
      assert.notInclude(own, 'Entry-level fix.');
      assert.include(other, 'Fix: Entry-level fix for hook bypasses.');
    });
  });

  it.effect('a hint with a placeholder no Policy fills fails the configuration, naming it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        selfProtection({
          hint: 'Run {nothing} first.',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, editIn(project.root, 'Write', `${project.root}/notes.txt`));

      assert.include(answer, 'the hint of self-protection names {nothing}');
    });
  });
});
