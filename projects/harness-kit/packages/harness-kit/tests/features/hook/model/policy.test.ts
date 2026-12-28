import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Option } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { appliesTo, type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { hookInputOf, preToolUse, stop } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A Policy for the given matchers that allows everything.
 */
const policy = (matchers: Pick<Policy, 'agentTypes' | 'events' | 'tools'>): Policy => {
  return {
    ...matchers,
    failMode: 'open',
    id: PolicyIdSchema.make('stand-in'),
    run: () => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    },
    timeout: Duration.seconds(1),
  };
};

/**
 * A `PreToolUse` call of the given tool by the given agent type.
 */
const toolCall = (toolName: string, agentType: Option.Option<string>): HookInput => {
  return {
    ...preToolUse('git status'),
    agentType,
    toolName,
  };
};

describe('Policy', () => {
  it.each([
    {
      applies: true,
      case: 'a tool it names',
      toolName: 'Bash',
      tools: ['Edit', 'Bash'],
    },
    {
      applies: false,
      case: 'a tool it does not name',
      toolName: 'Bash',
      tools: ['Edit', 'Write'],
    },
    {
      applies: true,
      case: 'a tool under a prefix it names',
      toolName: 'mcp__tracker__create_issue',
      tools: ['mcp__tracker__*'],
    },
    {
      applies: true,
      case: 'a tool under a leading wildcard it names',
      toolName: 'mcp__tracker__create_issue',
      tools: ['*__create_issue'],
    },
    {
      applies: true,
      case: 'a tool under a middle wildcard it names',
      toolName: 'mcp__acme__create_issue',
      tools: ['mcp__*__create_issue'],
    },
    {
      applies: false,
      case: 'a tool a middle wildcard does not reach',
      toolName: 'mcp__acme__delete_issue',
      tools: ['mcp__*__create_issue'],
    },
  ])('applies to a call of $case: $applies', ({ applies, toolName, tools }) => {
    assert.strictEqual(
      appliesTo(
        policy({
          events: ['PreToolUse'],
          tools,
        }),
        toolCall(toolName, Option.none()),
      ),
      applies,
    );
  });

  it('applies to every tool when it names none', () => {
    assert.isTrue(
      appliesTo(
        policy({
          events: ['PreToolUse'],
        }),
        toolCall('Read', Option.none()),
      ),
    );
  });

  it('applies only to the events it names', () => {
    assert.isFalse(
      appliesTo(
        policy({
          events: ['PostToolUse'],
        }),
        toolCall('Bash', Option.none()),
      ),
    );
  });

  it.each([
    {
      applies: true,
      tools: ['Bash'],
    },
    {
      applies: false,
      tools: ['Edit'],
    },
  ])('applies to a failed call of Bash when its tools are $tools: $applies', ({ applies, tools }) => {
    assert.strictEqual(
      appliesTo(
        policy({
          events: ['PostToolUseFailure'],
          tools,
        }),
        hookInputOf('PostToolUseFailure'),
      ),
      applies,
    );
  });

  it('ignores its tools on an event without a tool', () => {
    assert.isTrue(
      appliesTo(
        policy({
          events: ['Stop'],
          tools: ['Bash'],
        }),
        stop(false),
      ),
    );
  });

  it.each([
    {
      agentType: Option.some('verifier'),
      applies: true,
    },
    {
      agentType: Option.some('worker'),
      applies: false,
    },
    {
      agentType: Option.none(),
      applies: false,
    },
  ])('applies to the agent types it names: $agentType → $applies', ({ agentType, applies }) => {
    assert.strictEqual(
      appliesTo(
        policy({
          agentTypes: ['verifier'],
          events: ['PreToolUse'],
        }),
        toolCall('Bash', agentType),
      ),
      applies,
    );
  });
});
