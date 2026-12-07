import { preferUnionMatchDataFirst } from '#src/app/lint/prefer-union-match-data-first.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'dataFirst',
};

ruleTester.run('house/prefer-union-match-data-first', preferUnionMatchDataFirst, {
  invalid: [
    {
      code: "import { pipe } from 'effect'; const label = pipe(target, TargetSchema.match({ Group: () => 'group', Single: () => 'single' }));",
      errors: [ERROR],
      name: 'a union matched as a step of pipe',
    },
    {
      code: "const label = target.pipe(TargetSchema.match({ Group: () => 'group', Single: () => 'single' }));",
      errors: [ERROR],
      name: 'a union matched as a step of the pipe method',
    },
    {
      code: "const label = TargetSchema.match({ Group: () => 'group', Single: () => 'single' })(target);",
      errors: [ERROR],
      name: 'a union matched and called on the spot',
    },
    {
      code: "import { Option, pipe } from 'effect'; const label = pipe(target, Option.map(parse), TargetSchema.match({ Group: group, Single: single }));",
      errors: [ERROR],
      name: 'a later step of a longer pipe',
    },
  ],
  valid: [
    "const label = TargetSchema.match(target, { Group: () => 'group', Single: () => 'single' });",
    "export const title = TargetSchema.match({ Group: () => 'group', Single: () => 'single' });",
    "const titles = Array.map(targets, TargetSchema.match({ Group: () => 'group', Single: () => 'single' }));",
    'const rowCard = (now) => TargetSchema.match({ Group: () => now, Single: () => now });',
    "import { Option, pipe } from 'effect'; const text = pipe(maybe, Option.match({ onNone: () => '', onSome: String }));",
    "import { Boolean, pipe } from 'effect'; const text = pipe(flag, Boolean.match({ onFalse: () => 'no', onTrue: () => 'yes' }));",
    "import { String, pipe } from 'effect'; const found = pipe(text, String.match(/a/u));",
    'const label = pipe(target, Ui.Command.match({ Group: group }));',
    "import { Command } from '@effect/ui'; const label = result.pipe(Command.match({ onFailure: fail, onSuccess: succeed }));",
    "import { Command as UiCommand } from '@effect/ui'; const label = pipe(result, UiCommand.match({ onFailure: fail, onSuccess: succeed }));",
    'const label = pipe(target, TargetSchema.match(handlers));',
  ],
});
