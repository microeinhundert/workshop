import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema } from 'effect';

import { appliedSources, type RulesOptions, RulesOptionsSchema, rulesSettings } from '#src/features/rules/model/rules-options.ts';

/**
 * Options of the Policy, decoded, whose sources a case writes.
 */
const PLAIN_OPTIONS: RulesOptions = {
  deadlineMillis: 1000,
  sources: [],
  target: '.claude/rules/acme',
};

/**
 * Whether options with the given target decode.
 */
const decodesTarget = (target: string): boolean => {
  return Schema.is(RulesOptionsSchema)({
    ...PLAIN_OPTIONS,
    target,
  });
};

describe('rules options', () => {
  it('refuses a target outside .claude/rules, so the sync never empties a folder of the project', () => {
    assert.deepStrictEqual(Array.map(['src', '.claude/rules', '.claude/rules/../../src', '/tmp/rules', '.claude/rules/harness/', '.claude/rules//harness', '.claude/rules/acme'], decodesTarget), [false, false, false, false, false, false, true]);
  });

  it('orders the sources always, then stack, then group, keeping the written order within a scope', () => {
    const settings = rulesSettings({
      ...PLAIN_OPTIONS,
      sources: [
        {
          from: 'group',
          into: '',
          scope: 'group',
        },
        {
          from: 'stack-a',
          into: '',
          scope: 'stack',
        },
        {
          from: 'always',
          into: '',
          scope: 'always',
        },
        {
          from: 'stack-b',
          into: '',
          scope: 'stack',
        },
      ],
    });

    assert.deepStrictEqual(
      Array.map(settings.sources, (source) => {
        return source.from;
      }),
      ['always', 'stack-a', 'stack-b', 'group'],
    );
  });

  it('fills a stack and a group that are plain folder names, and skips a source whose placeholder has no plain value', () => {
    const sources = rulesSettings({
      ...PLAIN_OPTIONS,
      sources: [
        {
          from: 'rules/{stack}',
          into: '{stack}',
          scope: 'stack',
        },
        {
          from: 'groups/{group}',
          into: '{stack}',
          scope: 'group',
        },
      ],
    }).sources;

    const plain = appliedSources(sources, {
      group: Option.some('platform'),
      stack: Option.some('node'),
    });

    const escaping = appliedSources(sources, {
      group: Option.some('../etc'),
      stack: Option.some('node'),
    });

    const stackless = appliedSources(sources, {
      group: Option.some('platform'),
      stack: Option.none(),
    });

    assert.deepStrictEqual(plain, [
      {
        from: 'rules/node',
        into: 'node',
        templated: true,
      },
      {
        from: 'groups/platform',
        into: 'node',
        templated: true,
      },
    ]);
    assert.deepStrictEqual(escaping, [
      {
        from: 'rules/node',
        into: 'node',
        templated: true,
      },
    ]);
    assert.deepStrictEqual(stackless, []);
  });
});
