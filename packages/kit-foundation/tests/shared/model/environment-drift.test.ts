import { assert, describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';

import type { SupportedEnvironment } from '#src/app/supported-environment.ts';
import { manifestEnvironmentDrift } from '#src/shared/model/environment-drift.ts';

/**
 * Where the demo tool's bin runs.
 */
const DEMO_ENVIRONMENT: SupportedEnvironment = {
  minimumNodeMajor: 26,
  platforms: [
    { name: 'macOS', platform: 'darwin' },
    { name: 'Linux', platform: 'linux' },
  ],
  tool: 'demo-kit',
};

/**
 * The demo tool's bin on the given platforms.
 */
const environmentOn = (platforms: readonly string[]): SupportedEnvironment => {
  return {
    ...DEMO_ENVIRONMENT,
    platforms: Array.map(platforms, (platform) => {
      return {
        name: platform,
        platform,
      };
    }),
  };
};

describe('Environment drift', () => {
  it.prop('finds none where the manifest lists the platforms of the bin, in any order and however often', [Schema.Array(Schema.String)], ([platforms]) => {
    const drift = manifestEnvironmentDrift(environmentOn(platforms), {
      engines: {
        node: '>=26.0.0',
      },
      os: [...Array.reverse(platforms), ...platforms],
    });

    assert.deepStrictEqual(drift, []);
  });

  it.prop('names a manifest that lists the platforms of the bin as one text', [Schema.NonEmptyArray(Schema.String), Schema.String], ([platforms, further]) => {
    const drift = manifestEnvironmentDrift(environmentOn([...platforms, further]), {
      engines: {
        node: '>=26.0.0',
      },
      os: [Array.join([...platforms, further], ', ')],
    });

    assert.lengthOf(drift, 1);
  });

  it('finds none where the manifest names the platforms and the oldest Node.js the bin checks, in any order', () => {
    const drift = manifestEnvironmentDrift(DEMO_ENVIRONMENT, {
      engines: {
        node: '>=26.0.0',
      },
      name: 'demo-kit',
      os: ['linux', 'darwin'],
    });

    assert.deepStrictEqual(drift, []);
  });

  it('names a manifest whose `os` lists other platforms than the bin runs on', () => {
    const drift = manifestEnvironmentDrift(DEMO_ENVIRONMENT, {
      engines: {
        node: '>=26.0.0',
      },
      os: ['darwin', 'linux', 'win32'],
    });

    assert.deepStrictEqual(drift, ['The manifest’s `os` lists darwin, linux, win32, but the bin of demo-kit runs on darwin, linux.']);
  });

  it('names a manifest whose `engines.node` starts at another major version than the bin asks for', () => {
    const drift = manifestEnvironmentDrift(DEMO_ENVIRONMENT, {
      engines: {
        node: '>=28.0.0',
      },
      os: ['darwin', 'linux'],
    });

    assert.deepStrictEqual(drift, ['The manifest’s `engines.node` is >=28.0.0, but the bin of demo-kit asks for Node.js 26 or newer (>=26.0.0).']);
  });

  it('names both fields where the manifest has neither, or is no manifest', () => {
    const expected = ['The manifest’s `os` lists nothing, but the bin of demo-kit runs on darwin, linux.', 'The manifest’s `engines.node` is not set, but the bin of demo-kit asks for Node.js 26 or newer (>=26.0.0).'];

    assert.deepStrictEqual(manifestEnvironmentDrift(DEMO_ENVIRONMENT, {}), expected);
    assert.deepStrictEqual(manifestEnvironmentDrift(DEMO_ENVIRONMENT, 'no manifest'), expected);
  });
});
