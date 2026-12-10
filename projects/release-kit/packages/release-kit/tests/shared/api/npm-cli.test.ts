import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { HANGING, type ProcessAnswer, signalled } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Effect, Exit, Function, Schema } from 'effect';

import type { Npm } from '#src/shared/api/npm.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import { emptyRegistry, overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

/**
 * Moves `latest` of `@acme/widgets`, an npm command.
 */
const moveLatest = (npm: (typeof Npm)['Service']) => {
  return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
};

/**
 * The failure of a dist-tag move whose `npm dist-tag` ends as the answer says.
 */
const moveFailure = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const run = yield* overScriptedNpm(withNpmVersion(Function.constant(answer)), emptyRegistry(), moveLatest);
  const failure = yield* run.exit.pipe(Exit.findErrorOption, Effect.fromOption);

  assert.isTrue(Schema.is(NpmCommandFailed)(failure));

  return failure;
});

layer(NodeServices.layer)('npm commands that do not run to their end', (it) => {
  it.effect('fails an npm command a signal ended, naming the signal rather than an install', () => {
    return Effect.gen(function* () {
      const failure = yield* moveFailure(signalled('SIGKILL'));

      assert.include(failure.message, 'SIGKILL');
      assert.notInclude(failure.fix, 'Install');
    });
  });

  it.effect('stops an npm command that has not ended after five minutes, naming the rerun rather than an install', () => {
    return Effect.gen(function* () {
      const failure = yield* moveFailure(HANGING);

      assert.include(failure.message, 'had not ended after');
      assert.include(failure.fix, 'Rerun the job');
    });
  });
});
