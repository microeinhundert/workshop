import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Console, Duration, Effect, FileSystem, Number, Option, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { BrowsersFolder } from '#src/features/browser/api/browsers-folder.ts';
import { E2E_FLOWS, type E2eFlow, e2eSpec } from '#src/features/e2e/model/e2e-flows.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What `e2e` is started with: the dev server's port.
 */
interface E2eCommandOptions {
  readonly flow: readonly string[];
  readonly output: Option.Option<string>;
  readonly port: Option.Option<number>;
}

/**
 * The Playwright arguments of a run that keeps its output: a trace of every test that fails, next to its screenshot.
 */
const KEPT_OUTPUT_ARGS = ['--trace', 'retain-on-failure'];

/**
 * Where and how a flow is walked: the folder of the run's output, whether it is kept, and the dev server's port.
 */
interface WalkOptions {
  readonly kept: boolean;
  readonly outputs: string;
  readonly port: Option.Option<number>;
}

/**
 * How long a flow took, to a tenth of a second, as `Duration.format` prints it.
 */
const flowTime = (elapsed: Duration.Duration) => {
  return elapsed.pipe(Duration.toSeconds, Number.round(1), Duration.seconds, Duration.format);
};

/**
 * Walks one flow on a Site of its own, printing its name as it starts and, once it ends, whether it passed and how long
 * it took; returns why it failed, none when it passed.
 */
const walkFlow = Effect.fnUntraced(function* (flow: E2eFlow, { kept, outputs, port }: WalkOptions) {
  const path = yield* Path.Path;
  const siteSpecs = yield* SiteSpecs;
  const output = path.join(outputs, flow.name);

  yield* Console.log(`Walking: ${flow.name}`);

  const [elapsed, outcome] = yield* Effect.timed(
    siteSpecs.run(flow, port, {
      args: kept ? KEPT_OUTPUT_ARGS : [],
      output,
      spec: e2eSpec(flow),
    }),
  );

  const failure = Option.map(outcome.failure, (reason) => {
    return `${flow.name}: ${reason}`;
  });

  yield* Console.log(`${Option.isNone(failure) ? 'Passed' : 'Failed'}: ${flow.name} in ${flowTime(elapsed)}`);

  if (kept && Option.isSome(failure)) {
    yield* Console.log(`Trace, screenshot and video of ${flow.name}: ${output}`);
  }

  return failure;
});

/**
 * The flows named by `--flow`, or every flow when none is named; fails when a name is no flow.
 */
const selectedFlows = (names: readonly string[]) => {
  const flowNames = Array.map(E2E_FLOWS, (flow) => {
    return flow.name;
  });

  const unknown = Array.difference(names, flowNames);

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return Effect.fail(
      ToolFailed.make({
        message: `No such critical flow: ${Array.join(unknown, ', ')}.`,
        output: `The flows are ${Array.join(flowNames, ', ')}.`,
      }),
    );
  }

  return Effect.succeed(
    Array.isReadonlyArrayEmpty(names)
      ? E2E_FLOWS
      : Array.filter(E2E_FLOWS, (flow) => {
          return Array.contains(names, flow.name);
        }),
  );
};

/**
 * Where the run writes its output: the folder `--output` names, made when it is missing, or a temporary folder that
 * goes with the run.
 */
const outputFolder = Effect.fnUntraced(function* (output: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (Option.isNone(output)) {
    return yield* fileSystem.makeTempDirectoryScoped();
  }

  const folder = path.resolve(output.value);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  return folder;
});

/**
 * Walks every critical flow of the Site, or the ones `--flow` names, one after the other, once the ffmpeg build that
 * records them is there, and fails with every flow that did not pass.
 */
const e2e = Effect.fn('e2e')(
  function* ({ flow, output, port }: E2eCommandOptions) {
    const flows = yield* selectedFlows(flow);
    const outputs = yield* outputFolder(output);

    const failures = yield* Effect.forEach(
      flows,
      (selected) => {
        return walkFlow(selected, {
          kept: Option.isSome(output),
          outputs,
          port,
        });
      },
      {
        concurrency: 1,
      },
    );

    const failed = Array.getSomes(failures);

    if (Array.isReadonlyArrayNonEmpty(failed)) {
      return yield* ToolFailed.make({
        message: 'A critical flow of the Site does not work:',
        output: Array.join(failed, '\n\n'),
      });
    }

    return yield* Console.log(`All ${flows.length} critical flows work.`);
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError'], commandFailed('e2e')),
);

/**
 * `e2e`: the Site's critical flows, each walked end to end in a browser on a Site of its own.
 */
export const e2eCommand = Command.make(
  'e2e',
  {
    flow: Flag.String('flow').pipe(Flag.withDescription('Walk only this flow; repeat the flag for several (default: every flow)'), Flag.atLeast(0)),
    output: Flag.String('output').pipe(Flag.withDescription("Keep each flow's trace, screenshot and video in this folder, one subfolder per flow (default: a temporary folder that is deleted)"), Flag.optional),
    port: portFlag,
  },
  e2e,
).pipe(Command.withDescription('Walk every critical flow of the Site end to end in a browser'), Command.provide(BrowsersFolder.layerNoDeps), Command.provide(standInServerLayer));
