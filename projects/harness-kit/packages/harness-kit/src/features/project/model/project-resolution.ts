import { Array, Function, Option, Record } from 'effect';

import type { Project, ProjectCatalog, ProjectEntry, ProjectGroup, ProjectKind } from '#src/features/project/model/project-catalog.ts';

/**
 * The defaults of a kind a valid catalog does not declare: none, which a valid catalog never needs.
 */
const NO_KIND: ProjectKind = {};

/**
 * The fields of a group a valid catalog does not declare: none, which a valid catalog never needs.
 */
const NO_GROUP: ProjectGroup = {};

/**
 * The stack of a listed project: none for a stackless kind, else its own, else its kind's default; the files of the
 * repository never override it.
 */
const stackOf = (entry: ProjectEntry, kind: ProjectKind) => {
  if (kind.stackless === true) {
    return Option.none<string>();
  }

  return Option.orElse(Option.fromUndefinedOr(entry.stack), () => {
    return Option.fromUndefinedOr(kind.stack);
  });
};

/**
 * The fields a project takes from its group, each none where the group does not set it.
 */
const groupFields = (group: ProjectGroup) => {
  return {
    docs: {
      space: Option.fromUndefinedOr(group.docs?.space),
    },
    errors: {
      project: Option.fromUndefinedOr(group.errors?.project),
    },
    notify: {
      channel: Option.fromUndefinedOr(group.notify?.channel),
    },
    tracker: {
      projects: group.tracker?.projects ?? [],
    },
  };
};

/**
 * The lists a project takes from its kind where it does not set them, each empty where neither does.
 */
const kindLists = (entry: ProjectEntry, kind: ProjectKind) => {
  return {
    deployBranches: entry.deployBranches ?? kind.deployBranches ?? [],
    gates: entry.gates ?? kind.gates ?? [],
  };
};

/**
 * A listed project with its kind's defaults and its group's fields filled in.
 */
const resolveEntry = (catalog: ProjectCatalog, entry: ProjectEntry): Project => {
  const kind = Option.getOrElse(Record.get(catalog.kinds, entry.kind), Function.constant(NO_KIND));
  const group = Option.getOrElse(Record.get(catalog.groups, entry.group), Function.constant(NO_GROUP));

  return {
    ...groupFields(group),
    ...kindLists(entry, kind),
    deprecated: entry.deprecated ?? false,
    group: entry.group,
    kind: entry.kind,
    name: entry.name,
    reviewGate: entry.reviewGate ?? false,
    stack: stackOf(entry, kind),
  };
};

/**
 * The project a valid catalog lists under the given name, resolved; none when no project has that name (an excluded
 * name included).
 */
export const projectOf = (catalog: ProjectCatalog, name: string) => {
  return Option.map(
    Array.findFirst(catalog.projects, (entry) => {
      return entry.name === name;
    }),
    (entry) => {
      return resolveEntry(catalog, entry);
    },
  );
};
