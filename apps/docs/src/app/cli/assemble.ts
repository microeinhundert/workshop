import { TYPEFACE_DIRECTORY } from '@microeinhundert/site-look/typeface';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { NoDocumentedProjects, ProjectMetadataMissing } from '#src/app/cli/assemble-failures.ts';
import { keepOutOfSearch } from '#src/app/cli/no-index.ts';
import { LANDING_FILE, landingPage, LLMS_FILE, NOT_FOUND_FILE, notFoundPage, type RootFiles, rootLlms } from '#src/app/cli/root-files.ts';
import { FONTS_FOLDER, rootStylesheet } from '#src/app/cli/root-style.ts';
import { type ReadySitePart, siteParts } from '#src/app/cli/site-parts.ts';
import { docsBasePath, projectOf } from '#src/app/vite/site-location.ts';
import { type DeployedRelease, encodeDeployedReleases, RELEASES_FILE } from '#src/shared/model/covered-release.ts';
import { decodeProjectMetadata, PROJECT_METADATA_FILE, type ProjectMetadata } from '#src/shared/model/project-metadata.ts';

/**
 * Where the docs app of every project lives, below the repository's root: the
 * folder convention that makes a project's docs appear with no edit to the shell.
 */
const DOCS_APP_GLOB = 'projects/*/apps/docs/package.json';

/**
 * A project whose docs are built: the folder of its docs app,
 * what it says of itself and the folder of its built sub-site.
 */
export interface DocumentedProject {
  readonly directory: string;
  readonly metadata: ProjectMetadata;
  readonly pages: string;
}

/**
 * The metadata the project's build wrote beside its pages, failing with what builds it when there is none.
 */
const builtMetadata = Effect.fn('builtMetadata')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(directory, 'dist', PROJECT_METADATA_FILE);

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.catchReason('PlatformError', 'NotFound', (cause) => {
      return Effect.fail(
        ProjectMetadataMissing.make({
          cause,
          message: `${file} is missing beside the built pages: build the docs app again (npm run build in ${directory}), which writes it.`,
        }),
      );
    }),
  );

  return yield* decodeProjectMetadata(text);
});

/**
 * The project's built docs, none when it has not built any: the folder of its docs app is `directory`.
 */
const documentedProject = Effect.fn('documentedProject')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pages = path.join(directory, 'dist', 'pages');
  const built = yield* fileSystem.exists(pages);
  const project = projectOf(directory);

  if (!built || Option.isNone(project)) {
    return Option.none<DocumentedProject>();
  }

  const metadata = yield* builtMetadata(directory);

  return Option.some<DocumentedProject>({
    directory,
    metadata: {
      ...metadata,
      project: project.value,
    },
    pages,
  });
});

/**
 * The projects with built docs below the repository's root, sorted by name: every `projects/<project>/apps/docs` the
 * convention finds; a project without such an app, or whose app has no `dist/pages`, is skipped.
 */
export const documentedProjects = Effect.fn('documentedProjects')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const manifests = yield* fileSystem.glob(DOCS_APP_GLOB, {
    root,
  });

  const found = yield* Effect.forEach(
    Array.sort(manifests, String.Order),
    (manifest) => {
      return documentedProject(path.join(root, path.dirname(manifest)));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(found);
});

/**
 * Writes one file of the deployment's root.
 */
const writeRootFile = Effect.fn('writeRootFile')(function* (out: string, name: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.writeFileString(path.join(out, name), text);
});

/**
 * The release each sub-site describes, for the projects that publish a package.
 */
const deployedReleases = (projects: readonly ProjectMetadata[]): readonly DeployedRelease[] => {
  return Array.flatMap(projects, ({ project, release }) => {
    return pipe(
      Option.fromUndefinedOr(release),
      Option.map((covered) => {
        return {
          ...covered,
          project,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * Writes the files beside the sub-sites: the page that lists the projects and the other parts, the index for agents,
 * the page for a path with no file and the list of the releases the sub-sites describe.
 */
const writeRootFiles = Effect.fn('writeRootFiles')(function* (out: string, files: RootFiles) {
  const { basePath, projects } = files;
  const stylesheet = yield* rootStylesheet(basePath);
  const releases = yield* encodeDeployedReleases(deployedReleases(projects));

  yield* writeRootFile(out, LANDING_FILE, landingPage(files, stylesheet));
  yield* writeRootFile(out, LLMS_FILE, rootLlms(files));
  yield* writeRootFile(out, NOT_FOUND_FILE, notFoundPage(basePath, stylesheet));
  yield* writeRootFile(out, RELEASES_FILE, `${releases}\n`);
});

/**
 * Copies the typeface the root pages set their text in, with its license, to `<out>/fonts/`.
 */
const copyFonts = Effect.fn('copyFonts')(function* (out: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.copy(TYPEFACE_DIRECTORY, path.join(out, FONTS_FOLDER));
});

/**
 * A folder of the deployment and the built pages that are served in it.
 */
interface ServedFolder {
  readonly folder: string;
  readonly pages: string;
}

/**
 * What the deployment serves in a folder each: the projects' sub-sites and the other parts of the site.
 */
const servedFolders = (projects: readonly DocumentedProject[], parts: readonly ReadySitePart[]): readonly ServedFolder[] => {
  const subSites = Array.map(projects, ({ metadata, pages }) => {
    return {
      folder: metadata.project,
      pages,
    };
  });

  const others = Array.map(parts, ({ pages, part }) => {
    return {
      folder: part.path,
      pages,
    };
  });

  return Array.appendAll(subSites, others);
};

/**
 * Copies the built pages of each folder to that folder of an empty `out`.
 */
const copyFolders = Effect.fn('copyFolders')(function* (out: string, served: readonly ServedFolder[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.remove(out, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.makeDirectory(out, {
    recursive: true,
  });

  yield* Effect.forEach(
    served,
    ({ folder, pages }) => {
      return fileSystem.copy(pages, path.join(out, folder));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Assembles the deployment in `out`: each project's built sub-site copied to `<out>/<project>/`, each shared
 * app that is a part of the site to its path ({@link siteParts}), the page that lists them at `/`, the root
 * `llms.txt` that indexes them, the page for a path with no file and the typeface those pages are set in.
 * Every page is kept out of search engines ({@link keepOutOfSearch}), so there is no sitemap. `basePath` is
 * the path the deployment is served under, with a slash at each end. It fails when no project has built
 * docs, a part is not ready or a page has no head, and returns the path of everything it assembled.
 */
export const assemble = Effect.fn('assemble')(function* (root: string, out: string, basePath: string) {
  const projects = yield* documentedProjects(root);

  if (Array.isReadonlyArrayEmpty(projects)) {
    return yield* NoDocumentedProjects.make({
      message: `no projects/*/apps/docs below ${root} has built docs (dist/pages): build them first, with npm run build at the root.`,
    });
  }

  const parts = yield* siteParts(root);
  const served = servedFolders(projects, parts);

  yield* copyFolders(out, served);
  yield* copyFonts(out);
  yield* writeRootFiles(out, {
    basePath,
    parts: Array.map(parts, ({ part }) => {
      return part;
    }),
    projects: Array.map(projects, ({ metadata }) => {
      return metadata;
    }),
  });
  yield* keepOutOfSearch(out);

  return Array.map(served, ({ folder }) => {
    return folder;
  });
});

/**
 * Assembles the deployment in `out` like {@link assemble}, under the base
 * path the configuration gives (`docsBasePath`), read when the program runs.
 */
export const assembleDeployment = Effect.fn('assembleDeployment')(function* (root: string, out: string) {
  const basePath = yield* docsBasePath;

  return yield* assemble(root, out, basePath);
});
