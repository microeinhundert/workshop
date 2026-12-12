import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over commands that name a guarded name without writing a guarded place (#1352)', (it) => {
  it.effect('treats a target an expansion builds from a path holding `harness-kit` as it treats one holding any other name', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const named = [
        'rm -rf $W/projects/harness-kit/packages/harness-kit/dist.retired',
        'rm -rf "$W/projects/harness-kit/packages/harness-kit/dist.retired"',
        '> "$L/claude-harness-kit-fix/lint.log"',
        'npm run -s lint --prefix "$W/projects/harness-kit/packages/harness-kit" > "$L/harness-kit-lint.log"',
      ];

      const neutral = ['rm -rf $W/projects/other/packages/other/dist.retired', 'rm -rf "$W/projects/other/packages/other/dist.retired"', '> "$L/claude-other-fix/lint.log"', 'npm run -s lint --prefix "$W/projects/other/packages/other" > "$L/other-lint.log"'];

      const found = yield* outcomes(list, project.root, named);
      const expected = yield* outcomes(list, project.root, neutral);

      // The name alone no longer refuses: a variable target, whatever it is called, is a question (an unresolved
      // write), never a refusal of a place it cannot name.
      assert.notInclude(found, 'refuse');
      assert.deepStrictEqual(found, expected);
    });
  });

  it.effect('lets a redirect or removal through whose literal path holds `harness-kit` folders outside any git dir', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = ['git show HEAD:a.ts > projects/harness-kit/packages/harness-kit/tests/x.ts', 'rm -rf /home/user/wt/projects/harness-kit/packages/harness-kit/dist.retired', 'echo x > /tmp/claude-harness-kit-fix/lint.log'];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('treats a target an expansion builds as naming the kit state only where `git` and `harness-kit` stand as whole names (#1926)', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const named = ['cp "$f" "$W/projects/harness-kit/apps/docs/content/docs/adapters/github.mdx"', 'cp "$f" $W/projects/harness-kit/apps/docs/content/docs/(guides)/github.mdx', 'rm -rf $G/.git/harness-kit-notes', 'rm -rf $G/.gitlab/harness-kit'];

      const neutral = ['cp "$f" "$W/projects/other/apps/docs/content/docs/adapters/other.mdx"', 'cp "$f" $W/projects/other/apps/docs/content/docs/(guides)/other.mdx', 'rm -rf $G/.other/other-notes', 'rm -rf $G/.other/other'];

      const found = yield* outcomes(list, project.root, named);
      const expected = yield* outcomes(list, project.root, neutral);

      assert.notInclude(found, 'refuse');
      assert.deepStrictEqual(found, expected);
    });
  });

  it.effect('still refuses a target an expansion builds toward the kit state in a git dir', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = ['rm -rf $G/.git/harness-kit', 'echo x > "$(git rev-parse --git-dir)/harness-kit/session-1/touches/a"', 'rm -rf $W/.git/worktrees/w/harness-kit'];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('refuses a script that names the configuration file even in a list of files to skip, because it cannot be told from one that writes it', () => {
    return Effect.gen(function* () {
      // The two scripts differ only in what the loop does with the listed name, which only running them shows.
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'skips.py': "SKIP = ['harness.config.json']\nfor name in ['a.txt', 'harness.config.json']:\n    if name in SKIP:\n        continue\n    open(name, 'w').write('x')\n",
        'writes.py': "WRITE = ['harness.config.json']\nfor name in WRITE:\n    open(name, 'w').write('x')\n",
      });

      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, ['python3 skips.py', 'python3 writes.py']);

      assert.deepStrictEqual(found, ['refuse', 'refuse']);
    });
  });
});
