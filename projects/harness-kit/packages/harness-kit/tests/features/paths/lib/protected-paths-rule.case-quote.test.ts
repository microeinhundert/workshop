import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HostPlatform } from '#src/shared/model/case-folding.ts';
import { answerTo, bashIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose globs are in lower case.
 */
const QUOTE_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['.env*', '**/*.pem'],
      },
      use: 'protected-paths',
    },
  ],
};

layer(SESSION_STATE_LAYER)('protected-paths quoting what the code wrote on file systems that ignore case', (it) => {
  it.effect.each([
    { code: `open('.Env.Local', 'w')`, quoted: '`.Env`' },
    { code: `open('Certs/SERVER.Pem')`, quoted: '`.Pem`' },
  ])('quotes $quoted as written, not in lower case', ({ code, quoted }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(QUOTE_CONFIG);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, `python3 -c "${code}"`)).pipe(Effect.provideService(HostPlatform, 'darwin'));

      assert.include(text, quoted);
    });
  });
});
