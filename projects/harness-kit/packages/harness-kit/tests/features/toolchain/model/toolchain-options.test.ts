import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { toolchainLoosenings, ToolchainOptionsSchema } from '#src/features/toolchain/model/toolchain-options.ts';

/**
 * The options of the Policy as a configuration writes them.
 */
type WrittenOptions = typeof ToolchainOptionsSchema.Encoded;

/**
 * The ways the local options an entry writes loosen the central ones; none when either are refused.
 */
const looseningsOf = (central: WrittenOptions, local: WrittenOptions) => {
  const decode = Schema.decodeOption(ToolchainOptionsSchema);

  return Option.map(Option.all([decode(central), decode(local)]), ([centralOptions, localOptions]) => {
    return toolchainLoosenings(centralOptions, localOptions);
  });
};

describe('toolchain options', () => {
  it('an extending entry that drops a pin or a required tool, stops a pin blocking or changes it loosens it', () => {
    const loosenings = looseningsOf(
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

    assert.deepStrictEqual(
      loosenings,
      Option.some([
        'drops the required tool jq',
        'stops the pin of tracker-cli refusing prompts',
        'changes the pin of node; keep it as the extended configuration has it',
        'drops the pin of ruby',
        'changes the override variable from HARNESS_ALLOW_ENV_SKEW to ALLOW_ANY',
      ]),
    );
  });

  it('an extending entry that adds a required tool, writes a default out or makes a pin block tightens it', () => {
    const loosenings = looseningsOf(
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

    assert.deepStrictEqual(loosenings, Option.some([]));
  });

  it('a local pin that writes the defaults of its fields out, or leaves out those the central one writes, loosens nothing', () => {
    const bare: WrittenOptions = {
      pins: [
        {
          expect: '1.4.8',
          name: 'tracker-cli',
          versionCommand: ['tracker-cli', '--version'],
        },
      ],
    };

    const writtenOut: WrittenOptions = {
      pins: [
        {
          blocking: true,
          expect: '1.4.8',
          match: 'exact',
          name: 'tracker-cli',
          versionCommand: ['tracker-cli', '--version'],
        },
      ],
    };

    assert.deepStrictEqual([looseningsOf(bare, writtenOut), looseningsOf(writtenOut, bare)], [Option.some([]), Option.some([])]);
  });
});
