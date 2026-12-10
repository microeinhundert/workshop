// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * `decide`, the one operation of an external Policy: the hook call, in Claude Code's names of the fields the kit reads
 * (`hook_event_name`, `session_id`, `tool_name`, `tool_input.command` …), → `{decision}`, a Decision as an in-process
 * Policy returns it, tagged by `_tag` (`{"_tag": "Deny", "reason": …, "fix": …}`).
 */
export const DECIDE_OPERATION = defineOperation(
  'decide',
  HookInputSchema,
  Schema.Struct({
    decision: DecisionSchema,
  }),
);
