import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema } from 'effect';

import { HANDLER_FIELDS, HookEventSchema } from '#src/features/claude/model/hook-vocabulary.ts';

describe('Hook vocabulary', () => {
  it('lists the events Claude Code runs hooks on, each once', () => {
    assert.isTrue(Schema.is(HookEventSchema)('PreToolUse'));
    assert.isTrue(Schema.is(HookEventSchema)('SessionStart'));
    assert.isTrue(Schema.is(HookEventSchema)('Stop'));
    assert.isFalse(Schema.is(HookEventSchema)('Bogus'));
    assert.strictEqual(Array.dedupe(HookEventSchema.literals).length, HookEventSchema.literals.length);
  });

  it('names the string fields each handler type needs', () => {
    assert.deepStrictEqual(HANDLER_FIELDS.lookup('command'), Option.some(['command']));
    assert.deepStrictEqual(HANDLER_FIELDS.lookup('http'), Option.some(['url']));
    assert.deepStrictEqual(HANDLER_FIELDS.lookup('mcp_tool'), Option.some(['server', 'tool']));
    assert.isTrue(Option.isNone(HANDLER_FIELDS.lookup('bogus')));
  });
});
