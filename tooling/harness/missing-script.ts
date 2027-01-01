// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says.

import { DecisionSchema, type HookInput, type LineCommand, readCommandLine } from '@microeinhundert/harness-kit';
import { Array, Effect, Function, Layer, Option, Path, pipe, Predicate, Record, Struct } from '@microeinhundert/harness-kit/effect';
import { NodeFileSystem, NodePath } from '@microeinhundert/harness-kit/effect/platform-node';

import { ALLOW, commandLine, READ_LIMIT } from './bash-calls.ts';
import { packageFolderFrom, repositoryScripts, scriptsIn } from './npm-manifests.ts';
import { silentRunIn } from './npm-runs.ts';

/**
 * What every line holds that runs a script silently; a line that lacks one of them is not read further. Two patterns,
 * since one that asks for both in turn takes time that grows with the square of the line's length.
 */
const IN_SILENT_RUNS = [/\bnpm\b/u, /\s-{1,2}s/u];

/**
 * Whether a line holds all of {@link IN_SILENT_RUNS}, so that it is worth loading the kit's shell parser for.
 */
const mayRunSilently = (line: string) => {
  return Array.every(IN_SILENT_RUNS, (pattern) => {
    return pattern.test(line);
  });
};

/**
 * A script a command runs silently, and the folder it does so in.
 */
interface PlacedScript {
  readonly folder: string;
  /**
   * Whether an option names the folder, whose own `package.json` npm then
   * reads; it looks for the nearest one from the folder up otherwise.
   */
  readonly isNamed: boolean;
  readonly script: string;
}

/**
 * A word that names a folder: neither empty nor an option.
 */
const NAMED_FOLDER = /^[^-]/u;

/**
 * The folder a word of a command names, seen from the one the command runs in; none for
 * a word that names none, and for a relative one where the command's own folder is none.
 */
const pathFrom = (path: Path.Path, folder: Option.Option<string>, named: string) => {
  if (!NAMED_FOLDER.test(named)) {
    return Option.none<string>();
  }

  if (path.isAbsolute(named)) {
    return Option.some(path.resolve(named));
  }

  return Option.map(folder, (from) => {
    return path.resolve(from, named);
  });
};

/**
 * The script a command runs silently, with the folder; none where the command runs no script so, or does not say where.
 */
const placedScript = (path: Path.Path, command: LineCommand): Option.Option<PlacedScript> => {
  return Option.flatMap(silentRunIn(command), ({ named, script }) => {
    const folder = Option.match(named, {
      onNone: Function.constant(command.folder),
      onSome: (written) => {
        return pathFrom(path, command.folder, written);
      },
    });

    return Option.map(folder, (at) => {
      return {
        folder: at,
        isNamed: Option.isSome(named),
        script,
      };
    });
  });
};

/**
 * The scripts by the folder each is placed in.
 */
const byFolder = (placed: readonly PlacedScript[]) => {
  return pipe(placed, Array.groupBy(Struct.get('folder')), Record.toEntries);
};

/**
 * The scripts whose folder no option names, each placed in the folder
 * of the package it lies in; one that lies in none is left out.
 */
const placedInPackages = Effect.fnUntraced(function* (scripts: readonly PlacedScript[]) {
  const found = yield* Effect.forEach(
    byFolder(scripts),
    ([start, group]) => {
      return Effect.map(
        packageFolderFrom(start),
        Option.map((folder) => {
          return Array.map(
            group,
            Struct.assign({
              folder,
            }),
          );
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(Array.getSomes(found));
});

/**
 * What the note says of the scripts a manifest does not list, by its path, and of another manifest that lists one.
 */
const noteOf = (manifest: string, scripts: readonly string[], isElsewhere: boolean) => {
  const names = pipe(
    scripts,
    Array.map((name) => {
      return `\`${name}\``;
    }),
    Array.join(' or '),
  );

  const note = `${manifest} has no script ${names} as this call starts, and \`npm run -s\` says nothing of a script that is not there: it prints nothing and exits with 1, which is no pass.`;

  if (!isElsewhere) {
    return note;
  }

  return `${note} Another package.json of the repository has a script of that name, so it may be meant with \`--prefix <folder>\`.`;
};

/**
 * What the note says of the scripts looked for in a folder's
 * `package.json`; none where it lists them all or cannot be read.
 */
const noteOn = Effect.fnUntraced(function* (folder: string, scripts: readonly string[]) {
  const path = yield* Path.Path;
  const listed = yield* scriptsIn(folder);

  const missing = Option.match(listed, {
    onNone: Array.empty<string>,
    onSome: (names) => {
      return Array.difference(Array.dedupe(scripts), names);
    },
  });

  if (Array.isReadonlyArrayEmpty(missing)) {
    return Option.none<string>();
  }

  const others = yield* repositoryScripts(folder);

  return Option.some(noteOf(path.join(folder, 'package.json'), missing, Array.isReadonlyArrayNonEmpty(Array.intersection(missing, others))));
});

/**
 * What the note says of a line's silent runs of scripts that are not there, one paragraph for each `package.json`;
 * empty where every one of them is, and for a line that could not be read whole, whose runs are not certain.
 */
const notesOn = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const { commands, isComplete } = yield* readCommandLine(input);

  if (!isComplete) {
    return Array.empty<string>();
  }

  const placed = Array.flatMap(commands, (command) => {
    return Option.toArray(placedScript(path, command));
  });

  const named = Array.filter(placed, Struct.get('isNamed'));
  const others = yield* placedInPackages(Array.filter(placed, Predicate.not(Struct.get('isNamed'))));

  const notes = yield* Effect.forEach(
    byFolder([...named, ...others]),
    ([folder, scripts]) => {
      return noteOn(folder, Array.map(scripts, Struct.get('script')));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(notes);
});

/**
 * Node's files and paths, which the Policy reads the manifests with.
 */
const FILES = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer);

/**
 * Gives an effect Node's files and paths, built in a scope that lives as long
 * as the effect (as `provideBuilt` of `@microeinhundert/effect-kit` does).
 */
const withFiles = <Success, Failure>(effect: Effect.Effect<Success, Failure, Layer.Success<typeof FILES>>) => {
  return Effect.scopedWith((scope) => {
    return Effect.flatMap(Layer.buildWithScope(FILES, scope), (context) => {
      return Effect.provideContext(effect, context);
    });
  });
};

/**
 * Adds a note to a Bash call that runs `npm run -s <script>` where the `package.json` of the folder npm runs in has no
 * such script: npm then prints nothing and exits with 1, which reads as a pass behind a pipe or a `;`. The note is
 * written before the call runs, so it says what the manifest holds then, and never how the call ended. It refuses
 * nothing, and says nothing where the line does not tell which script runs in which folder, nor of a line past
 * {@link READ_LIMIT}, which reads slowly and is longer than any an agent writes.
 */
export const missingScriptDecision = Effect.fnUntraced(function* (input: HookInput) {
  if (!Option.exists(commandLine(input, READ_LIMIT), mayRunSilently)) {
    return ALLOW;
  }

  const notes = yield* withFiles(notesOn(input));

  if (Array.isReadonlyArrayEmpty(notes)) {
    return ALLOW;
  }

  return DecisionSchema.cases.Context.make({
    text: Array.join(notes, '\n\n'),
  });
});
