import { ruleTester } from '#src/rule-tester.ts';
import { requireChildProcessForceKill } from '#src/rules/require-child-process-force-kill.ts';

ruleTester.run('studio/require-child-process-force-kill', requireChildProcessForceKill, {
  invalid: [
    {
      code: "const command = ChildProcess.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { cwd });",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { ['forceKillAfter']: grace });",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
    },
  ],
  valid: [
    "const command = ChildProcess.make('vp', ['dev'], { cwd, forceKillAfter: Duration.seconds(5) });",
    "const command = ChildProcess.make('gh', { forceKillAfter: grace });",
    "const command = Command.make('serve');",
  ],
});
