import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashMap, Number, Option, Order, pipe, Result, String, Tuple } from 'effect';

/**
 * How to fix a README whose second-level headings stray from the convention.
 */
const FIX = 'Give the README only the second-level headings docs/conventions/documentation.md#the-parts-of-a-readme lists for it, in that order; put anything else under one of them as a subsection.';

/**
 * A kind of README the convention lays out: what it calls it and the second-level headings it allows, in their order.
 */
interface ReadmeKind {
  readonly headings: readonly [string, ...string[]];
  readonly label: string;
}

/**
 * A workspace's README, a package's or an app's.
 */
const WORKSPACE: ReadmeKind = {
  headings: ['Usage', 'Documentation', 'Reference', 'Limits', 'Development', 'License'],
  label: 'workspace README',
};

/**
 * A project's README, and the root's.
 */
const PROJECT: ReadmeKind = {
  headings: ['Workspaces', 'Usage', 'Development', 'Knowledge'],
  label: 'project README',
};

/**
 * The second-level headings of a Markdown text, in their order, leaving out lines inside a fenced code block.
 */
const secondLevelHeadings = (text: string): readonly string[] => {
  const lines = String.split(text, '\n');

  const fenced = Array.scan(lines, false, (inside, line) => {
    if (pipe(line, String.trimStart, String.startsWith('```'))) {
      return !inside;
    }

    return inside;
  });

  return Array.filterMap(Array.zip(lines, Array.drop(fenced, 1)), ([line, inside]) => {
    if (inside || !pipe(line, String.startsWith('## '))) {
      return Result.failVoid;
    }

    return Result.succeed(pipe(line, String.slice(3), String.trim));
  });
};

/**
 * The comma list of a kind's headings, its last one joined by "and".
 */
const listed = (headings: readonly [string, ...string[]]) => {
  return `${Array.join(Array.initNonEmpty(headings), ', ')} and ${Array.lastNonEmpty(headings)}`;
};

/**
 * What is wrong with a README's headings for its kind: the first heading the kind does not have, else the first one out
 * of the kind's order; nothing when they follow it.
 */
const headingProblem = (path: string, text: string, kind: ReadmeKind): Option.Option<string> => {
  const headings = secondLevelHeadings(text);
  const order = `${listed(kind.headings)}, in that order`;

  const stray = Array.findFirst(headings, (heading) => {
    return !Array.contains(kind.headings, heading);
  });

  if (Option.isSome(stray)) {
    return Option.some(`${path} has the heading "${stray.value}", which a ${kind.label} does not have; its headings are ${order}.`);
  }

  /**
   * Where a heading stands in the kind's order.
   */
  const rank = (heading: string) => {
    return Array.findFirstIndex(kind.headings, (known) => {
      return known === heading;
    });
  };

  const notAfter = Order.isLessThanOrEqualTo(Option.makeOrder(Number.Order));

  return pipe(
    Array.zip(headings, Array.drop(headings, 1)),
    Array.findFirst(([earlier, later]) => {
      return notAfter(rank(later), rank(earlier));
    }),
    Option.map(([earlier, later]) => {
      return `${path} has the heading "${later}" after "${earlier}"; a ${kind.label}'s headings are ${order}.`;
    }),
  );
};

/**
 * The READMEs the convention lays out, each with its kind: every workspace's, every project's and the root's.
 */
const laidOutReadmes = (context: CheckContext): HashMap.HashMap<string, ReadmeKind> => {
  const projectsFolder = Option.match(Option.fromNullishOr(context.description.layout.projects), {
    onNone: () => {
      return Array.empty<string>();
    },
    onSome: ({ folder }) => {
      return Array.map(context.projects, (project) => {
        return `${pipe(folder, String.replace(/\/+$/u, ''))}/${project}/README.md`;
      });
    },
  });

  return HashMap.fromIterable([
    Tuple.make('README.md', PROJECT),
    ...Array.map(projectsFolder, (path) => {
      return Tuple.make(path, PROJECT);
    }),
    ...Array.map(context.workspaces, ({ folder }) => {
      return Tuple.make(`${folder}/README.md`, WORKSPACE);
    }),
  ]);
};

/**
 * The findings of every laid-out README whose headings stray from its kind's, ordered by path.
 */
const headingFindings = (context: CheckContext): readonly Finding[] => {
  const readmes = laidOutReadmes(context);

  const findings = Array.flatMap(context.files, (file) => {
    return pipe(
      HashMap.get(readmes, file.path),
      Option.flatMap((kind) => {
        return headingProblem(file.path, file.text, kind);
      }),
      Option.map((message) => {
        return {
          fix: FIX,
          message,
          subject: file.path,
        };
      }),
      Option.toArray,
    );
  });

  return Array.sortWith(
    findings,
    ({ subject }) => {
      return subject;
    },
    String.Order,
  );
};

/**
 * Builds the `readme-headings` Check: a workspace's README has only the second-level headings
 * docs/conventions/documentation.md#the-parts-of-a-readme lists for it (Usage, Documentation, Reference, Limits,
 * Development, License), and a project's README and the root's only theirs (Workspaces, Usage, Development, Knowledge),
 * each in that order. A heading inside a fenced code block does not count; a missing README is the `workspace-readmes`
 * Check's to report.
 */
export const README_HEADINGS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(headingFindings(context));
      },
    };
  },
  name: 'readme-headings',
  options: NoOptionsSchema,
});
