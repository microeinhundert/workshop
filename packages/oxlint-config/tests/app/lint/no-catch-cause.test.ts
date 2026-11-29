import { noCatchCause } from '#src/app/lint/no-catch-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'catchCause',
};

ruleTester.run('studio/no-catch-cause', noCatchCause, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; const rendered = render(source).pipe(Fx.catchCause(previewUnavailable));",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: 'const rendered = render(source).pipe(Effect.catchCause(previewUnavailable));',
      errors: [ERROR],
    },
    {
      code: 'const rendered = Effect.catchCauseIf(render(source), isDie, previewUnavailable);',
      errors: [ERROR],
    },
    {
      code: 'const rendered = Effect.catchCauseFilter(render(source), filter, previewUnavailable);',
      errors: [ERROR],
    },
  ],
  valid: [
    'const rendered = render(source).pipe(Effect.mapError(previewUnavailable));',
    'const rendered = render(source).pipe(Effect.catchDefect(reportedPreviewUnavailable));',
    'const rendered = render(source).pipe(Effect.catch(previewUnavailable));',
    'const rendered = Stream.catchCause(stream, recover);',
  ],
});
