import { Array } from 'effect';

import { noUnreportedDefectCause } from '#src/app/lint/no-unreported-defect-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const INVALID_CODE = [
  'effect.pipe(Effect.matchCause({ onFailure: (cause) => Option.getOrUndefined(Cause.findErrorOption(cause)), onSuccess: id }));',
  'effect.pipe(Effect.matchCauseEffect({ onFailure: (cause) => { const failure = Cause.findErrorOption(cause); return Effect.succeed(failure); }, onSuccess: Effect.succeed }));',
  'effect.pipe(Effect.matchCauseEager({ onFailure: function (cause) { return Cause.findError(cause); }, onSuccess: id }));',
  'effect.pipe(Effect.catchCause((cause) => Effect.succeed(Cause.findErrorOption(cause))));',
  'effect.pipe(Effect.catchCauseIf(isFailure, (cause) => Effect.succeed(Cause.findErrorOption(cause))));',
  'Effect.matchCause(effect, { onFailure: (cause) => Cause.findErrorOption(cause), onSuccess: id });',
  'effect.pipe(Effect.matchCause({ onFailure: (cause) => Cause.findErrorOption(cause), onSuccess: id }), Effect.tapCause(report));',
  "import { Cause as C, Effect as Fx } from 'effect'; effect.pipe(Fx.matchCause({ onFailure: (cause) => C.findErrorOption(cause), onSuccess: id }));",
  'effect.pipe(Effect.catchCauseFilter(filter, (failure, cause) => Effect.succeed(Cause.findErrorOption(cause))));',
  'effect.pipe(Effect.catchCause((cause) => Effect.succeed(Cause.findFail(cause))));',
];

/**
 * The code the rule rejects for a `catchDefect` handler that ignores the defect, one report each.
 */
const IGNORED_DEFECT_CODE = [
  'effect.pipe(Effect.catchDefect(Function.constant(Effect.succeed(true))));',
  'effect.pipe(Effect.catchDefect(() => Effect.void));',
  'effect.pipe(Effect.catchDefect((_defect) => Effect.void));',
  'effect.pipe(Effect.catchDefect((defect) => Effect.void));',
  'effect.pipe(Effect.catchDefect(function () { return Effect.void; }));',
  'Effect.catchDefect(effect, () => Effect.void);',
  "import { Effect as Fx, Function as F } from 'effect'; effect.pipe(Fx.catchDefect(F.constant(Fx.void)));",
];

/**
 * The code the rule accepts.
 */
const VALID_CODE = [
  'effect.pipe(Effect.catchDefect((defect) => Effect.logError(defect)));',
  'effect.pipe(Effect.catchDefect(Effect.succeed));',
  'effect.pipe(Effect.catchDefect(report));',
  'effect.pipe(Effect.tapDefect(report), Effect.catchDefect(() => Effect.void));',
  'effect.pipe(Effect.tapCause(report), Effect.catchDefect(Function.constant(Effect.void)));',
  'effect.pipe(Effect.catchDefect((defect) => { return Effect.fail(defect); }));',
  'effect.pipe(Effect.tapCause(report), Effect.matchCause({ onFailure: (cause) => Cause.findErrorOption(cause), onSuccess: id }));',
  'effect.pipe(Effect.tapDefect(report), Effect.catchCause((cause) => Effect.succeed(Cause.findErrorOption(cause))));',
  'Effect.matchCause(Effect.tapCause(effect, report), { onFailure: (cause) => Cause.findErrorOption(cause), onSuccess: id });',
  'effect.pipe(Effect.matchCause({ onFailure: (cause) => Cause.hasDies(cause) ? 1 : 2, onSuccess: id }));',
  'effect.pipe(Effect.matchCause({ onFailure: (cause) => Option.match(Cause.findErrorOption(cause), { onNone: () => Cause.pretty(cause), onSome: format }), onSuccess: id }));',
  'effect.pipe(Effect.matchCause({ onFailure: (cause) => describe(cause), onSuccess: id }));',
  'effect.pipe(Effect.matchCause({ onFailure: () => 1, onSuccess: id }));',
  'effect.pipe(Effect.matchCause({ onFailure: failed, onSuccess: id }));',
  'effect.pipe(Effect.match({ onFailure: (error) => Cause.findErrorOption(error), onSuccess: id }));',
  'effect.pipe(Effect.tapCause((cause) => Effect.sync(() => Cause.findErrorOption(cause))));',
];

ruleTester.run('house/no-unreported-defect-cause', noUnreportedDefectCause, {
  invalid: Array.map(INVALID_CODE, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'unreportedDefect',
        },
      ],
    };
  }),
  valid: VALID_CODE,
});

// A defect that is ignored.
ruleTester.run('house/no-unreported-defect-cause', noUnreportedDefectCause, {
  invalid: Array.map(IGNORED_DEFECT_CODE, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'ignoredDefect',
        },
      ],
    };
  }),
  valid: [],
});
