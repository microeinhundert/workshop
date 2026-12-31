import { Array, ByteSize, Function, Option, pipe, Schema } from 'effect';

/**
 * The ID of an artifact, by which the tools of a session know it.
 */
export const PageIdSchema = Schema.String.check(Schema.isUUID());

/**
 * A file of the page: the path it is served at, where it lies on this machine, and what tells it from another.
 */
const UploadedFileSchema = Schema.Struct({
  as: Schema.String,
  path: Schema.String,
  sha256: Schema.String,
});

/**
 * What a session uploads: the names are those the tool `publish_files` takes.
 */
const UploadSchema = Schema.Struct({
  files: Schema.Array(UploadedFileSchema),
  label: Schema.String,
  slug: PageIdSchema,
});

/**
 * An upload as the text a session reads.
 */
export const uploadText = Schema.encodeEffect(Schema.fromJsonString(UploadSchema));

/**
 * The most files one upload takes.
 */
const MOST_FILES = 256;

/**
 * The most one file may hold.
 */
const LARGEST_FILE = ByteSize.mebibytes(32);

/**
 * The most all files may hold together.
 */
const LARGEST_UPLOAD = ByteSize.mebibytes(64);

/**
 * A built file and how much it holds.
 */
interface BuiltFile {
  readonly as: string;
  readonly size: ByteSize.ByteSize;
}

/**
 * Why these files cannot be uploaded as they are; none where they can.
 */
export const uploadProblem = (files: readonly BuiltFile[]): Option.Option<string> => {
  const total = pipe(
    files,
    Array.map(({ size }) => {
      return size;
    }),
    Array.reduce(ByteSize.zero, ByteSize.sum),
  );

  const tooLarge = Array.findFirst(files, ({ size }) => {
    return ByteSize.isGreaterThan(size, LARGEST_FILE);
  });

  const isStartMissing = !Array.some(files, ({ as }) => {
    return as === 'index.html';
  });

  return pipe(
    Array.getSomes([
      Option.liftPredicate('The build has no index.html, which every upload needs.', Function.constant(isStartMissing)),
      Option.liftPredicate(`The build has ${files.length} files, and an upload takes ${MOST_FILES}.`, () => {
        return files.length > MOST_FILES;
      }),
      Option.map(tooLarge, ({ as, size }) => {
        return `${as} holds ${ByteSize.format(size)}, and a file may hold ${ByteSize.format(LARGEST_FILE)}.`;
      }),
      Option.liftPredicate(`The build holds ${ByteSize.format(total)}, and an upload takes ${ByteSize.format(LARGEST_UPLOAD)}.`, () => {
        return ByteSize.isGreaterThan(total, LARGEST_UPLOAD);
      }),
    ]),
    Array.head,
  );
};
