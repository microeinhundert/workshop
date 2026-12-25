import { assert, describe, it } from '@effect/vitest';

import { type SupportedEnvironment, unsupportedEnvironment } from '#src/app/supported-environment.ts';
import { NODE_ADVICE } from '#tests/helpers/node-advice.ts';

/**
 * Where the demo tool runs.
 */
const DEMO_ENVIRONMENT: SupportedEnvironment = {
  minimumNodeMajor: 26,
  platforms: [
    { name: 'macOS', platform: 'darwin' },
    { name: 'Linux', platform: 'linux' },
  ],
  tool: 'demo-kit',
};

describe('Supported environment', () => {
  it.each([
    { node: '26.0.0', platform: 'darwin' },
    { node: '27.1.0', platform: 'linux' },
  ])('finds nothing wrong on $platform with Node.js $node', ({ node, platform }) => {
    assert.isUndefined(unsupportedEnvironment(DEMO_ENVIRONMENT, platform, node));
  });

  it('names what the tool needs and what it found on another platform', () => {
    assert.strictEqual(unsupportedEnvironment(DEMO_ENVIRONMENT, 'win32', '26.0.0'), 'demo-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found win32 with Node.js 26.0.0.\n');
  });

  it('names what the tool needs, what it found and how to get the right one on an older Node.js', () => {
    assert.strictEqual(unsupportedEnvironment(DEMO_ENVIRONMENT, 'linux', '25.9.0'), `demo-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found linux with Node.js 25.9.0. ${NODE_ADVICE}\n`);
  });

  it('does not advise another Node.js on a platform the tool runs on with none', () => {
    assert.strictEqual(unsupportedEnvironment(DEMO_ENVIRONMENT, 'win32', '25.9.0'), 'demo-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found win32 with Node.js 25.9.0.\n');
  });
});
