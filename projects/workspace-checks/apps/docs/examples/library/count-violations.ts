import { BUILT_IN_CONSTRUCTORS, configPath, loadConfig, runChecks } from '@microeinhundert/workspace-checks';
import { Array, Console, Effect, Option, Path } from '@microeinhundert/workspace-checks/effect';
import { NodeRuntime, NodeServices } from '@microeinhundert/workspace-checks/effect/platform-node';

/**
 * Prints how many Violations each entry has, in the repository of the working directory.
 */
const countViolations = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = path.resolve('.');

  const file = yield* configPath({
    config: Option.none(),
    root: Option.some(root),
  });

  const config = yield* loadConfig(BUILT_IN_CONSTRUCTORS, file);

  const report = yield* runChecks(config, {
    root,
  });

  const counts = Array.map(report.ran, (id) => {
    const found = Array.filter(report.violations, ({ entry }) => {
      return entry === id;
    });

    return `${id}: ${found.length}`;
  });

  yield* Console.log(Array.join(counts, '\n'));
});

countViolations.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
