import type { PackageManifest, Repository } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, pipe, Predicate, Schema, String } from 'effect';

/**
 * The fields of a manifest that can hold a companion of `vite-plus`.
 */
const DependencyFieldSchema = Schema.Literals(['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides']);

/**
 * A field of a manifest that can hold a companion of `vite-plus`.
 */
type DependencyField = typeof DependencyFieldSchema.Type;

/**
 * The manifest of a package, with its folder relative to the repository root (`.` for the root).
 */
interface FolderManifest {
  readonly folder: string;
  readonly manifest: PackageManifest;
}

/**
 * A companion of `vite-plus` that is not on the spec `vite-plus` pins: where it sits, what it is and what to set.
 */
export interface PinMismatch {
  readonly current: string | undefined;
  readonly expected: string;
  readonly field: DependencyField;
  readonly folder: string;
  readonly name: string;
}

/**
 * A companion whose spec `vite-plus` decides, with that spec and whether the root `overrides` must declare it.
 */
interface Companion {
  readonly expected: string;
  readonly name: string;
  readonly overridden: boolean;
}

/**
 * The companions of `vite-plus`: the `vite` alias and the `vitest` override, which the root `overrides` declare so
 * every workspace resolves the pinned ones, and `@vitest/coverage-v8`, which must be the `vitest` that `vite-plus`
 * pins, since a newer one fails `npm ci` with a peer conflict.
 */
const companions = (pins: VitePlusPins): readonly Companion[] => {
  return [
    {
      expected: pins.vite,
      name: 'vite',
      overridden: true,
    },
    {
      expected: pins.vitest,
      name: 'vitest',
      overridden: true,
    },
    {
      expected: pins.vitest,
      name: '@vitest/coverage-v8',
      overridden: false,
    },
  ];
};

/**
 * The spec a manifest holds for a companion in a field, when it is a string.
 */
const specIn = (manifest: FolderManifest['manifest'], field: DependencyField, name: string): string | undefined => {
  const spec = manifest[field]?.[name];

  if (Predicate.isString(spec)) {
    return spec;
  }

  return undefined;
};

/**
 * Whether the root manifest must declare the companion in the field: the root `overrides` hold every one that is
 * overridden.
 */
const isRequired = (folder: string, field: DependencyField, companion: Companion): boolean => {
  if (!companion.overridden) {
    return false;
  }

  return folder === '.' && field === 'overrides';
};

/**
 * The mismatches of one companion in one field of one manifest: a spec other than the pinned one, or a root
 * `overrides` without a companion it must declare.
 */
const fieldMismatches = (entry: FolderManifest, field: DependencyField, companion: Companion): readonly PinMismatch[] => {
  const current = specIn(entry.manifest, field, companion.name);

  if (current === companion.expected) {
    return [];
  }

  if (Predicate.isUndefined(current) && !isRequired(entry.folder, field, companion)) {
    return [];
  }

  return [
    {
      current,
      expected: companion.expected,
      field,
      folder: entry.folder,
      name: companion.name,
    },
  ];
};

/**
 * Every companion of `vite-plus` that differs from the spec `vite-plus` pins (`pins`, its `vite` and `vitest`
 * dependencies), plus a `vite` or `vitest` override the root manifest lacks.
 */
export const vitePlusPinMismatches = (pins: VitePlusPins, manifests: readonly FolderManifest[]): readonly PinMismatch[] => {
  return Array.flatMap(manifests, (entry) => {
    return Array.flatMap(companions(pins), (companion) => {
      return Array.flatMap(DependencyFieldSchema.literals, (field) => {
        return fieldMismatches(entry, field, companion);
      });
    });
  });
};

/**
 * The file a mismatch sits in: `package.json` for the root, else the package's own.
 */
const manifestFile = (folder: string): string => {
  return pipe(`${folder}/package.json`, String.replace(/^\.\//u, ''));
};

/**
 * The spec a mismatch holds, quoted, or `missing`.
 */
const heldSpec = (current: string | undefined): string => {
  if (Predicate.isUndefined(current)) {
    return 'missing';
  }

  return `"${current}"`;
};

/**
 * The text of a mismatch: the file, the field, the spec it holds and the spec to set.
 */
export const describeMismatch = (mismatch: PinMismatch): string => {
  return `${manifestFile(mismatch.folder)}: ${mismatch.field}["${mismatch.name}"] is ${heldSpec(mismatch.current)}, set it to "${mismatch.expected}" (what vite-plus pins)`;
};

/**
 * The installed `vite-plus`, reduced to the dependencies that are its companions' pins.
 */
const VitePlusSchema = Schema.Struct({
  dependencies: Schema.Struct({
    vite: Schema.String,
    vitest: Schema.String,
  }),
});

/**
 * The pins `vite-plus` declares for its companions.
 */
type VitePlusPins = typeof VitePlusSchema.Type.dependencies;

/**
 * Decodes the text of the installed `vite-plus`'s `package.json`.
 */
const decodeVitePlus = Schema.decodeEffect(Schema.fromJsonString(VitePlusSchema));

/**
 * The manifests of a repository the check reads, each with its folder relative to the root (`.` for the root).
 */
export const repositoryManifests = (repository: Repository): readonly FolderManifest[] => {
  return [
    {
      folder: '.',
      manifest: repository.manifest,
    },
    ...Array.map(repository.workspaces, ({ folder, manifest }) => {
      return {
        folder,
        manifest,
      };
    }),
  ];
};

/**
 * The mismatches between the installed `vite-plus` (`node_modules/vite-plus`, which `npm ci` installs from the
 * lockfile) and the root manifest and every workspace manifest of the repository, read once.
 */
export const repositoryVitePlusMismatches = Effect.fn('repositoryVitePlusMismatches')(function* (repository: Repository) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const vitePlusText = yield* fileSystem.readFileString(path.join(repository.root, 'node_modules', 'vite-plus', 'package.json'));
  const vitePlus = yield* decodeVitePlus(vitePlusText);

  return vitePlusPinMismatches(vitePlus.dependencies, repositoryManifests(repository));
});
