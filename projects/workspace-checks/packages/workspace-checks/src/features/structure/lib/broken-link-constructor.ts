import type { LooseningResolvers } from '@microeinhundert/kit-foundation';
import { Array, Effect, FileSystem, Option, pipe, Predicate, Record, Result, Schema, String, Struct } from 'effect';

import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { brokenLinkViolations, isSkipped } from '#src/features/structure/lib/markdown-links.ts';
import { declaredFile, type OptionsBase } from '#src/shared/lib/declared-file.ts';

/**
 * A lock file a skills installer writes, and the folder it installs the skills it lists into.
 */
const SkillsLockSchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: 'The path of the lock file, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.',
    examples: ['skills.lock'],
  }),
  folder: Schema.NonEmptyString.annotate({
    description: 'The folder that holds one folder per skill the lock lists, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.',
    examples: ['skills'],
  }),
});

/**
 * The installed skills a lock file lists by name, under its `skills`.
 */
const LockedSkillsSchema = Schema.Struct({
  skills: Schema.Record(Schema.String, Schema.Unknown),
});

/**
 * Decodes the text of a skills lock.
 */
const decodeLockedSkills = Schema.decodeEffect(Schema.fromJsonString(LockedSkillsSchema));

/**
 * The options of `broken-link`: the files and folders whose links it does not check, and the skills lock whose skills
 * it does not check.
 */
export const BrokenLinkOptionsSchema = Schema.Struct({
  skillsLock: SkillsLockSchema.annotate({
    description: "A skills lock file whose skills are installed content and not the repository's to fix: the links of their folders are not checked; none when absent.",
  }).pipe(Schema.optionalKey),
  skip: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: 'The files and folders whose Markdown links are not checked, each relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.',
      examples: [['vendor', 'CHANGELOG.md']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * The options of `broken-link`, decoded.
 */
export type BrokenLinkOptions = typeof BrokenLinkOptionsSchema.Type;

/**
 * The folders of the skills a lock lists, relative to the root; none when the lock is not there.
 */
const lockedFolders = Effect.fnUntraced(function* (base: OptionsBase, lock: typeof SkillsLockSchema.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* declaredFile(base, lock.file);
  const folder = yield* declaredFile(base, lock.folder);
  const exists = yield* fileSystem.exists(file.absolute);

  if (!exists) {
    return Array.empty<string>();
  }

  const text = yield* fileSystem.readFileString(file.absolute);
  const locked = yield* decodeLockedSkills(text);

  return Array.map(Record.keys(locked.skills), (name) => {
    return `${folder.relative}/${name}`;
  });
});

/**
 * The paths an entry skips, relative to the root: those its options name and the folders of the skills of its skills
 * lock.
 */
const skippedPaths = Effect.fnUntraced(function* (options: BrokenLinkOptions, base: OptionsBase) {
  const named = yield* Effect.forEach(
    options.skip,
    (skip) => {
      return Effect.map(declaredFile(base, skip), Struct.get('relative'));
    },
    {
      concurrency: 1,
    },
  );

  const locked = Predicate.isUndefined(options.skillsLock) ? Array.empty<string>() : yield* lockedFolders(base, options.skillsLock);

  return [...named, ...locked];
});

/**
 * Each way the local options skip more than the central ones: a skipped path the central options check, and a skills
 * lock they do not skip. Each path is read as the configuration file that writes it reads it, so the same text in two
 * folders is two paths.
 */
const brokenLinkLoosenings = (central: BrokenLinkOptions, local: BrokenLinkOptions, resolvers: LooseningResolvers): readonly string[] => {
  const centralSkips = Array.map(central.skip, resolvers.central);

  const skips = Array.filterMap(local.skip, (skip) => {
    if (isSkipped(pipe(resolvers.local(skip), String.replace(/\/+$/u, '')), centralSkips)) {
      return Result.failVoid;
    }

    return Result.succeed(`skips ${skip}, which the extended entry checks`);
  });

  const { skillsLock } = local;

  const sameLock =
    Predicate.isUndefined(skillsLock) ||
    Option.exists(Option.fromUndefinedOr(central.skillsLock), (lock) => {
      return resolvers.central(lock.file) === resolvers.local(skillsLock.file) && resolvers.central(lock.folder) === resolvers.local(skillsLock.folder);
    });

  if (sameLock) {
    return skips;
  }

  return [...skips, `skips the skills of ${skillsLock.file}, which the extended entry checks`];
};

/**
 * `broken-link`: every relative link of a Markdown file git tracks or does not ignore whose target no tracked file or
 * folder has, skipping web, mail, anchor-only and absolute links, the paths its options name and the skills of its
 * skills lock, and saying `git add` when the target exists but is untracked.
 */
export const BROKEN_LINK_CONSTRUCTOR = checkConstructor({
  loosenings: brokenLinkLoosenings,
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const skipped = yield* skippedPaths(options, {
          configFolder: entry.configFolder,
          root: context.root,
        });

        return brokenLinkViolations({
          files: context.files,
          paths: context.trackedPaths,
          skipped,
          untracked: context.untrackedPaths,
        });
      }),
    };
  },
  name: 'broken-link',
  options: BrokenLinkOptionsSchema,
});
