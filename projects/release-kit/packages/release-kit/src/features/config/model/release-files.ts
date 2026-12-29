// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Array, Function, Option, pipe, Predicate, Schema, String } from 'effect';

/**
 * A release file's name: letters, digits, `.`, `-`, `_` and `{version}`, with no period at either end.
 */
const FILE_NAME = /^(?!\.)(?:[A-Za-z0-9._-]|\{version\})+(?<!\.)$/u;

/**
 * Whether GitHub keeps a release file's name as it is, `{version}` in it standing for a version.
 */
export const isKeptName = (name: string) => {
  return FILE_NAME.test(name);
};

/**
 * The version's placeholder, which a path may hold as a name does.
 */
const VERSION_PLACEHOLDER = '{version}';

/**
 * The characters of a path that are kept for globs, so that they can get a meaning later: no configuration holds one
 * as itself. `{version}` is taken out before a path is tested.
 */
const GLOB_CHARACTER = /[*?[\]!{}\\]/u;

/**
 * The ending of a path that names a folder whatever lies there: a slash, or `.` after one.
 */
const FOLDER_ENDING = /\/\.?$/u;

/**
 * The name a release file is attached under, `{version}` standing for the version.
 */
const FileNameSchema = Schema.String.check(
  Schema.isPattern(FILE_NAME, {
    message: 'A release file’s name holds only letters, digits, `.`, `-`, `_` and `{version}`, and neither starts nor ends with `.`, since GitHub changes any other name: rename it',
  }),
).annotate({
  description: "The name the file is attached to the GitHub Release under, `{version}` standing for the version; letters, digits, `.`, `-` and `_`. A `pack`ed file's name ends in `.tar.gz`.",
  examples: ['widgets-{version}-linux-x64.tar.gz', 'schema.json'],
});

/**
 * The names a path walks through, without the empty ones and `.`, which lead nowhere.
 */
const pathNames = (path: string) => {
  return Array.filter(String.split(path, '/'), (name) => {
    return String.isNonEmpty(name) && name !== '.';
  });
};

/**
 * Whether a path may lead outside the folder it is relative to: it is
 * absolute, or climbs with `..`, which no path in the workspace needs.
 */
const mayLeaveFolder = (path: string) => {
  return pipe(path, String.startsWith('/')) || Array.contains(pathNames(path), '..');
};

/**
 * Whether a path holds a character that is kept for globs, or a placeholder other than `{version}`.
 */
const holdsGlob = (path: string) => {
  return GLOB_CHARACTER.test(String.replaceAll(path, VERSION_PLACEHOLDER, ''));
};

/**
 * What is wrong with a path of a release file, none where it names something in the workspace.
 */
const pathProblem = (path: string) => {
  if (holdsGlob(path)) {
    return `\`${path}\` holds one of the characters \`*\`, \`?\`, \`[\`, \`]\`, \`!\`, \`{\`, \`}\` and \`\\\`, which are kept for globs: name a file or a folder, and let the build put what is to be packed into one folder`;
  }

  if (mayLeaveFolder(path)) {
    return `\`${path}\` is absolute or climbs with \`..\`: name a path inside the workspace, relative to its folder`;
  }

  if (Array.isReadonlyArrayEmpty(pathNames(path))) {
    return `\`${path}\` is the workspace’s own folder: name the files and folders in it`;
  }

  return true;
};

/**
 * A path in the workspace, relative to its folder.
 */
const WorkspacePathSchema = Schema.String.check(Schema.makeFilter(pathProblem));

/**
 * The path of the one file attached as it is. Its description stands before the checks, which JSON Schema cannot
 * express: an annotation after one is dropped with it, and the docs' reference lacks it.
 */
const FilePathSchema = Schema.String.annotate({
  description: 'The one file to attach as it is, relative to the workspace, `{version}` standing for the version. A release file has either `file` or `pack`.',
  examples: ['dist/schema.json'],
}).check(
  Schema.makeFilter(pathProblem, undefined, true),
  Schema.makeFilter((path) => {
    if (!FOLDER_ENDING.test(path)) {
      return true;
    }

    return `\`${path}\` names a folder, and \`file\` attaches one file as it is: name the file, or pack the folder with \`pack\``;
  }),
);

/**
 * A name as the disks of macOS and Windows compare it, which take upper
 * and lower case, and the ways to write one letter, for one name.
 */
export const comparableName = (name: string) => {
  return pipe(name, String.normalize('NFC'), String.toLowerCase);
};

/**
 * The first name several entries of an archive go by where it is unpacked, their
 * own name without the folders before it; none where each has a name of its own.
 */
export const sharedEntryName = (paths: readonly string[]) => {
  const names = Array.map(paths, (path) => {
    return pipe(Array.last(pathNames(path)), Option.getOrElse(Function.constant('')));
  });

  return Array.findFirst(names, (name, index) => {
    return Array.some(Array.take(names, index), (earlier) => {
      return comparableName(earlier) === comparableName(name);
    });
  });
};

/**
 * The files and folders of one archive. A plain array with a check, not a non-empty one, so that a configuration can
 * make it with a `map`. It is described before its checks, as {@link FilePathSchema} is.
 */
const PackSchema = Schema.Array(WorkspacePathSchema)
  .annotate({
    description: "The files and folders to pack into one archive, relative to the workspace, `{version}` standing for the version; each lies at the archive's top level under its own name. A release file has either `file` or `pack`.",
    examples: [['dist/widgets', 'LICENSE']],
  })
  .check(
    Schema.isNonEmpty({
      message: '`pack` names nothing to pack: name at least one file or folder',
    }),
    Schema.makeFilter((paths) => {
      return Option.match(sharedEntryName(paths), {
        onNone: Function.constant(true),
        onSome: (name) => {
          return `\`pack\` names several entries called \`${name}\`, and each lies at the archive’s top level under its own name: rename one, or pack a folder that holds them all`;
        },
      });
    }),
  );

/**
 * The runner a file is built on: its label, or all the labels it
 * must have. A plain array with a check, as {@link PackSchema} is.
 */
const RunsOnSchema = Schema.Union([
  Schema.NonEmptyString,
  Schema.Array(Schema.NonEmptyString).check(
    Schema.isNonEmpty({
      message: '`runsOn` names no runner: name at least one label',
    }),
  ),
]).annotate({
  description: "The label of the macOS or Linux runner the file is built on, or a list of labels it must all have, as a workflow job's `runs-on` names it.",
  examples: ['macos-26'],
});

/**
 * Where a release file is built, when not by the workflow's build job: on a runner of its own, or by a person.
 */
const BuilderSchema = Schema.Union([
  Schema.Literal('person'),
  Schema.Struct({
    runsOn: RunsOnSchema,
  }),
]).annotate({
  description: "Where the file is built: `{ runsOn }` in a job of its own on that runner, `'person'` on a person's machine, who attaches it to the draft release; by the workflow's build job when absent.",
});

/**
 * The keys of a release file as they are written: `file` and `pack` both optional, of which a release file has one.
 */
const WrittenFileSchema = Schema.Struct({
  builder: BuilderSchema.pipe(Schema.optionalKey),
  buildScript: Schema.NonEmptyString.annotate({
    description: "The script of the workspace's manifest that builds the file, run as `npm run <script>` in the workspace's folder; when absent, the file is taken as it lies there.",
    examples: ['compile'],
  }).pipe(Schema.optionalKey),
  file: FilePathSchema.pipe(Schema.optionalKey),
  name: FileNameSchema,
  pack: PackSchema.pipe(Schema.optionalKey),
});

/**
 * A release file attached as it is.
 */
export interface PlainFile extends Omit<typeof WrittenFileSchema.Type, 'file' | 'pack'> {
  readonly file: string;
  readonly pack?: never;
}

/**
 * A release file packed from files and folders.
 */
export interface PackedFile extends Omit<typeof WrittenFileSchema.Type, 'file' | 'pack'> {
  readonly file?: never;
  readonly pack: readonly string[];
}

/**
 * A release file: one file of the workspace attached as it is, or files and folders of it packed into one archive.
 */
export type ReleaseFile = PackedFile | PlainFile;

/**
 * Whether a file as it is written has exactly one of `file` and `pack`.
 */
const isReleaseFile = (written: typeof WrittenFileSchema.Type): written is ReleaseFile => {
  return Predicate.isUndefined(written.file) !== Predicate.isUndefined(written.pack);
};

/**
 * A release file as a `files` target declares it:
 *
 * - `name`: the name it is attached under.
 * - `file` or `pack`: the one file it is, or the files and folders it is packed from.
 * - `builder`: where it is built, by the workflow's build job when absent.
 * - `buildScript`: the script of the workspace's manifest that builds it.
 *
 * Both of `file` and `pack`, or neither, is refused in one message,
 * where a union of the two forms would report what each of them lacks.
 */
export const ReleaseFileSchema = WrittenFileSchema.pipe(
  Schema.refine(isReleaseFile, {
    message: 'A release file names either `file` (one file, attached as it is) or `pack` (files and folders packed into one archive): give it exactly one of them',
  }),
).check(
  Schema.makeFilter(({ name, pack }) => {
    if (Predicate.isUndefined(pack) || pipe(name, String.endsWith('.tar.gz'))) {
      return true;
    }

    return {
      issue: 'The ending of a packed file’s name is its archive’s format, and release-kit packs `.tar.gz`: end the name with `.tar.gz`, or attach an archive a build script made with `file`',
      path: ['name'],
    };
  }),
);

/**
 * A name or path of a release file with the version in the place of `{version}`.
 */
export const withVersion = (text: string, version: string) => {
  return String.replaceAll(text, VERSION_PLACEHOLDER, version);
};
