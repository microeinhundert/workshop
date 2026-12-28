import { PROCESS_GRACE, runTool, ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, pipe } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long one of Storybook's tools may take: it reads the stories of every contributor anew.
 */
const TOOL_DEADLINE = Duration.minutes(2);

/**
 * What a tool is asked, in the words of its command line (`npx storybook tools <toolset> <tool>`).
 */
interface ToolCall {
  /**
   * The folder whose `.storybook/` it is asked about.
   */
  readonly host: string;
  /**
   * What it is asked for, as JSON.
   */
  readonly input: string;
  /**
   * Which Storybook at work it goes to, by its port, for a tool that needs one.
   */
  readonly port?: string;
  readonly tool: readonly [toolset: string, tool: string];
}

/**
 * Asks one of Storybook's own tools, with nothing sent, and gives what it prints as JSON.
 */
export const askStorybook = Effect.fn('askStorybook')(function* ({ host, input, port, tool }: ToolCall) {
  const target = pipe(
    Array.fromNullishOr(port),
    Array.flatMap((named) => {
      return ['--port', named];
    }),
  );

  const { exitCode, output, stdout } = yield* runTool(
    'storybook tools',
    ChildProcess.make('storybook', ['tools', ...target, ...tool, '--json', '--input', input], {
      cwd: host,
      env: {
        STORYBOOK_DISABLE_TELEMETRY: '1',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    TOOL_DEADLINE,
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `storybook tools ${Array.join(tool, ' ')} ended with exit code ${exitCode}.`,
      output,
    });
  }

  return stdout;
});
