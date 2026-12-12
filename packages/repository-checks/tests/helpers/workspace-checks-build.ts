import { NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { WorkspaceChecksNotBuilt } from '#tests/helpers/workspace-checks-build-failures.ts';

/**
 * The package the suites import, which they read from its build.
 */
const PACKAGE_NAME = '@microeinhundert/workspace-checks';

/**
 * Where the installed package lies below the repository root, which is two folders above this package.
 */
const INSTALLED = ['..', '..', 'node_modules', '@microeinhundert', 'workspace-checks'];

/**
 * The part of the package's manifest that names its entry.
 */
const ManifestSchema = Schema.Struct({
  exports: Schema.Struct({
    '.': Schema.Struct({
      default: Schema.String,
    }),
  }),
});

/**
 * Decodes the manifest's text.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * What a run without the build prints: the missing entry, why the suites need it and the command that builds it first.
 */
export const missingBuildMessage = (entry: string): string => {
  return `${PACKAGE_NAME} is not built: ${entry} is missing, and the suites import the package from that build. Run the tests with \`npx turbo run test --filter=@microeinhundert/repository-checks\`, which builds it first.`;
};

/**
 * The problem with the build of the package under the folder `directory`, or nothing when its entry exists.
 */
export const buildProblem = Effect.fn('buildProblem')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(directory, 'package.json'));
  const manifest = yield* decodeManifest(text);
  const entry = path.join(directory, manifest.exports['.'].default);
  const exists = yield* fileSystem.exists(entry);

  if (exists) {
    return Option.none<string>();
  }

  return Option.some(missingBuildMessage(entry));
});

/**
 * The failure that stops the run, or nothing when the build is there.
 */
const checkBuild = Effect.fn('checkBuild')(function* (root: string) {
  const path = yield* Path.Path;
  const problem = yield* buildProblem(path.resolve(root, ...INSTALLED));

  if (Option.isSome(problem)) {
    return yield* WorkspaceChecksNotBuilt.make({
      message: problem.value,
    });
  }
});

/**
 * Vitest's global setup, run once before the test files load: it stops the run with the missing build named, in place
 * of the seven resolve errors that say nothing of the build.
 */
export const setup = (project: TestProject) => {
  return Effect.runPromise(checkBuild(project.config.root).pipe(provideBuilt(NodeServices.layer)));
};
