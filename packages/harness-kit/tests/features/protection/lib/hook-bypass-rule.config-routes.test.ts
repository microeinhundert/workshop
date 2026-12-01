import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The Policies of a stand-in project with the default configuration, and its root.
 */
const defaultPolicies = Effect.fnUntraced(function* () {
  const project = yield* protectedProject(EMPTY_CONFIG, {});
  const list = yield* projectPolicies(project, {});

  return {
    list,
    root: project.root,
  };
});

layer(SESSION_STATE_LAYER)('hook-bypass config routes', (it) => {
  it.effect('refuses git config with -f, --file, --blob, --type and --comment before core.hooksPath in a line that commits', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* defaultPolicies();

      const commands = [
        "git config -f .git/config core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --file .git/config core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --file=.git/config core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --blob HEAD:cfg core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --type path core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --type=path --local core.hooksPath /dev/null && git commit -m 'wip'",
        "git config --comment 'off' core.hooksPath /dev/null && git commit -m 'wip'",
        "git config set -f .git/config core.hooksPath /dev/null && git commit -m 'wip'",
      ];

      const refused = yield* refusals(list, root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('lets git config with -f read or unset core.hooksPath in a line that commits through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* defaultPolicies();
      const commands = ["git config -f .git/config --get core.hooksPath && git commit -m 'wip'", "git config --file .git/config --unset core.hooksPath && git commit -m 'wip'", "git config --type path core.editor vim && git commit -m 'wip'"];

      const refused = yield* refusals(list, root, commands);

      assert.deepStrictEqual(refused, Array.replicate(false, commands.length));
    });
  });

  it.effect('refuses GIT_CONFIG_KEY_<n>=core.hooksPath and GIT_CONFIG_PARAMETERS naming it on a hook run, and lets other keys through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* defaultPolicies();

      const commands = [
        "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m 'wip'",
        'GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_1=core.HOOKSPATH GIT_CONFIG_VALUE_1=x git push',
        "GIT_CONFIG_PARAMETERS=\"'core.hooksPath'='/dev/null'\" git commit -m 'wip'",
        "env GIT_CONFIG_PARAMETERS=\"'core.hookspath=x'\" git merge feature",
        "export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=x && git commit -m 'wip'",
      ];

      const passed = ["GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=user.name GIT_CONFIG_VALUE_0=A git commit -m 'wip'", 'GIT_CONFIG_KEY_0=core.hooksPath git status', "GIT_CONFIG_PARAMETERS=\"'core.pager'='cat'\" git commit -m 'wip'"];

      const refused = yield* refusals(list, root, commands);
      const allowed = yield* refusals(list, root, passed);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.deepStrictEqual(allowed, Array.replicate(false, passed.length));
    });
  });
});
