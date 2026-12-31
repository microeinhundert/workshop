import { taskVariables } from '@microeinhundert/effect-kit';
import { Array, Config, ConfigProvider, Effect, Option, pipe, String } from 'effect';

/**
 * The environment variable that holds the path every URL of the docs starts with: the base path
 * GitHub Pages serves the deployment under (`/name` for a repository's site, nothing for a user's),
 * which the workflow reads from the Pages configuration. It is the only place the docs learn it.
 */
const BASE_PATH_VARIABLE = 'DOCS_BASE_PATH';

/**
 * The origin GitHub Pages serves the docs at, the repository's custom domain, which the absolute URLs of canonical
 * links, Open Graph tags and the files for agents start with.
 */
export const PAGES_ORIGIN = 'https://microeinhundert.com';

/**
 * The path the repository's Storybook is served below the base path, which its `site-part.json` declares.
 */
const STORYBOOK_PATH = 'storybook/';

/**
 * Where a project's sub-site is served: the project's folder name below `projects/`, the path its URLs start with and
 * the absolute URL of its landing page; and where the Storybook of the repository is, beside the sub-site.
 */
export interface SiteLocation {
  readonly base: string;
  readonly project: string;
  readonly storybookBase: string;
  readonly storybookUrl: string;
  readonly url: string;
}

/**
 * A path with a slash at the start and at the end, `/` for none.
 */
export const withSlashes = (path: string) => {
  return pipe(path, String.trim, String.replace(/^\/*/u, '/'), String.replace(/\/*$/u, '/'));
};

/**
 * The base path of the deployment, with a slash at each end: the value of {@link BASE_PATH_VARIABLE},
 * `/` when unset. It is read from the program's own configuration, then from the runner of the task
 * the program runs as (`taskVariables`), so pages built under one base path are never taken for those
 * of another. A build configuration reads it with {@link environmentBasePath}.
 */
export const docsBasePath = Effect.gen(function* () {
  const configProvider = yield* ConfigProvider.ConfigProvider;

  const variables = taskVariables({
    environment: configProvider,
  });

  return yield* Config.String(BASE_PATH_VARIABLE).pipe(Config.withDefault('/'), Config.map(withSlashes), Effect.provideService(ConfigProvider.ConfigProvider, variables));
});

/**
 * The base path of the deployment as the environment gives it when a build configuration is made. Vite and React Router
 * load a configuration outside any application runtime and want its values at once, so the read runs its effect here,
 * each time a factory asks: nothing is read when this module loads.
 */
export const environmentBasePath = (): string => {
  return Effect.runSync(docsBasePath);
};

/**
 * The folder name below `projects/` of the docs app at the given folder
 * (`projects/<project>/apps/docs`), none for a folder that is not one.
 */
export const projectOf = (directory: string): Option.Option<string> => {
  const [projects, project, apps, docs] = pipe(directory, String.split('/'), Array.takeRight(4));

  if (projects !== 'projects' || apps !== 'apps' || docs !== 'docs') {
    return Option.none();
  }

  return Option.fromUndefinedOr(project);
};

/**
 * The root of the repository the docs app at the given folder belongs to:
 * four folders above it, since the app is `projects/<project>/apps/docs`.
 */
export const repositoryRootOf = (directory: string) => {
  return pipe(directory, String.split('/'), Array.dropRight(4), Array.join('/'));
};

/**
 * Where the sub-site of the docs app at the given folder is served below the given base path.
 */
export const siteLocation = (directory: string, basePath: string): SiteLocation => {
  const project = Option.getOrThrowWith(projectOf(directory), () => {
    return new Error(`${directory} is not a docs app of a project: the folder is projects/<project>/apps/docs.`);
  });

  const base = pipe(basePath, String.concat(project), String.concat('/'));
  const storybookBase = String.concat(basePath, STORYBOOK_PATH);

  return {
    base,
    project,
    storybookBase,
    storybookUrl: String.concat(PAGES_ORIGIN, storybookBase),
    url: String.concat(PAGES_ORIGIN, base),
  };
};
