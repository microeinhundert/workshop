/**
 * The folder beside `content/docs/` the build copies the repository's own files into, which the pages embed through
 * `../../repository/<file>`: a count of `../` segments to the repository's root would break whenever the package moves,
 * and a link to the root would make a cycle for every tool that follows links. It is not generated into
 * `content/docs/`, which fumadocs reads page by page.
 */
export const REPOSITORY_FOLDER = 'repository';

/**
 * The repository's harness configuration, in the repository's root and in the folder of the copies.
 */
export const REPOSITORY_CONFIG = 'harness.config.ts';
