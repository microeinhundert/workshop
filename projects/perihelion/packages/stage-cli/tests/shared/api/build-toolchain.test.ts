import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { verifyToolchain } from '#src/shared/api/build-toolchain.ts';
import { LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { MetalToolchainMissing, XcodeUnusable } from '#src/shared/model/stage-failures.ts';
import { onPlatform } from '#tests/helpers/on-platform.ts';
import { failingTool, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';

/**
 * The check on a Mac.
 */
const verifyOnMac = verifyToolchain.pipe(onPlatform(MAC));

/**
 * What `xcodebuild` prints while the Xcode license is not accepted.
 */
const LICENSE_PENDING = "You have not agreed to the Xcode license agreements. Please run 'sudo xcodebuild -license' from within a Terminal window.";

/**
 * What `xcrun` prints where Xcode 26 has no Metal toolchain component.
 */
const TOOLCHAIN_MISSING = "error: cannot execute tool 'metal' due to missing Metal Toolchain; use: xcodebuild -downloadComponent MetalToolchain";

/**
 * The fix `XcodeUnusable` names after what stopped Xcode: the version
 * to install, how to select it and how to accept its license.
 */
const XCODE_FIX = 'install Xcode 26.1.1 (15.2 to 27.9 work), select it with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` and accept its license with `sudo xcodebuild -license`.';

layer(NodeServices.layer)('Checking the toolchain', (it) => {
  it.effect('asks nothing on Linux, where the engine brings its own compilers', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(verifyToolchain.pipe(onPlatform(LINUX)));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(processes, []);
    });
  });

  it.effect('passes once Xcode builds and its Metal toolchain runs, asking xcodebuild and then xcrun', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(verifyOnMac);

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
      const { processes, result } = yield* withScriptedProcesses(verifyOnMac, failingTool('xcodebuild', LICENSE_PENDING));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        XcodeUnusable.make({
          message: `Xcode cannot build yet (${LICENSE_PENDING}): ${XCODE_FIX}`,
        }),
      );
      assert.lengthOf(processes, 1);
    });
  });

  it.effect('fails with MetalToolchainMissing, naming the download, where the Metal toolchain does not run', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(verifyOnMac, failingTool('xcrun', TOOLCHAIN_MISSING));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        MetalToolchainMissing.make({
          message: `Xcode's Metal toolchain does not run (${TOOLCHAIN_MISSING}): install it with \`xcodebuild -downloadComponent metalToolchain\`.`,
        }),
      );
    });
  });

  it.effect('fails with XcodeUnusable, naming why, where xcodebuild cannot be started at all', () => {
    return Effect.gen(function* () {
      const failure = yield* verifyOnMac.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        XcodeUnusable.make({
          message: `Xcode cannot build yet (xcodebuild did not run: NotFound: ChildProcess.spawn): ${XCODE_FIX}`,
        }),
      );
    });
  });
});
