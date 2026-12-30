import { Argument, Command } from 'effect/cli';

import { lintFix } from './lint-fix.ts';

/**
 * The `lint-fix` command line: the packages to fix as variadic
 * arguments, none for every package, whose `--help` is the usage.
 */
export const lintFixCommand = Command.make(
  'lint-fix',
  {
    packages: Argument.String('package').pipe(Argument.withDescription('A package to fix, by package name (`@microeinhundert/effect-kit`); every package is fixed when none is named'), Argument.variadic()),
  },
  ({ packages }) => {
    return lintFix(packages);
  },
).pipe(
  Command.withDescription('Applies every lint fix and formats the result, in one run, over the workspace packages it names (all of them without a name), then prints what no fix could repair and fails if there is any.'),
  Command.withExamples([
    {
      command: 'npm run lint:fix -- @microeinhundert/effect-kit',
      description: 'Fix one package',
    },
    {
      command: 'npm run lint:fix',
      description: 'Fix every package',
    },
  ]),
);
