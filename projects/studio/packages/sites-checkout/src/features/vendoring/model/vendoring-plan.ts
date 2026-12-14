import { Array, Function, Option, pipe, Record, Result, String, Tuple } from 'effect';

import { type Dependencies, type ManifestJson, type PackageManifest, workspaceDependencies } from '#src/shared/api/package-manifest.ts';
import { type PreparationFailed, preparationFailed } from '#src/shared/model/preparation-failures.ts';

/**
 * A package of the workspace's `packages/`: its name, its directory relative to the repository and its manifest.
 */
export interface WorkspacePackage {
  readonly directory: string;
  readonly manifest: PackageManifest;
  readonly name: string;
}

/**
 * The workspace packages by name.
 */
export type Workspace = {
  readonly [Key in string]: WorkspacePackage;
};

/**
 * Where the Site needs a vendored package: in the manifest section that lists it, or `indirect` when only another
 * vendored package depends on it.
 */
type DependencySection = 'dependencies' | 'devDependencies' | 'indirect';

/**
 * A workspace package the checkout vendors: its name, its directory in the repository, its folder in `vendor/` (the
 * directory's last segment) and why the Site needs it.
 */
export interface VendoredPackage {
  readonly directory: string;
  readonly folder: string;
  readonly name: string;
  readonly section: DependencySection;
}

/**
 * A workspace package some manifest depends on, still to be planned.
 */
interface Requirement {
  readonly name: string;
  readonly requiredBy: string;
  readonly section: DependencySection;
}

/**
 * The requirements of the workspace packages a manifest section lists.
 */
const requirements = (dependencies: Option.Option<Dependencies>, requiredBy: string, section: DependencySection) => {
  return Array.map(workspaceDependencies(dependencies), (name): Requirement => {
    return {
      name,
      requiredBy,
      section,
    };
  });
};

/**
 * The vendored package that meets a requirement, and the requirements it brings along: its runtime dependencies,
 * since a vendored package keeps no others. Fails when the requirement names no workspace package.
 */
const meet = (workspace: Workspace, requirement: Requirement) => {
  return pipe(
    workspace,
    Record.get(requirement.name),
    Result.fromOption(() => {
      return preparationFailed(`${requirement.name}, a dependency of ${requirement.requiredBy}, is not a workspace package of the repository.`);
    }),
    Result.map(({ directory, manifest, name }) => {
      const vendored: VendoredPackage = {
        directory,
        folder: pipe(directory, String.split('/'), Array.lastNonEmpty),
        name,
        section: requirement.section,
      };

      return Tuple.make(vendored, requirements(manifest.fields.dependencies, name, 'indirect'));
    }),
  );
};

/**
 * The vendored packages that meet the queued requirements, in breadth-first order, after those already planned.
 */
const requireVendoredPackages = (workspace: Workspace, queue: readonly Requirement[], planned: readonly VendoredPackage[]): Result.Result<readonly VendoredPackage[], PreparationFailed> => {
  return Option.match(Array.head(queue), {
    onNone: () => {
      return Result.succeed(planned);
    },
    onSome: (requirement) => {
      const rest = Array.drop(queue, 1);

      if (
        Array.some(planned, (vendored) => {
          return vendored.name === requirement.name;
        })
      ) {
        return requireVendoredPackages(workspace, rest, planned);
      }

      return Result.flatMap(meet(workspace, requirement), ([vendored, brought]) => {
        return requireVendoredPackages(workspace, [...rest, ...brought], [...planned, vendored]);
      });
    },
  });
};

/**
 * Every workspace package the Site needs: the ones its manifest lists, with the section that lists them, then the
 * runtime dependencies those bring along, breadth first. Fails on a `@microeinhundert/*` dependency that is no package
 * in `packages/`.
 */
export const requireVendoringPlan = (site: PackageManifest, workspace: Workspace) => {
  const { dependencies, devDependencies, name } = site.fields;

  return requireVendoredPackages(workspace, [...requirements(dependencies, name, 'dependencies'), ...requirements(devDependencies, name, 'devDependencies')], []);
};

/**
 * How a manifest points at the vendored packages: every package vendored and the path before a package's folder.
 */
interface Link {
  readonly plan: readonly VendoredPackage[];
  readonly prefix: string;
}

/**
 * A dependency section with every vendored package pointed at its folder.
 */
const linked = (section: Dependencies, { plan, prefix }: Link) => {
  return Record.map(section, (version, name) => {
    return Option.match(
      Array.findFirst(plan, (vendored) => {
        return vendored.name === name;
      }),
      {
        onNone: Function.constant(version),
        onSome: ({ folder }) => {
          return `file:${prefix}${folder}`;
        },
      },
    );
  });
};

/**
 * Links the manifest's dependency section of the given key, when it has one, to the vendored packages.
 */
const linkSection = (manifest: PackageManifest, key: 'dependencies' | 'devDependencies', link: Link) => {
  return (json: ManifestJson) => {
    return Option.match(manifest.fields[key], {
      onNone: Function.constant(json),
      onSome: (section) => {
        return Record.set(json, key, linked(section, link));
      },
    });
  };
};

/**
 * The Site's manifest with each workspace package it lists pointed at its copy in `vendor/`.
 */
export const preparedSiteManifest = (site: PackageManifest, plan: readonly VendoredPackage[]) => {
  const link: Link = {
    plan,
    prefix: 'vendor/',
  };

  return pipe(site.json, linkSection(site, 'dependencies', link), linkSection(site, 'devDependencies', link));
};

/**
 * A vendored package's manifest: only a dependency here, so without its workspace-only development dependencies and
 * scripts, and with its own workspace dependencies pointed at their copies beside it in `vendor/`.
 */
export const vendoredManifest = (manifest: PackageManifest, plan: readonly VendoredPackage[]) => {
  const link: Link = {
    plan,
    prefix: '../',
  };

  return pipe(manifest.json, Record.remove('devDependencies'), Record.remove('scripts'), linkSection(manifest, 'dependencies', link));
};
