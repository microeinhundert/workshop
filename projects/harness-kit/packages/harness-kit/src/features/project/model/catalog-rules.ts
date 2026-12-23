import { Array, Inspectable, Option, pipe, Predicate, Record, Result, type Schema, SchemaIssue, String } from 'effect';
import type { StandardSchemaV1 } from 'effect/StandardSchema';

import { decodeProjectCatalog, type ProjectCatalog, type ProjectEntry, type ProjectKind } from '#src/features/project/model/project-catalog.ts';
import { stackNames, type Stacks } from '#src/features/project/model/stacks.ts';

/**
 * Formats a decoding issue as the list of its leaves, each with its path.
 */
const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * One segment of the path of a decoding issue: a key or an index, or the object that holds it.
 */
type IssueSegment = PropertyKey | StandardSchemaV1.PathSegment;

/**
 * The key or index of one segment of an issue's path.
 */
const segmentKey = (segment: IssueSegment) => {
  if (Predicate.isObject(segment)) {
    return segment.key;
  }

  return segment;
};

/**
 * One segment of an issue's path as a catalog's reader writes it: `[2]` for an index, `.name` for a key.
 */
const renderSegment = (segment: IssueSegment) => {
  const key = segmentKey(segment);

  if (Predicate.isNumber(key)) {
    return `[${key}]`;
  }

  return `.${Inspectable.toStringUnknown(key)}`;
};

/**
 * Where an issue is in a catalog: its path, such as `projects[2].gates` or `kinds.tool.stack`.
 */
const placeOf = (path: readonly IssueSegment[]) => {
  return pipe(Array.map(path, renderSegment), Array.join(''), String.replace(/^\./u, ''));
};

/**
 * The problems of a catalog that does not decode, one line each.
 */
const schemaProblems = (issue: SchemaIssue.Issue) => {
  return Array.map(formatIssue(issue).issues, (leaf) => {
    return `${placeOf(leaf.path ?? [])}: ${leaf.message}`;
  });
};

/**
 * The names listed more than once across the projects and the excluded names.
 */
const repeatedNames = (catalog: ProjectCatalog) => {
  const names = Array.appendAll(
    Array.map(catalog.projects, (project) => {
      return project.name;
    }),
    catalog.excluded ?? [],
  );

  const repeated = Array.dedupe(
    Array.filter(names, (name, index) => {
      return Array.contains(Array.take(names, index), name);
    }),
  );

  return Array.map(repeated, (name) => {
    return `project ${name}: the name is listed more than once across projects and excluded`;
  });
};

/**
 * The problem of a stack a catalog names that the configuration does not declare.
 */
const unknownStack = (where: string, stack: string | undefined, stacks: Stacks) => {
  if (Predicate.isUndefined(stack) || Record.has(stacks, stack)) {
    return Array.empty<string>();
  }

  return [`${where}: the stack ${stack} is not a configured stack (${stackNames(stacks)})`];
};

/**
 * The problems of one kind: a default stack that is unknown, or given to a stackless kind.
 */
const kindProblems = (stacks: Stacks) => {
  return ([name, kind]: readonly [string, ProjectKind]) => {
    const where = `kind ${name}`;

    if (kind.stackless === true && Predicate.isNotUndefined(kind.stack)) {
      return [`${where}: a stackless kind takes no stack default`];
    }

    return unknownStack(where, kind.stack, stacks);
  };
};

/**
 * The problems of a project's stack: one on a project of a stackless kind, an unknown one, or none at all where its
 * kind has no default.
 */
const projectStackProblems = (project: ProjectEntry, kind: ProjectKind, stacks: Stacks) => {
  const where = `project ${project.name}`;

  if (kind.stackless === true) {
    if (Predicate.isUndefined(project.stack)) {
      return Array.empty<string>();
    }

    return [`${where}: a project of the stackless kind ${project.kind} takes no stack`];
  }

  if (Predicate.isUndefined(project.stack ?? kind.stack)) {
    return [`${where}: no stack; give the project a stack, or its kind ${project.kind} a default stack`];
  }

  return unknownStack(where, project.stack, stacks);
};

/**
 * The problems of one project: a group or kind the catalog does not declare, and the problems of its stack.
 */
const projectProblems = (catalog: ProjectCatalog, stacks: Stacks) => {
  return (project: ProjectEntry) => {
    const where = `project ${project.name}`;
    const group = Record.has(catalog.groups, project.group) ? [] : [`${where}: the group ${project.group} is not declared in groups`];

    const kind = Option.match(Record.get(catalog.kinds, project.kind), {
      onNone: () => {
        return [`${where}: the kind ${project.kind} is not declared in kinds`];
      },
      onSome: (declared) => {
        return projectStackProblems(project, declared, stacks);
      },
    });

    return Array.appendAll(group, kind);
  };
};

/**
 * Checks a written project catalog against its schema and its rules, with the configuration's stacks: unique names
 * across projects and excluded, declared groups and kinds, and stack resolution (a known stack from the project or its
 * kind's default, none for a stackless kind). Fails with every problem, one line each.
 */
export const requireValidCatalog = (input: Schema.Json, stacks: Stacks): Result.Result<ProjectCatalog, readonly string[]> => {
  return Result.flatMap(
    Result.mapError(decodeProjectCatalog(input), (error) => {
      return schemaProblems(error.issue);
    }),
    (catalog) => {
      const problems = [...repeatedNames(catalog), ...Array.flatMap(Record.toEntries(catalog.kinds), kindProblems(stacks)), ...Array.flatMap(catalog.projects, projectProblems(catalog, stacks))];

      return Array.match(problems, {
        onEmpty: () => {
          return Result.succeed(catalog);
        },
        onNonEmpty: Result.fail,
      });
    },
  );
};
