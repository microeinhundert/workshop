import { Array, Option } from 'effect';

/**
 * One of the checkout's own packages that its apps would not load from the checkout: where Node finds it instead, none
 * when it is not installed at all.
 */
export interface MisresolvedPackage {
  readonly name: string;
  readonly resolved: Option.Option<string>;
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
 * The session context when the checkout at `root` does not load its own `@studio/*` packages, as in a git worktree
 * without its own `node_modules`, where Node finds the main checkout's: tests, type checks and the dev server would
 * then run the other checkout's packages.
 */
export const misresolvedContext = (root: string, misresolved: readonly [MisresolvedPackage, ...MisresolvedPackage[]]) => {
  return Array.join(
    [
      `This checkout (${root}) does not load its own workspace packages: ${summarize(misresolved)}.`,
      `Its apps would run another checkout's packages. Run \`npm ci\` in ${root} before running, testing, linting or type-checking anything there; a \`node_modules\` symlink to another checkout does not help, since lint and tests would then run that checkout's copy of every workspace package, including edited lint rules.`,
    ],
    ' ',
  );
};

/**
 * The session context when the package resolution of the checkout at `root` could not be checked.
 */
export const uncheckedContext = (root: string, reason: string) => {
  return `Could not check that the checkout ${root} loads its own workspace packages (${reason}). If it is a git worktree, run \`npm ci\` in it first.`;
};
