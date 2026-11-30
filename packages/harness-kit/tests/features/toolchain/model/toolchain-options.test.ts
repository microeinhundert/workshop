import { assert, describe, it } from '@effect/vitest';

import { toolchainLoosenings } from '#src/features/toolchain/model/toolchain-options.ts';

describe('toolchain options', () => {
  it('an extending entry that drops a pin or a required tool, stops a pin blocking or changes it loosens it', () => {
    const loosenings = toolchainLoosenings(
      {
        pins: [
          {
            expect: '1.4.8',
            name: 'tracker-cli',
            versionCommand: ['tracker-cli', '--version'],
          },
          {
            expectFromFile: '.nvmrc',
            match: 'major',
            name: 'node',
            versionCommand: ['node', '-v'],
          },
          {
            expectFromFile: '.ruby-version',
            match: 'prefix',
            name: 'ruby',
            versionCommand: ['ruby', '-v'],
          },
        ],
        required: [
          {
            name: 'jq',
          },
        ],
      },
      {
        overrideEnv: 'ALLOW_ANY',
        pins: [
          {
            blocking: false,
            expect: '1.4.8',
            name: 'tracker-cli',
            versionCommand: ['tracker-cli', '--version'],
          },
          {
            expectFromFile: '.nvmrc',
            match: 'prefix',
            name: 'node',
            versionCommand: ['node', '-v'],
          },
        ],
      },
    );

    assert.deepStrictEqual(loosenings, [
      'drops the required tool jq',
      'stops the pin of tracker-cli refusing prompts',
      'changes the pin of node; keep it as the extended configuration has it',
      'drops the pin of ruby',
      'changes the override variable from HARNESS_ALLOW_ENV_SKEW to ALLOW_ANY',
    ]);
  });

  it('an extending entry that adds a required tool, writes a default out or makes a pin block tightens it', () => {
    const loosenings = toolchainLoosenings(
      {
        pins: [
          {
            blocking: false,
            expect: '1.4.8',
            name: 'tracker-cli',
            versionCommand: ['tracker-cli', '--version'],
          },
        ],
        required: [
          {
            name: 'jq',
          },
        ],
      },
      {
        overrideEnv: 'HARNESS_ALLOW_ENV_SKEW',
        pins: [
          {
            expect: '1.4.8',
            name: 'tracker-cli',
            versionCommand: ['tracker-cli', '--version'],
          },
        ],
        required: [
          {
            name: 'jq',
          },
          {
            name: 'gh',
          },
        ],
      },
    );

    assert.deepStrictEqual(loosenings, []);
  });
});
