import { noDurationString } from '#src/app/lint/no-duration-string.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/no-duration-string', noDurationString, {
  invalid: [
    {
      code: "const pause = Effect.sleep('2 seconds');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: 'const schedule = Schedule.exponential(`100 millis`);',
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const deadline = { duration: '1 minute' };",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const rewind = Duration.subtract(span, '-5 seconds');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('1.5  hours');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('1E3 millis');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('.5 seconds');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('+1 hour');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('0x10 millis');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const pause = Effect.sleep('1_000 millis');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const exponent = Effect.sleep('1e3 millis');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const wait = Effect.timeout(work, 'Infinity');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const floor = Duration.max(span, '-Infinity');",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
    {
      code: "const wait = work.pipe(Effect.timeout('Infinity'));",
      errors: [
        {
          messageId: 'durationString',
        },
      ],
    },
  ],
  valid: [
    "recordSync(root, 'Infinity');",
    "fixtures.record(root, 'Infinity');",
    "const wait = Effect.timeout(work, 'infinity words');",
    "const corrupt = { value: 'Infinity' };",
    'const pause = Effect.sleep(Duration.seconds(2));',
    "const hint = 'Wait 20 seconds before polling again';",
    `const label = \`\${count} seconds\`;`,
    "const labels = { '2 seconds': short, '1 minute': long };",
    "type Pause = '2 seconds' | 'Infinity';",
    "interface Labels { readonly '2 seconds': string }",
    "class Labels { '2 seconds' = short; }",
  ],
});
