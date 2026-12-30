import { Argument, Command, Flag } from 'effect/cli';

import { lintRule } from './lint-rule.ts';

/**
 * The `lint-rule` command line: the rules and packages as variadic arguments and the quiet flag, whose `--help` is the
 * usage. A run over the whole workspace takes minutes, so it prints its progress on standard error unless `--quiet`
 * silences it, and a run that prints nothing for long does not read as hung.
 */
export const lintRuleCommand = Command.make(
  'lint-rule',
  {
    names: Argument.String('rule-or-package').pipe(
      Argument.withDescription('A rule to report (`no-throw`, `house/no-throw`, or a project plugin rule such as `acme/no-bare-ignore`) or a package to lint, by package name (`@microeinhundert/effect-kit`); every package is linted when none is named'),
      Argument.variadic({
        min: 1,
      }),
    ),
    quiet: Flag.Boolean('quiet').pipe(Flag.withDescription('Print no `linting <package>...` and `linted <package>: N report(s)` line per package on standard error, only the reports'), Flag.withDefault(false)),
  },
  ({ names, quiet }) => {
    return lintRule(names, !quiet);
  },
).pipe(
  Command.withDescription('Lints the workspace packages once, whatever the number of rules, and prints only the reports of the named rules, rule by rule, each as `<path>:<line>:<column> <message>` with the rule count first.'),
  Command.withExamples([
    {
      command: 'npm run lint:rule -- no-throw no-loops @microeinhundert/effect-kit',
      description: 'Report two rules in one package',
    },
    {
      command: 'npm run lint:rule -- house/no-throw --quiet',
      description: 'Report one rule in every package, without the progress lines per package',
    },
  ]),
);
