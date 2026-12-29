import { Array, Function, Option } from 'effect';

import { codeSpan, shownName } from '#src/shared/model/printed-text.ts';

/**
 * One of the checkout's own packages that its apps would not load from the
 * checkout: where Node finds it instead, none when it is not installed at all.
 */
export interface MisresolvedPackage {
  readonly name: string;
  readonly resolved: Option.Option<string>;
}

/**
 * What the check found wrong with a checkout's links: where its `node_modules` leads when that is another folder's,
 * and the workspace packages that resolve elsewhere or not at all.
 */
interface LinkProblems {
  readonly foreignModules: Option.Option<string>;
  readonly misresolved: readonly MisresolvedPackage[];
}

/**
 * Where one misresolved package resolves, as a clause.
 */
const describe = ({ name, resolved }: MisresolvedPackage) => {
  return Option.match(resolved, {
    onNone: () => {
      return `${codeSpan(name)} is not installed`;
    },
    onSome: (directory) => {
      return `${codeSpan(name)} resolves to ${shownName(directory)}`;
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
    return `its node_modules is ${shownName(target)}`;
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
        `This checkout (${shownName(root)}) does not load its own workspace packages: ${Array.join(clauses, '; ')}.`,
        `Its apps would run another checkout's packages. Run \`${installCommand}\` in ${shownName(root)} before running, testing, linting or type-checking anything there; a \`node_modules\` symlink to another checkout does not help, since lint and tests would then run that checkout's copy of every workspace package, including edited lint rules.`,
      ],
      ' ',
    );
  });
};

/**
 * The session context when the package resolution of the checkout at `root` could
 * not be checked: it names the install command of the options, or the project's own.
 */
export const uncheckedContext = (installCommand: Option.Option<string>) => {
  const install = Option.match(installCommand, {
    onNone: Function.constant("the project's install command"),
    onSome: (command) => {
      return `\`${command}\``;
    },
  });

  return (root: string, reason: string) => {
    return `Could not check that the checkout ${shownName(root)} loads its own workspace packages (${reason}). If it is a git worktree, run ${install} in it first.`;
  };
};
