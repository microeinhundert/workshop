import { Schema } from 'effect';

/**
 * The file below a docs app's `dist/` that its build writes beside `pages/`: what the landing page of the documented
 * projects lists the project by.
 */
export const PROJECT_METADATA_FILE = 'project.json';

/**
 * What a project's build says of its sub-site: its folder name below `projects/` (the path it is served under), its title
 * and its description.
 */
export const ProjectMetadata = Schema.Struct({
  description: Schema.String,
  project: Schema.String,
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
