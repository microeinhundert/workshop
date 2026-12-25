import { Array, Effect, FileSystem, Function, Result, Schema } from 'effect';

import { requireValidCatalog } from '#src/features/project/model/catalog-rules.ts';
import { ProjectCatalogInvalid, ProjectSourceFailed } from '#src/features/project/model/project-failures.ts';
import { RESOLVE_PROJECT_OPERATION } from '#src/features/project/model/project-operations.ts';
import type { Stacks } from '#src/features/project/model/stacks.ts';
import { callExternal } from '#src/shared/api/external-call.ts';
import { shownName } from '#src/shared/model/printed-text.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * Parses a catalog file's text as JSON.
 */
const parseJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The failure of a catalog file that cannot be used, with the given problem.
 */
const fileFailed = (file: string, problem: string) => {
  return ProjectSourceFailed.make({
    fix: `Make ${shownName(file)} a JSON project catalog, an object of groups, kinds and projects, or name another file in the configuration's projects.source.file.`,
    message: `The project catalog ${shownName(file)} ${problem}.`,
    source: file,
  });
};

/**
 * The JSON a catalog file holds.
 */
export const catalogFileJson = Effect.fn('catalogFileJson')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.catchTag('PlatformError', (error) => {
      return Effect.fail(fileFailed(file, `cannot be read (${error.message})`));
    }),
  );

  return yield* parseJson(text).pipe(
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(fileFailed(file, `does not parse as JSON (${error.message})`));
    }),
  );
});

/**
 * The catalog a source holds once it is checked against the given stacks, or every problem it has.
 */
export const checkedCatalog = (source: string, written: Schema.Json, stacks: Stacks) => {
  return Effect.fromResult(
    Result.mapError(requireValidCatalog(written, stacks), (problems) => {
      return ProjectCatalogInvalid.make({
        fix: `Correct ${source}: every problem is listed, one per line.`,
        message: `The project catalog ${source} has problems:\n${Array.join(problems, '\n')}`,
        problems,
        source,
      });
    }),
  );
};

/**
 * The project a source command resolves the given name to; none when it answers `not_found`. Any other failure of the
 * call means the source cannot tell.
 */
export const commandProject = Effect.fn('commandProject')(function* (external: ExternalExecutable, name: string) {
  return yield* callExternal(external, RESOLVE_PROJECT_OPERATION, {
    name,
  }).pipe(
    Effect.asSome,
    Effect.catchTag('ExternalNotFound', Function.constant(Effect.succeedNone)),
    Effect.mapError((error) => {
      return ProjectSourceFailed.make({
        fix: `Make ${external.executable} answer resolve_project as the executable protocol describes (\`harness-kit protocol schema\`), or fix what it reports.`,
        message: `The project source command could not resolve ${shownName(name)}: ${error.message}`,
        source: external.executable,
      });
    }),
  );
});
