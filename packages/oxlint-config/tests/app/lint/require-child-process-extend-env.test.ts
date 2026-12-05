import { requireChildProcessExtendEnv } from '#src/app/lint/require-child-process-extend-env.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'missingExtendEnv',
};

ruleTester.run('house/require-child-process-extend-env', requireChildProcessExtendEnv, {
  invalid: [
    {
      code: "const command = ChildProcess.make('node', ['x.js'], { env: { FOO: '1' }, stdin: 'ignore' });",
      errors: [ERROR],
      name: 'env with arguments, without extendEnv',
    },
    {
      code: "const command = ChildProcess.make('node', { env: { FOO: '1' } });",
      errors: [ERROR],
      name: 'env without arguments',
    },
    {
      code: "const command = ChildProcess.make({ env: { FOO: '1' } })`node x.js`;",
      errors: [ERROR],
      name: 'env of a tagged template',
    },
    {
      code: "const command = ChildProcess.make('node', { 'env': env, extendEnv: undefined });",
      errors: [ERROR],
      name: 'a string key, with extendEnv given undefined',
    },
    {
      code: "const command = ChildProcess.setEnv(ChildProcess.make('node', ['x.js']), { FOO: '1' });",
      errors: [ERROR],
      name: 'setEnv data-first on a make without options',
    },
    {
      code: "const command = ChildProcess.make('node', { stdin: 'ignore' }).pipe(ChildProcess.setEnv({ FOO: '1' }));",
      errors: [ERROR],
      name: 'setEnv in a pipe on a make whose options leave out extendEnv',
    },
    {
      code: "const command = pipe(ChildProcess.make('node'), ChildProcess.setCwd('/tmp'), ChildProcess.setEnv({ FOO: '1' }));",
      errors: [ERROR],
      name: 'setEnv after another combinator in pipe()',
    },
    {
      code: "const command = ChildProcess.make({ cwd: '/tmp' })`node x.js`.pipe(ChildProcess.setEnv({ FOO: '1' }));",
      errors: [ERROR],
      name: 'setEnv on a tagged template with options',
    },
    {
      code: "const command = ChildProcess.make`node x.js`.pipe(ChildProcess.setEnv({ FOO: '1' }));",
      errors: [ERROR],
      name: 'setEnv on a tagged template without options',
    },
  ],
  valid: [
    "const command = ChildProcess.setEnv(ChildProcess.make('node', { extendEnv: true }), { FOO: '1' });",
    "const command = ChildProcess.make('node', { extendEnv: false }).pipe(ChildProcess.setEnv({ FOO: '1' }));",
    "const command = ChildProcess.make('node', options).pipe(ChildProcess.setEnv({ FOO: '1' }));",
    "const command = base.pipe(ChildProcess.setEnv({ FOO: '1' }));",
    "const command = ChildProcess.make('node').pipe(ChildProcess.setCwd('/tmp'));",
    "const command = Other.setEnv(ChildProcess.make('node'), { FOO: '1' });",
    "const command = ChildProcess.make({ extendEnv: true })`node x.js`.pipe(ChildProcess.setEnv({ FOO: '1' }));",
    "const command = ChildProcess.make('node', ['x.js'], { env: { FOO: '1' }, extendEnv: true });",
    {
      code: "const command = ChildProcess.make('node', { env: { FOO: '1' }, extendEnv: false });",
      name: 'extendEnv stated as false, a decision',
    },
    "const command = ChildProcess.make('node', { stdin: 'ignore' });",
    "const command = ChildProcess.make('node', { env: undefined });",
    "const command = ChildProcess.make('node', { ...defaults, env });",
    "const command = ChildProcess.make('node', options);",
    "const command = Other.make('node', { env: { FOO: '1' } });",
  ],
});
