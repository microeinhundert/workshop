import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { HostPlatform } from '#src/shared/model/case-folding.ts';
import { outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that protects the environment files.
 */
const ROOT_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['.env*'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The folder with its first segment in upper case: one segment written in another case.
 */
const mixed = (root: string) => {
  return pipe(root, String.slice(0, 2), String.toUpperCase, String.concat(pipe(root, String.slice(2))));
};

/**
 * What the Policy decides for writes to the protected file through the project's folder written in other cases.
 */
const decided = Effect.fnUntraced(function* (platform: string) {
  const project = yield* protectedProject(ROOT_CONFIG);
  const list = yield* projectPolicies(project);

  const commands = Array.map([String.toUpperCase(project.root), mixed(project.root)], (folder) => {
    return pipe('echo x > ', String.concat(folder), String.concat('/.env'));
  });

  return yield* outcomes(list, project.root, commands).pipe(Effect.provideService(HostPlatform, platform));
});

layer(SESSION_STATE_LAYER)('protected-paths with the project folder written in another case', (it) => {
  it.effect('refuses a write through the folder in another case on darwin and win32', () => {
    return Effect.gen(function* () {
      const onDarwin = yield* decided('darwin');
      const onWindows = yield* decided('win32');

      assert.deepStrictEqual(onDarwin, ['refuse', 'refuse']);
      assert.deepStrictEqual(onWindows, ['refuse', 'refuse']);
    });
  });

  it.effect('lets it through on linux, where that is another folder', () => {
    return Effect.gen(function* () {
      const onLinux = yield* decided('linux');

      assert.deepStrictEqual(onLinux, ['allow', 'allow']);
    });
  });
});
