import { Schema } from 'effect';

import { CoveredRelease } from '#src/shared/model/covered-release.ts';

/**
 * The file below a docs app's `dist/` that its build writes beside `pages/`: what the landing page of the documented
 * projects lists the project by.
 */
export const PROJECT_METADATA_FILE = 'project.json';

/**
 * What a project's build says of its sub-site: its folder name below `projects/` (the path it is served under), its
 * title and its description, and the release its pages describe, left out for a project that publishes no package. A
 * build of an older shell wrote no release, and the deployment's step that builds a sub-site from its release commit
 * adds it (`releasedBuilds`).
 */
export const ProjectMetadata = Schema.Struct({
  description: Schema.String,
  project: Schema.String,
  release: CoveredRelease.pipe(Schema.optionalKey),
  title: Schema.String,
});

/**
 * What a project's build says of its sub-site.
 */
export type ProjectMetadata = typeof ProjectMetadata.Type;

/**
 * The text of a project's metadata file.
 */
export const encodeProjectMetadata = Schema.encodeEffect(
  Schema.fromJsonString(ProjectMetadata, {
    space: 2,
  }),
);

/**
 * A project's metadata read from the text of its file.
 */
export const decodeProjectMetadata = Schema.decodeEffect(Schema.fromJsonString(ProjectMetadata));
