import { withFixLine } from '@microeinhundert/kit-foundation';
import { Array, Console, Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { type DerivedGate, type Gate, gateOf, holdsValueAt, withDerived } from '#src/features/gate/model/gate.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import type { Project } from '#src/features/project/model/project-catalog.ts';
import { exitWith } from '#src/shared/lib/command-exit.ts';
import { CommandExited } from '#src/shared/model/command-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The exit code of `gates resolve` for a repository whose gates cannot be resolved: not listed, deprecated, without
 * gates, or a project source that cannot tell.
 */
const UNRESOLVED = 1;

/**
 * The exit code of `gates resolve` for a configuration it cannot use.
 */
const BROKEN_CONFIG = 2;

/**
 * Reads a JSON file's text; none for any other text.
 */
const decodeJson = Schema.decodeOption(Schema.fromJsonString(Schema.Json));

/**
 * Whether a derived gate applies to the repository at the given root: its file holds JSON with a value at its path that
 * is neither `null` nor `false`. A file that is missing or is not JSON adds nothing; one that is there but cannot be
 * read fails the resolve with exit code 1, naming it, rather than leave its gate out unnoticed.
 */
const applies = Effect.fnUntraced(function* (root: string, derived: DerivedGate) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, derived.when.file);

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)),
    Effect.mapError((error) => {
      return CommandExited.make({
        exitCode: UNRESOLVED,
        message: `harness-kit gates: the derived gate's file ${shownName(file)} could not be read: ${error.message}`,
      });
    }),
  );

  return Option.exists(Option.flatMap(text, decodeJson), (json) => {
    return holdsValueAt(json, derived.when.path);
  });
});

/**
 * The gates the project lists itself, else its kind's; fails when it is deprecated or has none.
 */
const projectGates = (project: Project) => {
  if (project.deprecated) {
    return Effect.fail(
      CommandExited.make({
        exitCode: UNRESOLVED,
        message: `The project ${project.name} is deprecated: nobody starts work on it, so it has no gates to run.`,
      }),
    );
  }

  if (!Array.isReadonlyArrayNonEmpty(project.gates)) {
    return Effect.fail(
      CommandExited.make({
        exitCode: UNRESOLVED,
        message: `The project ${project.name} (kind ${project.kind}) has no gates. Give it \`gates\`, or its kind \`${project.kind}\` default gates, in the project catalog.`,
      }),
    );
  }

  return Effect.succeed(Array.map(project.gates, gateOf));
};

/**
 * The failure for a repository whose project cannot be resolved, with what the resolver said.
 */
const unresolved = (failure: { readonly message: string }) => {
  return CommandExited.make({
    exitCode: UNRESOLVED,
    message: failure.message,
  });
};

/**
 * The failure for a configuration `gates resolve` cannot use, with its problem and fix.
 */
const brokenConfig = (failure: { readonly fix: string; readonly message: string }) => {
  return CommandExited.make({
    exitCode: BROKEN_CONFIG,
    message: withFixLine(failure),
  });
};

/**
 * The project of the repository root, as the configuration `--config` names, or the one at the root, resolves it.
 */
const resolvedProject = Effect.fnUntraced(function* (flag: Option.Option<string>) {
  const configFile = yield* configPath(flag).pipe(Effect.mapError(brokenConfig));
  const config = yield* loadConfig(BUILT_IN_CONSTRUCTORS, configFile).pipe(Effect.mapError(brokenConfig));
  const resolver = yield* makeProjectResolver(config.projects);
  const root = yield* resolver.repositoryRoot(Option.none());

  const project = yield* resolver.resolve(root).pipe(Effect.mapError(unresolved));

  return {
    derived: config.gates.derived ?? [],
    project,
    root,
  };
});

/**
 * `gates resolve`: the gates of the repository the session works in, in order: the project's own list, else its kind's
 * default, then each derived gate whose file and path match the working copy and whose command is not listed yet. Fails
 * with exit code 1 for a repository the catalog does not list, a deprecated project, a project without gates or a
 * source that cannot tell, and with 2 for a configuration that cannot be used.
 */
export const resolveGates = Effect.fn('resolveGates')(function* (flag: Option.Option<string>) {
  const { derived, project, root } = yield* resolvedProject(flag);
  const own = yield* projectGates(project);

  const matching = yield* Effect.filter(
    derived,
    (gate) => {
      return applies(root, gate);
    },
    {
      concurrency: 1,
    },
  );

  return withDerived(
    own,
    Array.map(matching, (gate): Gate => {
      return gateOf(gate.gate);
    }),
  );
});

/**
 * A gate as `gates resolve --json` prints it: `timeout` in seconds, `null` for the runner's default.
 */
const GateJsonSchema = Schema.Struct({
  exclusive: Schema.Boolean,
  name: Schema.String,
  run: Schema.String,
  timeout: Schema.OptionFromNullOr(Schema.Int),
});

/**
 * Encodes the gates as one line of JSON.
 */
const encodeGates = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(GateJsonSchema)));

/**
 * Prints the resolved gates: one command line per line, or with `json` one JSON array of `{name, run, exclusive,
 * timeout}`.
 */
export const printGates = Effect.fn('printGates')(function* (flag: Option.Option<string>, json: boolean) {
  const gates = yield* resolveGates(flag).pipe(
    Effect.catchTag('CommandExited', (failure) => {
      return exitWith(failure.exitCode, failure.message);
    }),
  );

  if (json) {
    const text = yield* encodeGates(gates);

    return yield* Console.log(text);
  }

  return yield* Effect.forEach(
    gates,
    (gate) => {
      return Console.log(gate.run);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
