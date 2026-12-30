import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, Function, Match, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { MetalToolchainMissing, XcodeUnusable } from '#src/shared/model/stage-failures.ts';

/**
 * How a check of a tool went: whether it passed, and what the tool printed, in parentheses for a message to quote.
 */
interface ToolCheck {
  readonly passed: boolean;
  readonly printed: string;
}

/**
 * What a tool printed, trimmed and in parentheses, or nothing where it printed nothing.
 */
const printedText = (stdout: string, stderr: string) => {
  const text = String.trim(`${stderr}\n${stdout}`);

  if (String.isEmpty(text)) {
    return '';
  }

  return ` (${text})`;
};

/**
 * Runs a tool to its end with nothing on its standard input: it passes where it exits with
 * 0, and a tool that cannot be started, or that a signal ends, does not pass, naming why.
 */
const checkTool = Effect.fnUntraced(function* (command: string, args: readonly string[]) {
  return yield* runProcess(
    ChildProcess.make(command, args, {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.map((run): ToolCheck => {
      return {
        passed: run.exitCode === ChildProcessSpawner.ExitCode(0),
        printed: printedText(run.stdout, run.stderr),
      };
    }),
    Effect.catch((error): Effect.Effect<ToolCheck> => {
      return Effect.succeed({
        passed: false,
        printed: ` (${command} did not run: ${error.message})`,
      });
    }),
  );
});

/**
 * Checks that the selected Xcode can build and compile shaders: Xcode is installed and selected with its license
 * accepted (`xcodebuild -license check` fails for each), and its Metal toolchain, a component of its own since Xcode
 * 26, runs (`xcrun metal`, the compiler the engine's shader format looks up through `xcrun`). Fails with
 * `XcodeUnusable` or `MetalToolchainMissing`, each naming the fix.
 */
const verifyXcode = Effect.gen(function* () {
  const xcode = yield* checkTool('xcodebuild', ['-license', 'check']);

  if (!xcode.passed) {
    return yield* XcodeUnusable.make({
      message: `Xcode cannot build yet${xcode.printed}: install Xcode 26.1.1 (15.2 to 27.9 work), select it with \`sudo xcode-select -s /Applications/Xcode.app/Contents/Developer\` and accept its license with \`sudo xcodebuild -license\`.`,
    });
  }

  const metal = yield* checkTool('xcrun', ['--sdk', 'macosx', 'metal', '--version']);

  if (!metal.passed) {
    return yield* MetalToolchainMissing.make({
      message: `Xcode's Metal toolchain does not run${metal.printed}: install it with \`xcodebuild -downloadComponent metalToolchain\`.`,
    });
  }
});

/**
 * Checks that this system can build and compile shaders: on a Mac that Xcode can ({@link verifyXcode}), and on
 * Linux nothing, since the engine brings its own clang and its own compiler of shaders.
 */
export const verifyToolchain = Effect.gen(function* () {
  const { name } = yield* HostPlatform;

  yield* Match.value(name).pipe(Match.when('Linux', Function.constant(Effect.void)), Match.when('Mac', Function.constant(verifyXcode)), Match.exhaustive);
});
