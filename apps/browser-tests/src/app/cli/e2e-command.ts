import { Array, Console, Effect, FileSystem, Option, Path } from 'effect';
import { Command } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { E2E_FLOWS, type E2eFlow, e2eSpec } from '#src/features/e2e/model/e2e-flows.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failed.ts';

/**
 * What `e2e` is started with: the dev server's port.
 */
interface E2eCommandOptions {
  readonly port: number;
}

/**
 * Walks one flow on a Site of its own, prints whether it passed and returns why it failed, none when it passed.
 */
const walkFlow = Effect.fnUntraced(function* (flow: E2eFlow, outputs: string, port: number) {
  const path = yield* Path.Path;
  const siteSpecs = yield* SiteSpecs;

  const outcome = yield* siteSpecs.run(flow, port, {
    output: path.join(outputs, flow.name),
    spec: e2eSpec(flow),
  });

  const failure = Option.map(outcome.failure, (reason) => {
    return `${flow.name}: ${reason}`;
  });

  yield* Console.log(`${Option.isNone(failure) ? 'Passed' : 'Failed'}: ${flow.name}`);

  return failure;
});

/**
 * Walks every critical flow of the Site, one after the other, once the ffmpeg build that records them is there, and fails with every flow that did not pass.
 */
const e2e = Effect.fn('e2e')(
  function* ({ port }: E2eCommandOptions) {
    yield* requireFfmpegBuild;

    const fileSystem = yield* FileSystem.FileSystem;
    const outputs = yield* fileSystem.makeTempDirectoryScoped();

    const failures = yield* Effect.forEach(
      E2E_FLOWS,
      (flow) => {
        return walkFlow(flow, outputs, port);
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

    return yield* Console.log(`All ${E2E_FLOWS.length} critical flows work.`);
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
    port: portFlag,
  },
  e2e,
).pipe(Command.withDescription('Walk every critical flow of the Site end to end in a browser'), Command.provide(standInServerLayer));
