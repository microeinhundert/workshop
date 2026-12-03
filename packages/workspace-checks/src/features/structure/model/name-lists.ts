import { Schema } from 'effect';

/**
 * A file allowed to hold a name the checks otherwise refuse there, with the reason it may.
 */
export const ListedPlaceSchema = Schema.Struct({
  file: Schema.String,
  reason: Schema.String,
});

/**
 * A consumption point: a file outside a project's folder that may name the project, because it consumes it (a
 * dependency entry, an import, a command, the project's own workflow, the glossary map), with the reason. A path that
 * ends in a slash names a folder, and covers every file below it (the pending changesets, which come and go).
 */
export const ConsumptionPointSchema = Schema.Struct({
  file: Schema.String,
  projects: Schema.Array(Schema.String),
  reason: Schema.String,
});

/**
 * A consumption point.
 */
export type ConsumptionPoint = typeof ConsumptionPointSchema.Type;

/**
 * A retired name and the folders, relative to the repository root, where it still names something real.
 */
export const RetiredNameSchema = Schema.Struct({
  allowedIn: Schema.Array(Schema.String),
  name: Schema.String,
});

/**
 * A retired name.
 */
export type RetiredName = typeof RetiredNameSchema.Type;

/**
 * The names the checks know besides the projects': the repository's name with the places it may appear, and the
 * retired names.
 */
export const NameListsSchema = Schema.Struct({
  consumptionPoints: Schema.Array(ConsumptionPointSchema),
  repository: Schema.Struct({
    name: Schema.String,
    places: Schema.Array(ListedPlaceSchema),
  }),
  retired: Schema.Array(RetiredNameSchema),
});

/**
 * The names the checks know besides the projects'.
 */
export type NameLists = typeof NameListsSchema.Type;
