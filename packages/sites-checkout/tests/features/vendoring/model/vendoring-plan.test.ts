import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Option, Record } from 'effect';

import { preparedSiteManifest, requireVendoringPlan, vendoredManifest, type VendoredPackage, type Workspace } from '#src/features/vendoring/model/vendoring-plan.ts';
import type { Dependencies, PackageManifest } from '#src/shared/api/package-manifest.ts';
import { preparationFailed } from '#src/shared/model/preparation-failures.ts';

/**
 * The sections of a manifest a case sets.
 */
interface ManifestSections {
  readonly dependencies?: Dependencies;
  readonly devDependencies?: Dependencies;
  readonly scripts?: Dependencies;
}

/**
 * A manifest of the given name and sections, with one field the preparation never reads.
 */
const manifest = (name: string, sections: ManifestSections = {}): PackageManifest => {
  return {
    fields: {
      dependencies: Option.fromUndefinedOr(sections.dependencies),
      devDependencies: Option.fromUndefinedOr(sections.devDependencies),
      name,
    },
    json: {
      name,
      type: 'module',
      ...sections,
    },
  };
};

/**
 * A workspace of the given packages, each in `packages/<folder>`.
 */
const workspace = (packages: { readonly [key: string]: PackageManifest }): Workspace => {
  const found = Record.collect(packages, (folder, packageManifest) => {
    return {
      directory: `packages/${folder}`,
      manifest: packageManifest,
      name: packageManifest.fields.name,
    };
  });

  return Record.fromIterableBy(found, ({ name }) => {
    return name;
  });
};

/**
 * A package that depends on `kit` at runtime and on `lint` for development.
 */
const UI = manifest('@studio/ui', {
  dependencies: {
    '@studio/kit': '*',
    effect: '4.1.5',
  },
  devDependencies: {
    '@studio/lint': '*',
  },
  scripts: {
    test: 'vp test',
  },
});

/**
 * A workspace of `ui` and its dependencies.
 */
const WORKSPACE = workspace({
  kit: manifest('@studio/kit'),
  lint: manifest('@studio/lint'),
  ui: UI,
});

/**
 * A Site that depends on `ui` and develops with `lint`.
 */
const SITE = manifest('@studio/site', {
  dependencies: {
    '@studio/ui': '*',
    effect: '4.1.5',
  },
  devDependencies: {
    '@studio/lint': '*',
  },
});

/**
 * The plan for the Site in the workspace.
 */
const PLAN: readonly VendoredPackage[] = [
  {
    directory: 'packages/ui',
    folder: 'ui',
    name: '@studio/ui',
    section: 'dependencies',
  },
  {
    directory: 'packages/lint',
    folder: 'lint',
    name: '@studio/lint',
    section: 'devDependencies',
  },
  {
    directory: 'packages/kit',
    folder: 'kit',
    name: '@studio/kit',
    section: 'indirect',
  },
];

describe('Vendoring plan', () => {
  it('vendors the Site’s workspace packages, then their runtime dependencies, breadth first', () => {
    const plan = requireVendoringPlan(SITE, WORKSPACE);

    assertSuccess(plan, PLAN);
  });

  it('vendors a package that several packages require only once, in the section it was first required in', () => {
    const site = manifest('@studio/site', {
      dependencies: {
        '@studio/kit': '*',
        '@studio/ui': '*',
      },
    });

    const plan = requireVendoringPlan(site, WORKSPACE);

    assertSuccess(plan, [
      {
        directory: 'packages/kit',
        folder: 'kit',
        name: '@studio/kit',
        section: 'dependencies',
      },
      {
        directory: 'packages/ui',
        folder: 'ui',
        name: '@studio/ui',
        section: 'dependencies',
      },
    ]);
  });

  it('fails on a workspace dependency that is no package in packages/', () => {
    const site = manifest('@studio/site', {
      dependencies: {
        '@studio/missing': '*',
      },
    });

    const plan = requireVendoringPlan(site, WORKSPACE);

    assertFailure(plan, preparationFailed('@studio/missing, a dependency of @studio/site, is not a workspace package of the repository.'));
  });

  it('fails on a runtime dependency of a vendored package that is no package in packages/', () => {
    const plan = requireVendoringPlan(
      SITE,
      workspace({
        lint: manifest('@studio/lint'),
        ui: manifest('@studio/ui', {
          dependencies: {
            '@studio/kit': '*',
          },
        }),
      }),
    );

    assertFailure(plan, preparationFailed('@studio/kit, a dependency of @studio/ui, is not a workspace package of the repository.'));
  });

  it('points the Site’s workspace dependencies at their copies in vendor/', () => {
    const prepared = preparedSiteManifest(SITE, PLAN);

    assert.deepStrictEqual(prepared, {
      dependencies: {
        '@studio/ui': 'file:vendor/ui',
        effect: '4.1.5',
      },
      devDependencies: {
        '@studio/lint': 'file:vendor/lint',
      },
      name: '@studio/site',
      type: 'module',
    });
  });

  it('drops a vendored package’s development dependencies and scripts and points its workspace dependencies beside it', () => {
    const ui = vendoredManifest(UI, PLAN);

    assert.deepStrictEqual(ui, {
      dependencies: {
        '@studio/kit': 'file:../kit',
        effect: '4.1.5',
      },
      name: '@studio/ui',
      type: 'module',
    });
  });
});
