import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';
import { CliError } from 'effect/cli';
import { ChildProcessSpawner } from 'effect/process';

import { verifyToolchain } from '#src/shared/api/xcode-toolchain.ts';
import { failingTool, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * What `xcodebuild` prints while the Xcode license is not accepted.
 */
const LICENSE_PENDING = "You have not agreed to the Xcode license agreements. Please run 'sudo xcodebuild -license' from within a Terminal window.";

/**
 * What `xcrun` prints where Xcode 26 has no Metal toolchain component.
 */
const TOOLCHAIN_MISSING = "error: cannot execute tool 'metal' due to missing Metal Toolchain; use: xcodebuild -downloadComponent MetalToolchain";

layer(NodeServices.layer)('Checking Xcode', (it) => {
  it.effect('passes once Xcode builds and its Metal toolchain runs, asking xcodebuild and then xcrun', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(verifyToolchain);

      assertSuccess(result, undefined);

      assert.deepStrictEqual(
        Array.map(processes, ({ line }) => {
          return line;
        }),
        ['xcodebuild -license check', 'xcrun --sdk macosx metal --version'],
      );
    });
  });

  it.effect('fails with XcodeUnusable, quoting xcodebuild and naming the fix, while the license is not accepted', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(verifyToolchain, failingTool('xcodebuild', LICENSE_PENDING));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'XcodeUnusable');
      assert.include(failure[CliError.userMessage], LICENSE_PENDING);
      assert.include(failure[CliError.userMessage], '`sudo xcodebuild -license`');
      assert.lengthOf(processes, 1);
    });
  });

  it.effect('fails with MetalToolchainMissing, naming the download, where the Metal toolchain does not run', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(verifyToolchain, failingTool('xcrun', TOOLCHAIN_MISSING));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'MetalToolchainMissing');
      assert.include(failure[CliError.userMessage], TOOLCHAIN_MISSING);
      assert.include(failure[CliError.userMessage], '`xcodebuild -downloadComponent metalToolchain`');
    });
  });

  it.effect('fails with XcodeUnusable, naming why, where xcodebuild cannot be started at all', () => {
    return Effect.gen(function* () {
      const failure = yield* verifyToolchain.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      assert.strictEqual(failure._tag, 'XcodeUnusable');
      assert.include(failure.message, 'xcodebuild did not run: ');
      assert.include(failure.message, 'NotFound');
    });
  });
});
