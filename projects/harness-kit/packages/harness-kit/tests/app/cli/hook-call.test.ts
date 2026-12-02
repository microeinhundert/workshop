import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { hookCall } from '#src/app/cli/hook-call.ts';

describe('hookCall', () => {
  it.each([
    {
      args: ['hook', 'PreToolUse'],
      form: 'hook <event>',
    },
    {
      args: ['hook', 'Stop'],
      form: 'hook <event> for another event',
    },
  ])('reads $form as a hook call with the configuration at the repository root', ({ args }) => {
    assert.deepStrictEqual(
      hookCall(args),
      Option.some({
        config: Option.none(),
        event: args[1],
      }),
    );
  });

  it.each([
    {
      args: ['hook', 'PreToolUse', '--config', '/plugin/harness.config.ts'],
      form: '--config <path> after the event',
    },
    {
      args: ['hook', 'PreToolUse', '--config=/plugin/harness.config.ts'],
      form: '--config=<path> after the event',
    },
    {
      args: ['--config', '/plugin/harness.config.ts', 'hook', 'PreToolUse'],
      form: '--config <path> before the subcommand',
    },
    {
      args: ['--config=/plugin/harness.config.ts', 'hook', 'PreToolUse'],
      form: '--config=<path> before the subcommand',
    },
  ])('reads $form as a hook call with that configuration', ({ args }) => {
    assert.deepStrictEqual(
      hookCall(args),
      Option.some({
        config: Option.some('/plugin/harness.config.ts'),
        event: 'PreToolUse',
      }),
    );
  });

  it.each([
    {
      args: [],
      form: 'no arguments',
    },
    {
      args: ['config', 'check'],
      form: 'another subcommand',
    },
    {
      args: ['hook', 'BeforeLunch'],
      form: 'an event Claude Code does not have',
    },
    {
      args: ['hook'],
      form: 'hook without its event',
    },
    {
      args: ['hook', 'PreToolUse', '--help'],
      form: 'a flag of the command line',
    },
    {
      args: ['hook', 'PreToolUse', 'extra'],
      form: 'an extra argument',
    },
    {
      args: ['hook', 'PreToolUse', '--config'],
      form: '--config without its path',
    },
    {
      args: ['hook', 'PreToolUse', '--config='],
      form: '--config= with an empty path',
    },
    {
      args: ['hook', 'PreToolUse', '--config', '--help'],
      form: '--config followed by a flag',
    },
    {
      args: ['hook', '--config', 'harness.config.ts', 'PreToolUse'],
      form: '--config between the subcommand and its event',
    },
    {
      args: ['--config', 'a.ts', 'hook', 'PreToolUse', '--config', 'b.ts'],
      form: '--config given twice',
    },
  ])('leaves $form to the command line', ({ args }) => {
    assert.isTrue(Option.isNone(hookCall(args)));
  });
});
