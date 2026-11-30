import { noUntypedOptionNoneFallback } from '#src/app/lint/no-untyped-option-none-fallback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'untypedNone',
};

ruleTester.run('studio/no-untyped-option-none-fallback', noUntypedOptionNoneFallback, {
  invalid: [
    {
      code: "import { Match, Option } from 'effect'; const found = Match.value(input).pipe(Match.when('a', Option.some), Match.orElse(Option.none));",
      errors: [ERROR],
    },
    {
      code: "import { Match, Option as Maybe } from 'effect'; const found = Match.orElse(Maybe.none);",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import * as Fx from 'effect/Match'; import * as Opt from 'effect/Option'; const found = Fx.orElse(Opt.none);",
      errors: [ERROR],
      name: 'namespace imports of subpaths',
    },
    {
      code: 'const found = Match.value(input).pipe(Match.orElse(Option.none));',
      errors: [ERROR],
      name: 'the globals of a snippet',
    },
  ],
  valid: [
    {
      code: 'const found = Match.value(input).pipe(Match.orElse(Option.none<string>));',
      name: 'an instantiation expression states the type',
    },
    {
      code: 'const found = Match.value(input).pipe(Match.orElse(() => { return Option.none<string>(); }));',
      name: 'a function states the type',
    },
    {
      code: 'const found = Match.value(input).pipe(Match.orElse(Option.some));',
    },
    {
      code: 'const found = Option.none;',
      name: 'Option.none outside a fallback',
    },
    {
      code: 'const found = matcher.orElse(Option.none);',
      name: 'an orElse that is not the Match one',
    },
    {
      code: "import { Option } from 'other'; import { Match } from 'effect'; const found = Match.orElse(Option.none);",
      name: 'an Option of another package',
    },
  ],
});
