import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, Result, Schema, String } from 'effect';

import { PackageManagerConflict, type PackageManagerFailure, PackageManagerUnsupported } from '#src/features/package-manager/model/package-manager-failures.ts';
import { type ProjectPackageManager, type SupportedPackageManager, SupportedPackageManagerSchema } from '#src/features/package-manager/model/package-manager-layout.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * What each manager the kit runs under means for a checkout (see `ProjectPackageManager`).
 */
const PACKAGE_MANAGERS = LookupTable.make<SupportedPackageManager, ProjectPackageManager>({
  bun: {
    exec: 'bunx',
    install: 'bun install --frozen-lockfile',
    linksEveryWorkspace: false,
    moduleFolders: ['node_modules'],
    name: 'bun',
    recordsInstall: false,
    rootOption: '--cwd',
    storePrune: Option.some('bun pm cache rm'),
  },
  npm: {
    exec: 'npx',
    install: 'npm ci',
    linksEveryWorkspace: true,
    moduleFolders: ['node_modules'],
    name: 'npm',
    recordsInstall: true,
    rootOption: '--prefix',
    storePrune: Option.none(),
  },
  pnpm: {
    exec: 'pnpm exec',
    install: 'pnpm install --frozen-lockfile',
    linksEveryWorkspace: false,
    moduleFolders: ['node_modules', 'node_modules/.pnpm/node_modules'],
    name: 'pnpm',
    recordsInstall: false,
    rootOption: '--dir',
    storePrune: Option.some('pnpm store prune'),
  },
});

/**
 * The lockfiles the kit reads, each with the manager that writes it; `yarn.lock` names yarn, which the kit does not run
 * under.
 */
const LOCKFILE_MANAGERS = LookupTable.make({
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
  'package-lock.json': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
});

/**
 * The lockfiles the kit looks for in a folder.
 */
export const LOCKFILES: readonly string[] = ['bun.lock', 'bun.lockb', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'];

/**
 * What a folder tells of its package manager: the `packageManager` field of its `package.json` (`pnpm@9.12.0`), and
 * which of the {@link LOCKFILES} it holds.
 */
export interface ManagerFacts {
  readonly field: Option.Option<string>;
  readonly folder: string;
  readonly lockfiles: readonly string[];
}

/**
 * Whether a folder tells anything of its package manager.
 */
export const tellsManager = ({ field, lockfiles }: ManagerFacts) => {
  return Option.isSome(field) || Array.isReadonlyArrayNonEmpty(lockfiles);
};

/**
 * Whether a name is a manager the kit runs under.
 */
const isSupported = Schema.is(SupportedPackageManagerSchema);

/**
 * What the kit knows of the given manager.
 */
export const packageManagerOf = (name: SupportedPackageManager) => {
  return PACKAGE_MANAGERS.get(name);
};

/**
 * The manager a name and where it was read name, or `PackageManagerUnsupported` for one the kit does not run under.
 */
const requireSupported = (name: string, source: string): Result.Result<ProjectPackageManager, PackageManagerFailure> => {
  if (isSupported(name)) {
    return Result.succeed(packageManagerOf(name));
  }

  return Result.fail(
    PackageManagerUnsupported.make({
      fix: "Use npm, pnpm or bun, or name one of them in the harness configuration's `packageManager`.",
      manager: name,
      message: `${source} names the package manager ${shownName(name)}, which harness-kit does not run under.`,
    }),
  );
};

/**
 * The manager the lockfiles of a folder name: npm when it holds none, the one manager they all belong to, or
 * `PackageManagerConflict` when they belong to several.
 */
const requireLockfileManager = ({ folder, lockfiles }: ManagerFacts): Result.Result<ProjectPackageManager, PackageManagerFailure> => {
  const managers = pipe(
    lockfiles,
    Array.map((lockfile) => {
      return LOCKFILE_MANAGERS.lookup(lockfile);
    }),
    Array.getSomes,
    Array.dedupe,
  );

  return Array.match(managers, {
    onEmpty: () => {
      return Result.succeed(packageManagerOf('npm'));
    },
    onNonEmpty: (found): Result.Result<ProjectPackageManager, PackageManagerFailure> => {
      if (Array.isReadonlyArrayEmpty(Array.tailNonEmpty(found))) {
        return requireSupported(Array.headNonEmpty(found), `The lockfile of ${shownName(folder)}`);
      }

      return Result.fail(
        PackageManagerConflict.make({
          fix: `Remove the lockfiles of the managers the project does not use, or name its manager in the \`packageManager\` field of ${shownName(folder)}/package.json (\`"packageManager": "pnpm@9.12.0"\`) or of the harness configuration.`,
          message: `${shownName(folder)} holds the lockfiles of several package managers (${Array.join(lockfiles, ', ')}), so harness-kit cannot tell which one the project uses.`,
        }),
      );
    },
  });
};

/**
 * The project's package manager: the configuration's `packageManager` when it names one; else the `packageManager`
 * field of the nearest `package.json` that tells, read up to its `@`; else that folder's lockfiles; npm when no folder
 * tells. Fails with `PackageManagerUnsupported` for a manager the kit does not run under and with
 * `PackageManagerConflict` for lockfiles of several managers.
 */
export const requirePackageManager = (facts: Option.Option<ManagerFacts>, override: Option.Option<SupportedPackageManager>): Result.Result<ProjectPackageManager, PackageManagerFailure> => {
  if (Option.isSome(override)) {
    return Result.succeed(packageManagerOf(override.value));
  }

  if (Option.isNone(facts)) {
    return Result.succeed(packageManagerOf('npm'));
  }

  return Option.match(facts.value.field, {
    onNone: () => {
      return requireLockfileManager(facts.value);
    },
    onSome: (field) => {
      return requireSupported(pipe(field, String.split('@'), Array.headNonEmpty), `The \`packageManager\` field of ${shownName(facts.value.folder)}/package.json`);
    },
  });
};
