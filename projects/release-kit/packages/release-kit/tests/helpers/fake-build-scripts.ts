import { Array, Effect, type FileSystem, Function, Option, type Path, Record, Ref, Struct } from 'effect';

import type { BuildScripts } from '#src/shared/api/build-scripts.ts';
import type { FakeWorld, World } from '#tests/helpers/fake-world.ts';

/**
 * The scripts of a manifest without npm: a script writes the files the world's `scriptOutputs` say of it into the
 * workspace's folder, each text followed by the commit the world is on, and the run is recorded in `scriptRuns`.
 */
export const fakeBuildScripts = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path): BuildScripts['Service'] => {
  /**
   * Writes a file a script makes.
   */
  const writeOutput = Effect.fnUntraced(function* (file: string, text: string) {
    yield* fileSystem.makeDirectory(path.dirname(file), {
      recursive: true,
    });

    yield* fileSystem.writeFileString(file, text);
  }, Effect.orDie);

  return {
    run: Effect.fnUntraced(function* (folder, script) {
      const { commit, scriptOutputs } = yield* Ref.get(world.state);
      const outputs = Option.getOrElse(Record.get(scriptOutputs, script), Function.constant(Record.empty<string, string>()));

      yield* Effect.forEach(
        Record.toEntries(outputs),
        ([file, text]) => {
          return writeOutput(path.join(folder, file), `${text} from ${commit}`);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* Ref.update(world.state, (state): World => {
        return Struct.assign(state, {
          scriptRuns: Array.append(state.scriptRuns, `${path.basename(folder)}: ${script}`),
        });
      });
    }),
  };
};
