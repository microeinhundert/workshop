import { Schema } from 'effect';

/**
 * The file beside the built pages that says what they were built from,
 * which the assembler of the site compares with the sources there are.
 */
export const BUILD_RECORD_FILE = 'sources.json';

/**
 * What a build read: the folders, each by its path from the
 * repository's root, and the hash of every file in them, one line each.
 */
const BuildRecordSchema = Schema.Struct({
  folders: Schema.Array(Schema.String),
  hashes: Schema.String,
});

/**
 * The text of a build's record.
 */
export const encodeBuildRecord = Schema.encodeEffect(
  Schema.fromJsonString(BuildRecordSchema, {
    space: 2,
  }),
);
