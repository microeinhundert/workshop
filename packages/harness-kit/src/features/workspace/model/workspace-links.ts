import { Array, type Duration, Function, Option, Schema } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The options of the workspace-links Policy, as a configuration writes them; each is optional:
 *
 * - `manifests`: the glob, relative to the checkout, of its workspace packages' manifests (default: the
 *   `package.json` of each folder below `apps/` and `packages/`).
 * - `scope`: the prefix of the workspace package names the check reads, such as `@acme/`; every workspace package when
 *   absent.
 * - `installCommand`: the command the context tells the agent to run in the checkout (default: the project's package
 *   manager's, such as `npm ci` or `pnpm install --frozen-lockfile`).
 * - `deadlineMillis`: how long the check may take before it says why it could not finish (default 6000).
 */
export const WorkspaceLinksOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the check may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
  installCommand: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The command the context tells the agent to run in the checkout; the project's package manager's when absent.",
    }),
  ),
  manifests: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The glob, relative to the checkout, of its workspace packages' manifests; `{apps,packages}/*/package.json` when absent.",
    }),
  ),
  scope: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The prefix of the workspace package names the check reads, such as `@acme/`; every workspace package when absent.',
    }),
  ),
});

/**
 * The options of the workspace-links Policy.
 */
export type WorkspaceLinksOptions = typeof WorkspaceLinksOptionsSchema.Type;

/**
 * The workspace-links options with their defaults filled in; the install command only where the options name one, since
 * the default is the project's package manager's.
 */
export interface WorkspaceLinksSettings {
  readonly deadline: Duration.Duration;
  readonly installCommand: Option.Option<string>;
  readonly manifests: string;
  readonly scope: Option.Option<string>;
}

/**
 * The workspaces' manifests when the options name none: the packages below `apps/` and `packages/`.
 */
const DEFAULT_MANIFESTS = '{apps,packages}/*/package.json';

/**
 * The settings for the given options, defaults filled in.
 */
export const workspaceLinksSettings = (options: WorkspaceLinksOptions): WorkspaceLinksSettings => {
  return {
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    installCommand: Option.fromUndefinedOr(options.installCommand),
    manifests: options.manifests ?? DEFAULT_MANIFESTS,
    scope: Option.fromUndefinedOr(options.scope),
  };
};

/**
 * One of the checkout's own packages that its apps would not load from the checkout: where Node finds it instead, none
 * when it is not installed at all.
 */
export interface MisresolvedPackage {
  readonly name: string;
  readonly resolved: Option.Option<string>;
}

/**
 * What the check found wrong with a checkout's links: where its `node_modules` leads when that is another folder's,
 * and the workspace packages that resolve elsewhere or not at all.
 */
export interface LinkProblems {
  readonly foreignModules: Option.Option<string>;
  readonly misresolved: readonly MisresolvedPackage[];
}

/**
 * Where one misresolved package resolves, as a clause.
 */
const describe = ({ name, resolved }: MisresolvedPackage) => {
  return Option.match(resolved, {
    onNone: () => {
      return `\`${name}\` is not installed`;
    },
    onSome: (directory) => {
      return `\`${name}\` resolves to ${directory}`;
    },
  });
};

/**
 * Which packages resolve elsewhere: the first with where it resolves, the rest counted, since in a worktree without
 * `node_modules` every package resolves into the same other checkout.
 */
const summarize = (misresolved: readonly [MisresolvedPackage, ...MisresolvedPackage[]]) => {
  const others = misresolved.length - 1;

  if (others === 0) {
    return describe(Array.headNonEmpty(misresolved));
  }

  return `${describe(Array.headNonEmpty(misresolved))}, and ${others} more of its packages resolve elsewhere or not at all`;
};

/**
 * The clauses that say what is wrong: the foreign `node_modules`, then the misresolved packages.
 */
const findings = ({ foreignModules, misresolved }: LinkProblems) => {
  const modules = Option.map(foreignModules, (target) => {
    return `its node_modules is ${target}`;
  });

  const packages = Option.map(Option.liftPredicate(misresolved, Array.isReadonlyArrayNonEmpty), summarize);

  return Array.getSomes([modules, packages]);
};

/**
 * The session context when the checkout at `root` does not load its own workspace packages, as in a git worktree
 * without its own `node_modules`, where Node finds another checkout's: tests, type checks and the dev server would then
 * run the other checkout's packages. None when nothing is wrong.
 */
export const misresolvedContext = (root: string, problems: LinkProblems, installCommand: string) => {
  return Option.map(Option.liftPredicate(findings(problems), Array.isReadonlyArrayNonEmpty), (clauses) => {
    return Array.join(
      [
        `This checkout (${root}) does not load its own workspace packages: ${Array.join(clauses, '; ')}.`,
        `Its apps would run another checkout's packages. Run \`${installCommand}\` in ${root} before running, testing, linting or type-checking anything there; a \`node_modules\` symlink to another checkout does not help, since lint and tests would then run that checkout's copy of every workspace package, including edited lint rules.`,
      ],
      ' ',
    );
  });
};

/**
 * The session context when the package resolution of the checkout at `root` could not be checked: it names the install
 * command of the options, or the project's own.
 */
export const uncheckedContext = (installCommand: Option.Option<string>) => {
  const install = Option.match(installCommand, {
    onNone: Function.constant("the project's install command"),
    onSome: (command) => {
      return `\`${command}\``;
    },
  });

  return (root: string, reason: string) => {
    return `Could not check that the checkout ${root} loads its own workspace packages (${reason}). If it is a git worktree, run ${install} in it first.`;
  };
};
