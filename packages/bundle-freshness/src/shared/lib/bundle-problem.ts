import { changedSource } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Option, Path } from 'effect';

import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/bundle-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * What the file system says of the bundle's entry, or nothing when there is none; any other failure to read it fails.
 */
const bundleInfo = Effect.fn('bundleInfo')(function* (root: string, config: BundleConfig) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.stat(path.join(root, config.entry)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * The hashes of the sources the bundle was built from, as the build wrote them, or nothing when it wrote none.
 */
const builtHashes = Effect.fn('builtHashes')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, SOURCE_HASHES_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * What is wrong with the bundle's sources: that the hashes of what it was built from
 * are missing, or the first source that differs from them; nothing when they agree.
 */
const changedSources = Effect.fn('changedSources')(function* (root: string, config: BundleConfig, sources: readonly string[]) {
  const built = yield* builtHashes(root);
  const current = yield* sourceHashes(root, sources);

  return Option.match(built, {
    onNone: () => {
      return Option.some(`${SOURCE_HASHES_FILE}, which says what it was built from, is missing`);
    },
    onSome: (hashes) => {
      return Option.map(changedSource(hashes, current), (file) => {
        return `${file} differs from what ${config.entry} was built from`;
      });
    },
  });
});

/**
 * The check of a kit's own that finds nothing, for a kit that has none.
 */
const NO_FURTHER_CHECK = Function.constant(Effect.succeedNone);

/**
 * The check of the given sources, with the check of a kit's own where it has one: what the pretest step and the global
 * setup, which take the check as an optional field, hand `bundleProblem`.
 */
export const bundleCheck = <Failure, Services>(sources: readonly string[], further?: BundleCheck<Failure, Services>['further']): BundleCheck<Failure, Services> => {
  return Option.match(Option.fromNullishOr(further), {
    onNone: () => {
      return {
        sources,
      };
    },
    onSome: (check) => {
      return {
        further: check,
        sources,
      };
    },
  });
};

/**
 * What `bundleProblem` checks besides the entry: the sources the bundle was built from (`bundledSources`), and a check
 * of a kit's own on what the build wrote, which runs once the sources agree.
 */
interface BundleCheck<Failure = never, Services = never> {
  readonly further?: (root: string) => Effect.Effect<Option.Option<string>, Failure, Services>;
  readonly sources: readonly string[];
}

/**
 * What is wrong with the bundle of the package at `root`, given what it bundles (`bundledSources`): nothing, or that it
 * is not built or was built from other sources than the current ones (compared by content, the first file that differs
 * named), as a clause without a full stop; a bundle it cannot read fails. What to do about it is the reader's to say: a
 * step that builds next needs no advice (`announceRebuild`), and a test that stops does (`bundleProblemText`).
 */
export const bundleProblem = Effect.fn('bundleProblem')(function* <Failure = never, Services = never>(root: string, config: BundleConfig, check: BundleCheck<Failure, Services>) {
  const bundle = yield* bundleInfo(root, config);

  if (Option.isNone(bundle)) {
    return Option.some(`${config.entry} is not built`);
  }

  const changed = yield* changedSources(root, config, check.sources);

  if (Option.isSome(changed)) {
    return changed;
  }

  const further = check.further ?? NO_FURTHER_CHECK;

  return yield* further(root);
});
