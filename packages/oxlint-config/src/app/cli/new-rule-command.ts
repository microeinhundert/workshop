import { Effect, Path } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { RuleArea, RuleLevel } from '../../features/rule-scaffold/lib/rule-registry.ts';
import { scaffoldRule } from './new-rule.ts';

/**
 * The `new-rule` command line: the rule's name and area as arguments,
 * its level and note as flags, whose `--help` is the usage.
 */
export const newRuleCommand = Command.make(
  'new-rule',
  {
    area: Argument.Literals('area', RuleArea.literals).pipe(Argument.withDescription('The area of the registry that holds the rule: the module `src/app/lint/registry/<area>-rules.ts`')),
    level: Flag.Literals('level', RuleLevel.literals).pipe(Flag.withDescription('The level the rule is enabled at'), Flag.withDefault('error')),
    name: Argument.String('name').pipe(Argument.withDescription('The rule name in kebab-case, as `house/<name>` names it')),
    note: Flag.String('note').pipe(Flag.optional, Flag.withDescription('Who enables a rule that is off (the `note` of its entry); required with `--level off`')),
  },
  Effect.fn('newRuleCommand')(function* ({ area, level, name, note }) {
    const path = yield* Path.Path;

    yield* scaffoldRule(path.join(import.meta.dirname, '..', '..', '..'), {
      area,
      level,
      name,
      note,
    });
  }),
).pipe(
  Command.withDescription(
    'Scaffolds a house rule: its module, its suite (which fails until the rule reports its rejected case) and its entry in the registry of its area. Fill in the rule, fix what it reports across the workspace and document it (packages/oxlint-config/docs/adding-a-rule.md).',
  ),
  Command.withExamples([
    {
      command: 'npm run new-rule -- effect no-bare-ignore',
      description: 'Scaffold house/no-bare-ignore in the effect area, enabled as an error',
    },
    {
      command: 'npm run new-rule -- effect-prefer prefer-x --level off --note "Enabled by the site package."',
      description: 'Scaffold a rule that a package enables where it applies',
    },
  ]),
);
