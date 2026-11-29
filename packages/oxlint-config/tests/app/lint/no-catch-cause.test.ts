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
    {
      code: 'const saved = save(summary).pipe(Effect.ignoreCause);',
      errors: [ERROR],
      name: 'ignoring the cause',
    },
    {
      code: 'const rows = Stream.catchCause(stream, recover);',
      errors: [ERROR],
      name: 'catching the cause of a stream',
    },
    {
      code: 'const rows = stream.pipe(Stream.ignoreCause);',
      errors: [ERROR],
      name: 'ignoring the cause of a stream',
    },
    {
      code: 'const piped = Channel.catchCause(channel, recover);',
      errors: [ERROR],
      name: 'catching the cause of a channel',
    },
    {
      code: 'const piped = Channel.catchCauseIf(channel, isDie, recover);',
      errors: [ERROR],
      name: 'catching a filtered cause of a channel',
    },
    {
      code: 'const piped = Channel.catchCauseFilter(channel, filter, recover);',
      errors: [ERROR],
      name: 'catching a cause of a channel through a filter',
    },
    {
      code: 'const piped = channel.pipe(Channel.ignoreCause);',
      errors: [ERROR],
      name: 'ignoring the cause of a channel',
    },
    {
      code: 'const drain = Sink.catchCause(sink, recover);',
      errors: [ERROR],
      name: 'catching the cause of a sink',
    },
    {
      code: 'const live = Layer.catchCause(layer, recover);',
      errors: [ERROR],
      name: 'catching the cause of a layer',
    },
  ],
  valid: [
    'const saved = save(summary).pipe(Effect.tapError(report));',
    'const rendered = Effect.matchCause(render(source), { onFailure: previewUnavailable, onSuccess: shown });',
    'const rendered = render(source).pipe(Effect.matchCauseEffect({ onFailure: report, onSuccess: show }));',
    'const rendered = render(source).pipe(Effect.mapError(previewUnavailable));',
    'const rendered = render(source).pipe(Effect.catchDefect(reportedPreviewUnavailable));',
    'const rendered = render(source).pipe(Effect.catch(previewUnavailable));',
    'const saved = save(summary).pipe(Effect.tapCause(report));',
    'const saved = Effect.tapCauseIf(save(summary), isDie, report);',
    'const rows = Stream.tapCause(stream, report);',
    "import { Stream } from './local'; const rows = Stream.catchCause(stream, recover);",
  ],
});
