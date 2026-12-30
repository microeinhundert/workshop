import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Filter, Option, pipe, Record, Tuple } from 'effect';

import { BOUNDARIES, type Boundary, boundaryOf, dependencyNames, mayDependOn } from '#src/features/workspace/lib/workspace-boundaries.ts';

/**
 * The boundary of each workspace that names a known one, by its package name.
 */
type BoundariesByName = { readonly [Name in string]: Boundary };

/**
 * Names in backticks, separated by commas.
 */
const quoted = (names: readonly string[]): string => {
  return `\`${Array.join(names, '`, `')}\``;
};

/**
 * The boundaries of the workspaces that name one, by package name.
 */
const boundariesByName = ({ files, workspaces }: CheckContext): BoundariesByName => {
  const texts = Record.fromIterableWith(files, ({ path, text }) => {
    return Tuple.make(path, text);
  });

  return pipe(
    workspaces,
    Array.filterMap(
      Filter.fromPredicateOption(({ folder, name }: Workspace) => {
        return pipe(
          Record.get(texts, `${folder}/package.json`),
          Option.flatMap(boundaryOf),
          Option.map((boundary) => {
            return Tuple.make(name, boundary);
          }),
        );
      }),
    ),
    Record.fromEntries,
  );
};

/**
 * The finding of a workspace whose manifest names no known boundary.
 */
const unboundedFinding = ({ folder }: Workspace): Finding => {
  return {
    fix: `Give ${folder}/package.json the \`boundary\` that says what the package is, one of ${quoted(Array.map(BOUNDARIES.toEntries(), Tuple.get(0)))} (docs/agents/repository-structure.md).`,
    message: `${folder}/package.json names no known \`boundary\`, so nothing says which packages it may depend on and which may depend on it.`,
    subject: folder,
  };
};

/**
 * The findings of a workspace's dependencies on workspaces its boundary does not reach. A dependency
 * without a known boundary is left out, since that workspace has a finding of its own.
 */
const crossingFindings = ({ folder, manifest, name }: Workspace, boundary: Boundary, boundaries: BoundariesByName): readonly Finding[] => {
  const allowed = quoted(BOUNDARIES.get(boundary));

  return Array.filterMap(
    dependencyNames(manifest),
    Filter.fromPredicateOption((dependency: string) => {
      return pipe(
        Record.get(boundaries, dependency),
        Option.filter((reached) => {
          return !mayDependOn(boundary, reached);
        }),
        Option.map((reached): Finding => {
          return {
            fix: `Remove ${dependency} from ${folder}/package.json, or move what both packages need into one with a boundary of ${allowed}.`,
            message: `${name} has the boundary \`${boundary}\`, which may depend on ${allowed} alone, devDependencies included, but it depends on ${dependency}, which has the boundary \`${reached}\`.`,
            subject: `${folder} ${dependency}`,
          };
        }),
      );
    }),
  );
};

/**
 * Builds the `workspace-boundaries` Check: every workspace names in the `boundary` of its
 * `package.json` what it is, and depends only on workspaces of the boundaries that one may reach
 * ({@link BOUNDARIES}), whatever the kind of dependency. It reports each workspace without a known
 * boundary by its folder, and each dependency that crosses one by the folder and the package it names.
 */
export const WORKSPACE_BOUNDARIES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const boundaries = boundariesByName(context);

        return Effect.succeed(
          Array.flatMap(context.workspaces, (workspace) => {
            return Option.match(Record.get(boundaries, workspace.name), {
              onNone: () => {
                return [unboundedFinding(workspace)];
              },
              onSome: (boundary) => {
                return crossingFindings(workspace, boundary, boundaries);
              },
            });
          }),
        );
      },
    };
  },
  name: 'workspace-boundaries',
  options: NoOptionsSchema,
});
