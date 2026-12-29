import { Array, Filter, Option, pipe, String } from 'effect';

/**
 * A module of a project's source, whose first group is the project: what
 * a workspace of it holds in `src/`, so no test, no fixture and no page.
 */
const SOURCE_MODULE = /^projects\/([^/]+)\/(?:apps|packages)\/[^/]+\/src\//u;

/**
 * A project whose source changed and whose docs did not.
 */
export interface UndocumentedChange {
  /**
   * The folder a docs site of the project has its pages in, whether there is one or not.
   */
  readonly docs: string;
  /**
   * The changed modules of its source, in alphabetical order.
   */
  readonly modules: readonly string[];
  readonly project: string;
}

/**
 * A page of a project's docs site, whose first group is the project.
 */
const DOCS_PAGE = /^projects\/([^/]+)\/apps\/docs\/content\/docs\//u;

/**
 * The project of a path of the given form, none for any other path.
 */
const projectOf = (form: RegExp) => {
  return (path: string) => {
    return pipe(path, String.match(form), Option.flatMap(Array.get(1)));
  };
};

/**
 * The projects of the paths of the given form, each once.
 */
const projectsOf = (form: RegExp, paths: readonly string[]) => {
  return Array.dedupe(Array.filterMap(paths, Filter.fromPredicateOption(projectOf(form))));
};

/**
 * The projects, by the paths that changed in the repository, that have a
 * changed source module and no change below the folder of their docs' pages.
 */
export const undocumentedChanges = (changed: readonly string[]): readonly UndocumentedChange[] => {
  const sorted = Array.sort(changed, String.Order);
  const undocumented = Array.difference(projectsOf(SOURCE_MODULE, sorted), projectsOf(DOCS_PAGE, sorted));

  return Array.map(undocumented, (project) => {
    return {
      docs: `projects/${project}/apps/docs/content/docs`,
      modules: Array.filter(sorted, (path) => {
        return Option.contains(projectOf(SOURCE_MODULE)(path), project);
      }),
      project,
    };
  });
};

/**
 * What a project is told whose public surface changed without its docs, with the modules that did.
 */
export const behindText = ({ docs, modules, project }: UndocumentedChange) => {
  return Array.join([`${project}'s public surface changed, but ${docs} did not: update the pages there that cover it in the same change, or say in the hand-off why no doc changes. Changed:`, ...modules], '\n');
};
