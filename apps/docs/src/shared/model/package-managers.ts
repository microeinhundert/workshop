import { Array, Option, pipe, String } from 'effect';

/**
 * A package manager a page's install tabs show a command for, as fumadocs' `remarkNpm` takes one: its name on the tab,
 * and the command written for npm turned into its own, or `undefined` when a line has no counterpart.
 */
export interface PackageManagerTab {
  readonly command: (command: string) => string | undefined;
  readonly name: string;
}

/**
 * How an npm command line starts, and how the same line starts for pnpm and bun.
 */
interface CommandStart {
  readonly bun: string;
  readonly npm: string;
  readonly pnpm: string;
}

/**
 * The npm commands the pages write, in the forms the kit supports, with their pnpm and bun forms: `npx` runs the
 * installed command line (`pnpm exec`, `bunx`), never one downloaded on the fly as `pnpm dlx` would.
 */
const COMMAND_STARTS: readonly CommandStart[] = [
  {
    bun: 'bun add --dev ',
    npm: 'npm install --save-dev ',
    pnpm: 'pnpm add --save-dev ',
  },
  {
    bun: 'bun install --frozen-lockfile',
    npm: 'npm ci',
    pnpm: 'pnpm install --frozen-lockfile',
  },
  {
    bun: 'bun run ',
    npm: 'npm run ',
    pnpm: 'pnpm run ',
  },
  {
    bun: 'bunx ',
    npm: 'npx ',
    pnpm: 'pnpm exec ',
  },
];

/**
 * One npm command line in the given manager's form; `undefined` for a line that starts with no known npm command.
 */
const convertLine = (line: string, manager: 'bun' | 'pnpm') => {
  return pipe(
    Array.findFirst(COMMAND_STARTS, (start) => {
      return pipe(line, String.startsWith(start.npm));
    }),
    Option.map((start) => {
      return pipe(start[manager], String.concat(pipe(line, String.slice(start.npm.length))));
    }),
  );
};

/**
 * npm command lines in the given manager's form, line by line; `undefined` when any line has no counterpart, so the
 * tab is left out rather than shown wrong.
 */
export const convertCommands = (commands: string, manager: 'bun' | 'pnpm'): string | undefined => {
  const lines = Array.map(String.split(commands, '\n'), (line) => {
    return convertLine(line, manager);
  });

  return pipe(Option.all(lines), Option.map(Array.join('\n')), Option.getOrUndefined);
};

/**
 * The package managers the docs show commands for, as the tabs of a page's ```` ```npm ```` block: npm as written, pnpm and bun
 * converted. Yarn is left out: the kit refuses to run under it.
 */
export const PACKAGE_MANAGER_TABS: readonly PackageManagerTab[] = [
  {
    command: (command) => {
      return command;
    },
    name: 'npm',
  },
  {
    command: (command) => {
      return convertCommands(command, 'pnpm');
    },
    name: 'pnpm',
  },
  {
    command: (command) => {
      return convertCommands(command, 'bun');
    },
    name: 'bun',
  },
];
