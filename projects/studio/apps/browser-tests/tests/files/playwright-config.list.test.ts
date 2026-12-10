import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { SITE_ORIGIN_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/features/browser/model/spec-environment.ts';

layer(NodeServices.layer)('The Playwright configuration', (it) => {
  it.effect(
    'lists the specs with none of the CLI’s variables set, so a listing needs no running Site',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const listed = yield* runProcess(
          ChildProcess.make('npx', ['playwright', 'test', '--list'], {
            cwd: path.resolve(import.meta.dirname, '..', '..'),
            env: {
              [SITE_ORIGIN_VARIABLE]: undefined,
              [SPEC_OUTPUT_VARIABLE]: undefined,
            },
            extendEnv: true,
            forceKillAfter: Duration.seconds(1),
            stdin: 'ignore',
          }),
        );

        assert.strictEqual(listed.exitCode, 0, listed.stderr);
        assert.match(listed.stdout, /Total: \d+ tests? in \d+ files?/u);
      });
    },
    60_000,
  );
});
