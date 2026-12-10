import { Console, Duration, Effect, FileSystem, Path } from 'effect';

import { copyPackage } from '#src/features/checkout/api/package-copy.ts';
import { readWorkspacePackages } from '#src/features/checkout/api/workspace-packages.ts';
import { preparedSiteManifest, requireVendoringPlan, vendoredManifest, type VendoredPackage } from '#src/features/vendoring/model/vendoring-plan.ts';
import { readManifest, writeManifest } from '#src/shared/api/package-manifest.ts';
import { runTool } from '#src/shared/api/tool-run.ts';
import { failedWith, preparationFailed } from '#src/shared/model/preparation-failures.ts';

/**
 * How long resolving the lockfile may take: `npm` reads the registry's metadata of every dependency, which takes a minute
 * at most on a slow connection.
 */
const LOCKFILE_DEADLINE = Duration.minutes(5);

/**
 * The hosting manifest every checkout of the `projects/studio/apps/site/` subtree carries.
 */
const HOSTING_MANIFEST = '.openai/hosting.json';

/**
 * Fails unless the directory is a checkout of the `projects/studio/apps/site/` subtree.
 */
const checkSiteCheckout = Effect.fnUntraced(function* (checkout: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (!(yield* fileSystem.exists(path.join(checkout, HOSTING_MANIFEST)))) {
    return yield* preparationFailed(`${checkout} is not a checkout of the projects/studio/apps/site/ subtree (no ${HOSTING_MANIFEST}).`);
  }

  return checkout;
});

/**
 * The repository the packages come from, the checkout they are vendored into, and every package vendored.
 */
interface Preparation {
  readonly checkout: string;
  readonly plan: readonly VendoredPackage[];
  readonly repository: string;
}

/**
 * Copies one workspace package into the checkout's `vendor/` and rewrites the copy's manifest.
 */
const vendorPackage = Effect.fnUntraced(function* ({ checkout, plan, repository }: Preparation, vendored: VendoredPackage) {
  const path = yield* Path.Path;
  const target = `vendor/${vendored.folder}`;
  const manifestFile = path.join(checkout, target, 'package.json');

  yield* copyPackage(path.join(repository, vendored.directory), path.join(checkout, target));
  const manifest = yield* readManifest(manifestFile);
  yield* writeManifest(manifestFile, vendoredManifest(manifest, plan));
  yield* Console.log(`Vendored ${vendored.name} from ${vendored.directory} into ${target}.`);
});

/**
 * Writes the checkout's `package-lock.json` from its manifests, without installing anything.
 */
const writeLockfile = (checkout: string) => {
  return runTool({
    args: ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
    cwd: checkout,
    deadline: LOCKFILE_DEADLINE,
    tool: 'npm',
  });
};

/**
 * Makes the checkout of the `projects/studio/apps/site/` subtree buildable on its own, as ChatGPT Sites builds it: copies every
 * workspace package of `repository` the Site needs into the checkout's `vendor/`, points each dependency at that copy
 * and writes the `package-lock.json` the workspace keeps in its root.
 */
export const prepareSitesCheckout = Effect.fn('prepareSitesCheckout')(
  function* (repository: string, checkout: string) {
    const path = yield* Path.Path;
    yield* checkSiteCheckout(checkout);
    const siteManifest = path.join(checkout, 'package.json');
    const site = yield* readManifest(siteManifest);
    const workspace = yield* readWorkspacePackages(repository);
    const plan = yield* Effect.fromResult(requireVendoringPlan(site, workspace));

    yield* Effect.forEach(
      plan,
      (vendored) => {
        return vendorPackage(
          {
            checkout,
            plan,
            repository,
          },
          vendored,
        );
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    yield* writeManifest(siteManifest, preparedSiteManifest(site, plan));
    yield* writeLockfile(checkout);
    yield* Console.log(`Prepared ${checkout} for publishing to ChatGPT Sites.`);
  },
  Effect.catchTags({
    PlatformError: failedWith('Could not prepare the checkout'),
    SchemaError: failedWith('A package.json of the repository could not be decoded'),
  }),
);
