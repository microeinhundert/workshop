import { assert, layer } from '@effect/vitest';
import { inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('the time lint-on-stop takes', (it) => {
  it.effect(
    'a linter is judged when it exits, though a program it started still holds its output open',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: '**/*.ts',
                run: ['first'],
              },
              {
                glob: '**/*.ts',
                run: ['second'],
              },
            ],
          }),
        );

        // The spawner ends the process group of a program that fails, so the second one's child
        // is in its own, as a daemon is (`set -m`). It runs in bash, since the `sh` of Linux may
        // be dash, whose `set -m` prints a warning and does nothing else without a terminal.
        yield* writeProgram(project, 'first', '#!/bin/sh\n/bin/sleep 25 &\nexit 0\n');
        yield* writeProgram(project, 'second', "#!/bin/bash\nset -m\n/bin/sleep 25 &\necho 'a finding'\nexit 1\n");
        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const { blocked } = yield* lintStop(project).pipe(inRealTime('the stop', Duration.seconds(15)));

        assert.match(blocked, /^`second` failed \(exit 1\)\. Fix these issues:\n\na finding\n\nThe full/u);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
