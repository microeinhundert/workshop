import { Array, Console, Duration, Effect, FileSystem, Option } from 'effect';

import { resolvedPackageDirectory } from '#src/features/workspace/api/package-resolution.ts';
import { type WorkspacePackage, workspacePackages } from '#src/features/workspace/api/workspace-packages.ts';
import { misresolvedContext, type MisresolvedPackage, uncheckedContext } from '#src/features/workspace/model/workspace-context.ts';
import { SESSION_START_DEADLINE } from '#src/shared/model/session-start-deadline.ts';

/**
 * The package as misresolved when Node, importing it from the checkout at `root`, finds a folder other than its own.
 */
const misresolution = Effect.fnUntraced(function* (root: string, { directory, name }: WorkspacePackage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const own = yield* fileSystem.realPath(directory);
  const resolved = yield* resolvedPackageDirectory(root, name);

  if (Option.contains(resolved, own)) {
    return Option.none<MisresolvedPackage>();
  }

  return Option.some<MisresolvedPackage>({
    name,
    resolved,
  });
});

/**
 * The context for the checkout at `root`: the warning when one of its packages resolves elsewhere or not at all, none
 * when it loads all of its own.
 */
const resolutionContext = Effect.fnUntraced(function* (root: string) {
  const packages = yield* workspacePackages(root);

  const resolutions = yield* Effect.forEach(
    packages,
    (workspace) => {
      return misresolution(root, workspace);
    },
    {
      concurrency: 1,
    },
  );

  const misresolved = Array.getSomes(resolutions);

  if (Array.isReadonlyArrayNonEmpty(misresolved)) {
    return Option.some(misresolvedContext(root, misresolved));
  }

  return Option.none<string>();
});

/**
 * Checks that the checkout at `root` loads its own `@studio/*` packages and, when one resolves elsewhere or not at
 * all, prints the context that tells the agent to run `npm ci` there; Claude Code adds what a `SessionStart` hook
 * prints to the session. A checkout that loads its own packages prints nothing, and a check that cannot finish never
 * stops the session: it prints why instead. The check gets `deadline` (the command's {@link SESSION_START_DEADLINE} less
 * what reading its input took) to finish; after that it is interrupted, which waits for any command it started to be killed.
 */
export const startWorkspaceSession = Effect.fn('startWorkspaceSession')(function* (root: string, deadline: Duration.Duration = SESSION_START_DEADLINE) {
  const context = yield* resolutionContext(root).pipe(
    Effect.timeout(deadline),
    Effect.catchTags({
      PlatformError: (cause) => {
        return Effect.succeedSome(uncheckedContext(root, cause.message));
      },
      SchemaError: (cause) => {
        return Effect.succeedSome(uncheckedContext(root, `a workspace manifest is not JSON with a name: ${cause.message}`));
      },
      TimeoutError: () => {
        return Effect.succeedSome(uncheckedContext(root, `the session-start checks took longer than ${Duration.format(SESSION_START_DEADLINE)} in all`));
      },
    }),
    Effect.catchDefect((defect) => {
      return Effect.succeedSome(uncheckedContext(root, `the check crashed: ${globalThis.String(defect)}`));
    }),
  );

  yield* Option.match(context, {
    onNone: () => {
      return Effect.void;
    },
    onSome: Console.log,
  });
});
