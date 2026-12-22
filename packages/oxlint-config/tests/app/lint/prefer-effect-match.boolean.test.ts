import { preferEffectMatch } from '#src/app/lint/prefer-effect-match.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a rejected matcher on a boolean reports.
 */
const BOOLEAN = {
  messageId: 'booleanMatch',
};

ruleTester.run('house/prefer-effect-match', preferEffectMatch, {
  invalid: [
    {
      code: "import { Match } from 'effect';\nconst pick = Match.value(isReady(call)).pipe(Match.when(true, () => first), Match.orElse(() => second));",
      errors: [BOOLEAN],
      name: 'a boolean case on a call, closed by orElse',
    },
    {
      code: "import { Match } from 'effect';\nconst pick = Match.value(count > 2).pipe(Match.when(false, () => first), Match.orElse(() => second));",
      errors: [BOOLEAN],
      name: 'a boolean case on a comparison',
    },
    {
      code: "import { Match } from 'effect';\nconst pick = Match.value(a === b && !c).pipe(Match.orElse(() => second));",
      errors: [BOOLEAN],
      name: 'a comparison with no case, closed by orElse',
    },
    {
      code: "import { Match, pipe } from 'effect';\nconst pick = pipe(Match.value(isReady(call)), Match.when(true, () => first), Match.orElse(() => second));",
      errors: [BOOLEAN],
      name: 'a boolean case in a pipe call',
    },
  ],
  valid: [
    "import { Match } from 'effect';\nconst pick = Match.value(kind).pipe(Match.when('a', () => first), Match.orElse(() => second));",
    "import { Match } from 'effect';\nconst pick = Match.value(value).pipe(Match.when(Predicate.isString, () => first), Match.orElse(() => second));",
    "import { Match } from 'effect';\nconst pick = Match.value(isReady(call)).pipe(Match.when(true, () => first), Match.when(false, () => second), Match.exhaustive);",
    "import { Match } from 'other';\nconst pick = Match.value(isReady(call)).pipe(Match.when(true, () => first), Match.orElse(() => second));",
  ],
});
