import { Array, Effect, FileSystem, Function, Number, Option, Path, pipe, Record, Ref, Result, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * What a run of the Generator does to a file it names as {@link REMOVED}: removes it from `Content/`.
 */
export const REMOVED: unique symbol = Symbol('REMOVED');

/**
 * The files one run of the Generator saves, by their path under `Content/` and their text, and those it removes
 * ({@link REMOVED}).
 */
export type GeneratedContent = { readonly [File in string]: string | typeof REMOVED };

/**
 * The switch that runs the Generator's commandlet, which tells a run of the Generator from the engine's other runs.
 */
export const GENERATOR_SWITCH = '-run=PerihelionGenerate';

/**
 * The switch that names the file a run of the Generator lists the files it saved in.
 */
const SAVED_LIST_SWITCH = '-SavedList=';

/**
 * The `Content/` folder beside the project a run of the Generator names first, none for another command.
 */
const generatorContentOf = (command: ChildProcess.Command, path: Path.Path) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return Option.none<string>();
  }

  const args = Array.map(command.args, globalThis.String);

  return pipe(
    Array.head(args),
    Option.filter(Function.constant(Array.contains(args, GENERATOR_SWITCH))),
    Option.map((project) => {
      return path.join(path.dirname(project), 'Content');
    }),
  );
};

/**
 * The file a run of the Generator lists the files it saved in, as its `-SavedList=` names it; none where the run names
 * none.
 */
const savedListOf = (command: ChildProcess.Command) => {
  if (!ChildProcess.isStandardCommand(command)) {
    return Option.none<string>();
  }

  return pipe(Array.map(command.args, globalThis.String), Array.findFirst(String.startsWith(SAVED_LIST_SWITCH)), Option.map(String.slice(SAVED_LIST_SWITCH.length)));
};

/**
 * Lists the files one run saved, as the Generator does: by their paths below `Content/`, sorted, one on each line; a
 * file the run removes is not among them.
 */
const listSaved = Effect.fnUntraced(function* (list: string, files: GeneratedContent) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const saved = pipe(
    Record.toEntries(files),
    Array.filterMap(([file, text]) => {
      if (text === REMOVED) {
        return Result.failVoid;
      }

      return Result.succeed(file);
    }),
    Array.sort(String.Order),
  );

  yield* fileSystem.makeDirectory(path.dirname(list), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(list, Array.join(Array.map(saved, String.concat('\n')), ''));
});

/**
 * Saves one run's files into a Content folder, over what is there, making each file's folder first, and removes the
 * files it names as {@link REMOVED}.
 */
const saveContent = Effect.fnUntraced(function* (content: string, files: GeneratedContent) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(files),
    Effect.fnUntraced(function* ([file, text]) {
      if (text === REMOVED) {
        return yield* fileSystem.remove(path.join(content, file));
      }

      yield* fileSystem.makeDirectory(path.dirname(path.join(content, file)), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(content, file), text);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Runs an effect whose runs of the Generator save files into `Content/` beside their project before they start, as the
 * Generator does before it ends: the n-th run the n-th set of files given, over what an earlier run saved, and the last
 * set every later run; for an effect run under `withScriptedProcesses`.
 */
export const withGeneratedContent = (runs: readonly [GeneratedContent, ...GeneratedContent[]]) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const generated = yield* Ref.make(0);

    return yield* Effect.updateService(effect, ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
      return ChildProcessSpawner.make(
        Effect.fnUntraced(function* (command) {
          const content = generatorContentOf(command, path);

          if (Option.isSome(content)) {
            const index = yield* Ref.getAndUpdate(generated, Number.increment);
            const files = Option.getOrElse(Array.get(runs, index), Function.constant(Array.lastNonEmpty(runs)));

            yield* saveContent(content.value, files).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));

            const list = savedListOf(command);

            if (Option.isSome(list)) {
              yield* listSaved(list.value, files).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));
            }
          }

          return yield* spawner.spawn(command);
        }),
      );
    });
  });
};
