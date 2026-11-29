import { noSensitiveLogAnnotations } from '#src/app/lint/no-sensitive-log-annotations.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each sensitive annotation key reports.
 */
const ERROR = {
  messageId: 'sensitiveAnnotation',
};

ruleTester.run('studio/no-sensitive-log-annotations', noSensitiveLogAnnotations, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; const logged = Fx.logInfo('studio_request').pipe(Fx.annotateLogs({ requestId, url: request.url }));",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logInfo('studio_request').pipe(Effect.annotateLogs({ requestId, url: request.url }));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.annotateLogs({ message: failure.message, prompt, status });",
      errors: [ERROR, ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.annotateLogs({ apiKey, 'body': text, Token: token });",
      errors: [ERROR, ERROR, ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.annotateLogs('payload', body);",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.annotateLogs(program, 'secret', value);",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.annotateLogsScoped({ key });",
      errors: [ERROR],
    },
    {
      code: "import { annotateLogs } from 'effect/Effect'; const logged = annotateLogs({ idempotencyKey });",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const logged = Effect.annotateLogs({ draftId, promptLength: prompt.length, status: 'failed' });",
    "import { Effect } from 'effect'; const logged = Effect.annotateLogs('outcome', 'message');",
    "import { Effect } from 'effect'; const logged = Effect.annotateLogs(annotations);",
    "import { Effect } from 'effect'; const logged = Effect.annotateLogs({ ...fields, requestId });",
    'const annotated = span.annotate({ message, url });',
  ],
});
