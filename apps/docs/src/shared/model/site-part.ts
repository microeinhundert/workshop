import { Schema } from 'effect';

/**
 * The file by which a shared app (`apps/<app>`) declares itself a part of the site beside the projects' docs, in the
 * app's folder.
 */
export const SITE_PART_FILE = 'site-part.json';

/**
 * The file below such an app's `dist/` that its build writes beside `pages/`: what the pages were built from.
 */
export const BUILD_RECORD_FILE = 'sources.json';

/**
 * A folder below the site's root, as its name stands in an address: no slash, no dot and nothing to be escaped.
 */
const SitePath = Schema.String.check(Schema.isPattern(/^[a-z\d]+(?:-[a-z\d]+)*$/u));

/**
 * What a shared app says of itself as a part of the site: the path it is served below, and the title and description
 * the first page lists it by.
 */
const SitePartSchema = Schema.Struct({
  description: Schema.String,
  path: SitePath,
  title: Schema.String,
});

/**
 * What a shared app says of itself as a part of the site.
 */
export type SitePart = typeof SitePartSchema.Type;

/**
 * What a part's build read: the folders, each by its path from the repository's root, and the hash of every file in
 * them, one line each.
 */
const BuildRecordSchema = Schema.Struct({
  folders: Schema.Array(Schema.String),
  hashes: Schema.String,
});

/**
 * A part read from the text of its declaration.
 */
export const decodeSitePart = Schema.decodeEffect(Schema.fromJsonString(SitePartSchema));

/**
 * The record of a part's build read from the text of its file.
 */
export const decodeBuildRecord = Schema.decodeEffect(Schema.fromJsonString(BuildRecordSchema));
