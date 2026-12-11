import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { brokenLinkViolations, isSkipped } from '#src/features/structure/lib/markdown-links.ts';

/**
 * A lock file a skills installer writes, and the folder it installs the skills it lists into.
 */
const SkillsLockSchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: 'The path of the lock file, relative to the repository root.',
    examples: ['skills.lock'],
  }),
  folder: Schema.NonEmptyString.annotate({
    description: 'The folder, relative to the repository root, that holds one folder per skill the lock lists.',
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
      description: 'The files and folders, relative to the repository root, whose Markdown links are not checked.',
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
const lockedFolders = Effect.fnUntraced(function* (root: string, lock: typeof SkillsLockSchema.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, lock.file);
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return Array.empty<string>();
  }

  const text = yield* fileSystem.readFileString(file);
  const locked = yield* decodeLockedSkills(text);

  return Array.map(Record.keys(locked.skills), (name) => {
    return `${pipe(lock.folder, String.replace(/\/+$/u, ''))}/${name}`;
  });
});

/**
 * Each way the local options skip more than the central ones: a skipped path the central options check, and a skills
 * lock they do not skip.
 */
const brokenLinkLoosenings = (central: BrokenLinkOptions, local: BrokenLinkOptions): readonly string[] => {
  const skips = Array.filterMap(local.skip, (skip) => {
    if (isSkipped(pipe(skip, String.replace(/\/+$/u, '')), central.skip)) {
      return Result.failVoid;
    }

    return Result.succeed(`skips ${skip}, which the extended entry checks`);
  });

  const { skillsLock } = local;

  const sameLock =
    Predicate.isUndefined(skillsLock) ||
    Option.exists(Option.fromUndefinedOr(central.skillsLock), (lock) => {
      return lock.file === skillsLock.file && lock.folder === skillsLock.folder;
    });

  if (sameLock) {
    return skips;
  }

  return [...skips, `skips the skills of ${skillsLock.file}, which the extended entry checks`];
};

/**
 * `broken-link`: every relative link of a tracked Markdown file whose target no tracked file or folder has, skipping
 * web, mail, anchor-only and absolute links, the paths its options name and the skills of its skills lock, and saying
 * `git add` when the target exists but is untracked.
 */
export const BROKEN_LINK_CONSTRUCTOR = checkConstructor({
  loosenings: brokenLinkLoosenings,
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const locked = Predicate.isUndefined(options.skillsLock) ? Array.empty<string>() : yield* lockedFolders(context.root, options.skillsLock);

        return brokenLinkViolations({
          files: context.files,
          paths: context.trackedPaths,
          skipped: [...options.skip, ...locked],
          untracked: context.untrackedPaths,
        });
      }),
    };
  },
  name: 'broken-link',
  options: BrokenLinkOptionsSchema,
});
