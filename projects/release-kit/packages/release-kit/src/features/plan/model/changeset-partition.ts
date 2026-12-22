import { Array, Function, Option, pipe, Predicate } from 'effect';

import type { PendingChangeset, VersionBump } from '#src/shared/model/changeset.ts';

/**
 * A Project of the repository as the partition sees it: its name, the configuration file declaring it and the package
 * names of the workspaces its targets ship.
 */
export interface ProjectWorkspaces {
  readonly file: string;
  readonly name: string;
  readonly workspaces: readonly string[];
}

/**
 * The fix of a dependent bump across Projects.
 */
const DEPENDENT_FIX = 'ship dependent workspaces from one Project, or depend on a range the new versions stay within';

/**
 * The fix of a dependent bump across Projects that a prerelease train makes.
 */
const TRAIN_DEPENDENT_FIX = 'a prerelease leaves every `^` range, which would take the dependent into the train too; end the train (remove `prerelease`) or ship the dependent from this Project';

/**
 * The Projects whose targets ship the workspace of the given package name.
 */
const projectsShipping = (projects: readonly ProjectWorkspaces[], name: string) => {
  return Array.filter(projects, (project) => {
    return Array.contains(project.workspaces, name);
  });
};

/**
 * The package names a changeset names, each once.
 */
const namesOf = (changeset: PendingChangeset) => {
  return pipe(
    changeset.releases,
    Array.map((release) => {
      return release.name;
    }),
    Array.dedupe,
  );
};

/**
 * The package names, each in backticks, joined by commas.
 */
const listed = (names: readonly string[]) => {
  return pipe(
    names,
    Array.map((name) => {
      return `\`${name}\``;
    }),
    Array.join(', '),
  );
};

/**
 * The problem of a name shared by two Projects, reported once, at the second of them.
 */
const duplicateNameProblems = (projects: readonly ProjectWorkspaces[]): readonly string[] => {
  return Array.flatMap(projects, (project, index) => {
    const earlier = Array.findFirst(Array.take(projects, index), (other) => {
      return other.name === project.name;
    });

    return Option.match(earlier, {
      onNone: Function.constant([]),
      onSome: (other) => {
        return [`Two Projects are named \`${project.name}\`, in ${other.file} and ${project.file}: give each Project its own \`name\``];
      },
    });
  });
};

/**
 * The problem of a workspace two Projects ship, reported once, at the second of them.
 */
const sharedWorkspaceProblems = (projects: readonly ProjectWorkspaces[]): readonly string[] => {
  return Array.flatMap(projects, (project, index) => {
    return Array.flatMap(Array.dedupe(project.workspaces), (workspace) => {
      const earlier = Array.head(projectsShipping(Array.take(projects, index), workspace));

      return Option.match(earlier, {
        onNone: Function.constant([]),
        onSome: (other) => {
          return [`The workspace \`${workspace}\` is a target of two Projects, \`${other.name}\` (${other.file}) and \`${project.name}\` (${project.file}): ship it from one Project only`];
        },
      });
    });
  });
};

/**
 * The messages about the packages of one changeset that no Project ships, each saying what follows from it.
 */
const outsideMessages = (projects: readonly ProjectWorkspaces[], consequence: string) => {
  return (changeset: PendingChangeset): readonly string[] => {
    const outside = Array.filter(namesOf(changeset), (name) => {
      return !Array.isReadonlyArrayNonEmpty(projectsShipping(projects, name));
    });

    return Array.map(outside, (name) => {
      return `The changeset \`${changeset.id}\` names \`${name}\`, which no Project's targets ship: ${consequence}add a target for it to a Project or remove it from the changeset`;
    });
  };
};

/**
 * The problems of the packages of one changeset that no Project ships.
 */
const outsideProblems = (projects: readonly ProjectWorkspaces[], changeset: PendingChangeset): readonly string[] => {
  return outsideMessages(projects, '')(changeset);
};

/**
 * The plan's notices of the packages of pending changesets that no Project ships, one each: such a changeset belongs to
 * no Project, whose versioning leaves it pending, so it blocks no Project's plan (a workspace not yet released by
 * release-kit may have changesets pending); the pull request check still refuses it ({@link partitionProblems}).
 */
export const outsideNotices = (projects: readonly ProjectWorkspaces[], changesets: readonly PendingChangeset[]): readonly string[] => {
  return Array.flatMap(changesets, outsideMessages(projects, 'release-kit leaves it pending and versions none of it; '));
};

/**
 * The problem of a changeset naming packages of more than one Project.
 */
const spanningProblems = (projects: readonly ProjectWorkspaces[], changeset: PendingChangeset): readonly string[] => {
  const names = namesOf(changeset);

  const owners = Array.flatMap(projects, (project) => {
    const own = Array.filter(names, (name) => {
      return Array.contains(project.workspaces, name);
    });

    return Array.match(own, {
      onEmpty: Function.constant([]),
      onNonEmpty: (packages) => {
        return [`\`${project.name}\` (${listed(packages)})`];
      },
    });
  });

  if (!Predicate.isTupleOfAtLeast(owners, 2)) {
    return [];
  }

  const count = Predicate.isTupleOf(owners, 2) ? 'two' : String(owners.length);
  const named = `${Array.join(Array.initNonEmpty(owners), ', ')} and ${Array.lastNonEmpty(owners)}`;

  return [`The changeset \`${changeset.id}\` names packages of ${count} Projects, ${named}: split it into one changeset per Project`];
};

/**
 * The problems that make a shared `.changeset/` ambiguous for a Project's plan: those of {@link partitionProblems}
 * but a package no Project ships, which the plan notices instead ({@link outsideNotices}).
 */
export const planPartitionProblems = (projects: readonly ProjectWorkspaces[], changesets: readonly PendingChangeset[]): readonly string[] => {
  return [
    ...duplicateNameProblems(projects),
    ...sharedWorkspaceProblems(projects),
    ...Array.flatMap(changesets, (changeset) => {
      return spanningProblems(projects, changeset);
    }),
  ];
};

/**
 * The problems that make a shared `.changeset/` ambiguous, one message each, naming the changeset, workspace or Project
 * involved: two Projects of one name, a workspace two Projects ship, a changeset naming a package no Project ships and
 * a changeset naming packages of two Projects. An empty changeset belongs to no Project and is never a problem.
 */
export const partitionProblems = (projects: readonly ProjectWorkspaces[], changesets: readonly PendingChangeset[]): readonly string[] => {
  return [
    ...duplicateNameProblems(projects),
    ...sharedWorkspaceProblems(projects),
    ...Array.flatMap(changesets, (changeset) => {
      return [...outsideProblems(projects, changeset), ...spanningProblems(projects, changeset)];
    }),
  ];
};

/**
 * The changesets a Project's release pull request consumes: those whose packages all lie in its targets, and every
 * empty changeset, which belongs to no Project and is deleted by the next release pull request of any.
 */
export const projectChangesets = (project: ProjectWorkspaces, changesets: readonly PendingChangeset[]): readonly PendingChangeset[] => {
  return Array.filter(changesets, (changeset) => {
    return Array.every(changeset.releases, (release) => {
      return Array.contains(project.workspaces, release.name);
    });
  });
};

/**
 * The Project being versioned, and the tag of its prerelease train while one runs.
 */
export interface ProjectVersioning {
  readonly prerelease: Option.Option<string>;
  readonly project: ProjectWorkspaces;
}

/**
 * The problem of a bump of a package outside the Project being versioned, in its prerelease train while one runs.
 */
const bumpProblem = (projects: readonly ProjectWorkspaces[], { prerelease, project }: ProjectVersioning) => {
  return (bump: VersionBump): readonly string[] => {
    if (Array.contains(project.workspaces, bump.name)) {
      return [];
    }

    const shipper = Option.match(Array.head(projectsShipping(projects, bump.name)), {
      onNone: Function.constant('no Project ships'),
      onSome: (owner) => {
        return `the Project \`${owner.name}\` ships`;
      },
    });

    return Option.match(prerelease, {
      onNone: () => {
        return [`Versioning \`${project.name}\` bumps \`${bump.name}\`, a dependent of its packages that ${shipper}: ${DEPENDENT_FIX}`];
      },
      onSome: (tag) => {
        return [`Versioning \`${project.name}\` in its \`${tag}\` prerelease train bumps \`${bump.name}\`, a dependent of its packages that ${shipper}: ${TRAIN_DEPENDENT_FIX}`];
      },
    });
  };
};

/**
 * The problems of versioning a Project with the given bumps, in its prerelease train while one runs: each bump of a
 * package outside its targets, a dependent Changesets bumps across Projects, names the package and the Project that
 * ships it. A prerelease takes every dependent's `^` range out of range, so in a train any dependent in another Project
 * is refused, naming the train.
 */
export const bumpProblems = (projects: readonly ProjectWorkspaces[], versioning: ProjectVersioning, bumps: readonly VersionBump[]): readonly string[] => {
  return Array.flatMap(bumps, bumpProblem(projects, versioning));
};
