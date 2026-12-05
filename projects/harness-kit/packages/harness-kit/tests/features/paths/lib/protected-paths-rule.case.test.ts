import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { HostPlatform } from '#src/shared/model/case-folding.ts';
import { outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose globs name files by their case: a prefix, an extension and a folder.
 */
const CASE_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['.env*', '**/*.pem', 'Secrets/**'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * Writes and interpreter code that name the protected files in another case.
 */
const COMMANDS = ['echo x > .ENV', 'echo x > certs/SERVER.Pem', 'echo x > secrets/token', `python3 -c "open('.Env.local', 'w')"`, `python3 -c "open('certs/x.PEM')"`, `python3 -c "open('SECRETS/t')"`];

/**
 * What the Policy decides for each command, all refused or all let through as the given outcome.
 */
const all = (outcome: 'allow' | 'refuse') => {
  return Array.replicate(outcome, COMMANDS.length);
};

/**
 * What the Policy decides for the commands on the given platform.
 */
const decided = Effect.fnUntraced(function* (platform: string) {
  const project = yield* protectedProject(CASE_CONFIG);
  const list = yield* projectPolicies(project);

  return yield* outcomes(list, project.root, COMMANDS).pipe(Effect.provideService(HostPlatform, platform));
});

layer(SESSION_STATE_LAYER)('protected-paths on file systems that ignore case', (it) => {
  it.effect('refuses writes and interpreter code that name a protected file in another case on darwin and win32', () => {
    return Effect.gen(function* () {
      const onDarwin = yield* decided('darwin');
      const onWindows = yield* decided('win32');

      assert.deepStrictEqual(onDarwin, all('refuse'));
      assert.deepStrictEqual(onWindows, all('refuse'));
    });
  });

  it.effect('matches case-sensitively on linux, as its file systems do', () => {
    return Effect.gen(function* () {
      const onLinux = yield* decided('linux');

      assert.deepStrictEqual(onLinux, all('allow'));
    });
  });
});
