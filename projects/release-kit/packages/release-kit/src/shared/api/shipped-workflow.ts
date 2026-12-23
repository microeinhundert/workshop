import { thrownText } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, type PlatformError } from 'effect';
import { Url } from 'effect/http';

import { ShippedWorkflowUnreadable, WorkflowCopyFailed } from '#src/shared/model/workflow-failures.ts';

/**
 * Where a repository keeps its copy of the reusable workflow, relative to its root: the path its thin workflows call
 * (`uses: ./.github/workflows/release-kit.yml`).
 */
export const WORKFLOW_COPY = '.github/workflows/release-kit.yml';

/**
 * The fix that writes the repository's copy of the reusable workflow.
 */
export const WRITE_COPY = `Run \`npx release-kit workflow\`, which writes the workflow the installed release-kit ships to \`${WORKFLOW_COPY}\` and needs no token, commit it, and call it from the thin workflow as \`uses: ./${WORKFLOW_COPY}\`.`;

/**
 * The fix where the installed release-kit lacks the workflow it ships.
 */
const SHIPPED_FIX = 'Reinstall `@microeinhundert/release-kit` (`npm ci`), whose package ships `workflow/release-kit.yml`.';

/**
 * The failure where the installed release-kit cannot find the workflow it ships, for the given reason, with what the
 * lookup threw or failed with.
 */
const shippedMissing = (cause: unknown, reason: string) => {
  return ShippedWorkflowUnreadable.make({
    cause,
    fix: SHIPPED_FIX,
    message: `release-kit cannot find the workflow it ships: ${reason}`,
  });
};

/**
 * The file of the reusable workflow this release of release-kit ships, `workflow/release-kit.yml` of the package. The
 * package's `imports` map names it, so it resolves the same from the sources and from the bundle.
 */
export const shippedWorkflowFile = Effect.fn('shippedWorkflowFile')(function* () {
  const path = yield* Path.Path;

  const specifier = yield* Effect.try({
    catch: (cause) => {
      return shippedMissing(cause, thrownText(cause));
    },
    try: () => {
      return import.meta.resolve('#workflow/release-kit.yml');
    },
  });

  const url = yield* Effect.fromResult(Url.fromString(specifier)).pipe(
    Effect.mapError((cause) => {
      return shippedMissing(cause, cause.message);
    }),
  );

  return yield* path.fromFileUrl(url).pipe(
    Effect.mapError((cause) => {
      return shippedMissing(cause, cause.message);
    }),
  );
});

/**
 * The reusable workflow this release of release-kit ships ({@link shippedWorkflowFile}), as text.
 */
export const shippedWorkflow = Effect.fn('shippedWorkflow')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* shippedWorkflowFile();

  return yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return ShippedWorkflowUnreadable.make({
        cause,
        fix: SHIPPED_FIX,
        message: `release-kit cannot read the workflow it ships, ${file}: ${cause.message}`,
      });
    }),
  );
});

/**
 * How a read of the repository's copy of the workflow, the given file, fails: `WorkflowCopyFailed`, naming it.
 */
const copyUnreadable = (file: string) => {
  return (cause: PlatformError.PlatformError) => {
    return WorkflowCopyFailed.make({
      cause,
      fix: `Make ${file} a readable file, then run the command again.`,
      message: `release-kit cannot read the repository's copy of its workflow, ${file}: ${cause.message}`,
    });
  };
};

/**
 * The repository's copy of the reusable workflow ({@link WORKFLOW_COPY} under its root) as text, none where there is
 * no such file. A file that exists but cannot be read fails with `WorkflowCopyFailed`.
 */
export const workflowCopy = Effect.fn('workflowCopy')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, WORKFLOW_COPY);
  const exists = yield* fileSystem.exists(file).pipe(Effect.mapError(copyUnreadable(file)));

  if (!exists) {
    return Option.none<string>();
  }

  const text = yield* fileSystem.readFileString(file).pipe(Effect.mapError(copyUnreadable(file)));

  return Option.some(text);
});

/**
 * Writes the given text as the repository's copy of the reusable workflow ({@link WORKFLOW_COPY} under its root),
 * making its folder where it is missing.
 */
export const writeWorkflowCopy = Effect.fn('writeWorkflowCopy')(function* (root: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, WORKFLOW_COPY);
  const folder = path.dirname(file);

  yield* fileSystem
    .makeDirectory(folder, {
      recursive: true,
    })
    .pipe(
      Effect.andThen(fileSystem.writeFileString(file, text)),
      Effect.mapError((cause) => {
        return WorkflowCopyFailed.make({
          cause,
          fix: `Make ${folder} writable, then run the command again.`,
          message: `release-kit cannot write its workflow to ${file}: ${cause.message}`,
        });
      }),
    );
});
