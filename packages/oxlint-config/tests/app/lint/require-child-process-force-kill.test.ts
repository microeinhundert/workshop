import { requireChildProcessForceKill } from '#src/app/lint/require-child-process-force-kill.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/require-child-process-force-kill', requireChildProcessForceKill, {
  invalid: [
    {
      code: "import { ChildProcess as Process } from 'effect/process'; const command = Process.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'an aliased import of a subpath',
    },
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
  valid: ["const command = ChildProcess.make('vp', ['dev'], { cwd, forceKillAfter: Duration.seconds(5) });", "const command = ChildProcess.make('gh', { forceKillAfter: grace });", "const command = Command.make('serve');"],
});
