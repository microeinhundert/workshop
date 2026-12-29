// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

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
 * The options of `broken-link`: which files it reads, which web addresses are the repository's own, the files and
 * folders whose links it does not check, and the skills lock whose skills it does not check.
 */
const BrokenLinkOptionsSchema = Schema.Struct({
  extensions: Schema.Array(Schema.NonEmptyString.check(Schema.isStartingWith('.')))
    .annotate({
      description: "The endings of the files whose links are checked, each with its dot; `['.md']` when absent.",
      examples: [['.md', '.mdx']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['.md']))),
  repositoryUrls: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "The web addresses under which the repository's own files are read, up to the root folder: a link below one is checked like a relative link; none when absent.",
      examples: [['https://github.com/acme/shop/blob/main', 'https://github.com/acme/shop/tree/main']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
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
type BrokenLinkOptions = typeof BrokenLinkOptionsSchema.Type;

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
 * The paths an entry skips, relative to the root: those its
 * options name and the folders of the skills of its skills lock.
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
 * What the extended entry reads and the extending one leaves out: the endings of files and the addresses.
 */
const unreadLoosenings = (central: BrokenLinkOptions, local: BrokenLinkOptions): readonly string[] => {
  const extensions = Array.map(Array.difference(central.extensions, local.extensions), (extension) => {
    return `leaves out the links of ${extension} files, which the extended entry checks`;
  });

  const addresses = Array.map(Array.difference(central.repositoryUrls, local.repositoryUrls), (url) => {
    return `leaves out the links below ${url}, which the extended entry checks`;
  });

  return [...extensions, ...addresses];
};

/**
 * Each way the local options check less than the central ones: an ending or an address they leave out, a skipped path
 * the central options check, and a skills lock they do not skip. Each path is read as the configuration file that
 * writes it reads it, so the same text in two folders is two paths.
 */
const brokenLinkLoosenings = (central: BrokenLinkOptions, local: BrokenLinkOptions, resolvers: LooseningResolvers): readonly string[] => {
  const centralSkips = Array.map(central.skip, resolvers.central);

  const skips = Array.filterMap(local.skip, (skip) => {
    if (isSkipped(pipe(resolvers.local(skip), String.replace(/\/+$/u, '')), centralSkips)) {
      return Result.failVoid;
    }

    return Result.succeed(`skips ${skip}, which the extended entry checks`);
  });

  const loosened = [...unreadLoosenings(central, local), ...skips];

  const { skillsLock } = local;

  const sameLock =
    Predicate.isUndefined(skillsLock) ||
    Option.exists(Option.fromUndefinedOr(central.skillsLock), (lock) => {
      return resolvers.central(lock.file) === resolvers.local(skillsLock.file) && resolvers.central(lock.folder) === resolvers.local(skillsLock.folder);
    });

  if (sameLock) {
    return loosened;
  }

  return [...loosened, `skips the skills of ${skillsLock.file}, which the extended entry checks`];
};

/**
 * `broken-link`: every link of a Markdown file git tracks or does not ignore, written in Markdown or in HTML, whose
 * target no tracked file or folder has, and every reference-style link whose label the file does not define. It skips
 * mail, anchor-only and absolute links, the web links that are no address of the repository's own files, the paths its
 * options name and the skills of its skills lock, and says `git add` when the target exists but is untracked.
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
          extensions: options.extensions,
          files: context.files,
          paths: context.trackedPaths,
          repositoryUrls: options.repositoryUrls,
          skipped,
          untracked: context.untrackedPaths,
        });
      }),
    };
  },
  name: 'broken-link',
  options: BrokenLinkOptionsSchema,
});
