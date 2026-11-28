import { Array, Console, Effect, FileSystem, Option, Path } from 'effect';
import { Command } from 'effect/cli';

import { runSpec } from '#src/browser/spec-run.ts';
import { portFlag } from '#src/commands/port-flag.ts';
import { E2E_FLOWS, type E2eFlow, e2eSpec } from '#src/e2e/e2e-flows.ts';
import { onFreshSite } from '#src/run/fresh-site.ts';
import { standInServerLayer } from '#src/site/stand-in-server.ts';
import { commandFailed, ToolFailed } from '#src/tools/tool-failed.ts';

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

  const outcome = yield* onFreshSite(flow, port, (siteOrigin) => {
    return runSpec({
      output: path.join(outputs, flow.name),
      siteOrigin,
      spec: e2eSpec(flow),
    });
  });

  const failure = Option.map(outcome.failure, (reason) => {
    return `${flow.name}: ${reason}`;
  });

  yield* Console.log(`${Option.isNone(failure) ? 'Passed' : 'Failed'}: ${flow.name}`);

  return failure;
});

/**
 * Walks every critical flow of the Site, one after the other, and fails with every flow that did not pass.
 */
const e2e = Effect.fn('e2e')(
  function* ({ port }: E2eCommandOptions) {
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
