import { noDurationString } from '#src/app/lint/no-duration-string.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-duration-string', noDurationString, {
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
  ],
  valid: ['const pause = Effect.sleep(Duration.seconds(2));', "const hint = 'Wait 20 seconds before polling again';", `const label = \`\${count} seconds\`;`],
});
