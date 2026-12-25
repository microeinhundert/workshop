import { assert, describe, it } from '@effect/vitest';

import { environmentRefusal } from '#src/app/supported-environment.ts';

/**
 * What the check says on Windows with a current Node.
 */
const ON_WINDOWS = 'harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found win32 with Node.js 26.13.1.\n';

describe('environmentRefusal', () => {
  it.each([
    {
      node: '26.13.1',
      platform: 'linux',
    },
    {
      node: '26.0.0',
      platform: 'darwin',
    },
    {
      node: '100.1.0',
      platform: 'linux',
    },
  ])('lets $platform with Node $node run', ({ node, platform }) => {
    assert.isUndefined(environmentRefusal(['hook', 'PreToolUse'], platform, node));
  });

  it.each([
    {
      node: '26.13.1',
      platform: 'win32',
    },
    {
      node: '14.21.3',
      platform: 'freebsd',
    },
  ])('refuses $platform with Node $node, naming what it needs and what it found', ({ node, platform }) => {
    assert.deepStrictEqual(environmentRefusal(['config', 'check'], platform, node), {
      code: 2,
      stream: 'stderr',
      text: `harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found ${platform} with Node.js ${node}.\n`,
    });
  });

  it.each([
    {
      node: '25.9.0',
      platform: 'linux',
    },
    {
      node: '18.19.0',
      platform: 'darwin',
    },
  ])('refuses $platform with Node $node, saying too how to get the right Node', ({ node, platform }) => {
    assert.deepStrictEqual(environmentRefusal(['config', 'check'], platform, node), {
      code: 2,
      stream: 'stderr',
      text: `harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found ${platform} with Node.js ${node}. To fix it, quit the app that ran this command and open it again, or start the app or the command from a shell whose \`node -v\` says 26 or newer.\n`,
    });
  });

  it.each([
    {
      args: ['hook', 'SessionStart'],
      call: 'a session start',
    },
    {
      args: ['--config=plugin/harness.config.json', 'hook', 'SessionStart'],
      call: 'a session start with its configuration named first',
    },
  ])('shows $call the message as a notice on standard output and exits 0', ({ args }) => {
    assert.deepStrictEqual(environmentRefusal(args, 'win32', '26.13.1'), {
      code: 0,
      stream: 'stdout',
      text: ON_WINDOWS,
    });
  });

  it.each([
    {
      args: ['hook', 'Stop'],
    },
    {
      args: ['hook', 'SubagentStop', '--config', 'harness.config.ts'],
    },
    {
      args: ['hook', 'PreToolUse'],
    },
    {
      args: ['hook', 'PostToolUse', '--config', 'harness.config.ts'],
    },
    {
      args: ['hook', 'UserPromptSubmit'],
    },
  ])('never blocks $args: it exits 1, a broken hook Claude Code goes on past, the message on standard error', ({ args }) => {
    assert.deepStrictEqual(environmentRefusal(args, 'win32', '26.13.1'), {
      code: 1,
      stream: 'stderr',
      text: ON_WINDOWS,
    });
  });

  it.each([
    {
      args: ['hook'],
    },
    {
      args: ['SessionStart'],
    },
    {
      args: ['settings', 'sync'],
    },
    {
      args: [],
    },
  ])('fails $args with exit 2, the message on standard error', ({ args }) => {
    assert.deepStrictEqual(environmentRefusal(args, 'win32', '26.13.1'), {
      code: 2,
      stream: 'stderr',
      text: ON_WINDOWS,
    });
  });
});
