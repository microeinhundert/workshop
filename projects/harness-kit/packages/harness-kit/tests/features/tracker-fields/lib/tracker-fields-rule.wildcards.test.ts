import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Function } from 'effect';

import { mcpCall } from '#tests/helpers/hand-off-checks.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { CAPABILITIES, fieldsAnswer, fixesOf, PROJECTS, withFields } from '#tests/helpers/tracker-fields-world.ts';

/**
 * A finished MCP call of the given tool that names the issue `HAP-4` in the field `field`.
 */
const toolCall = (tool: string, field = 'issueIdOrKey') => {
  return (cwd: string) => {
    return mcpCall(
      {
        input: {
          [field]: 'HAP-4',
        },
        response: 'done',
        tool,
      },
      cwd,
    );
  };
};

/**
 * The capabilities of a tracker whose MCP write tools are the given names.
 */
const writeTools = (mcpWriteTools: readonly string[]) => {
  return {
    capabilities: Function.constant(
      Effect.succeed({
        ...CAPABILITIES,
        mcpWriteTools,
      }),
    ),
  };
};

layer(SESSION_STATE_LAYER)('tracker-fields wildcard tool names', (it) => {
  it.effect.each([
    {
      other: 'mcp__acme-jira__getJiraIssue',
      pattern: '*__createJiraIssue',
      position: 'leading',
    },
    {
      other: 'mcp__acme-jira__getJiraIssue',
      pattern: 'mcp__*__createJiraIssue',
      position: 'middle',
    },
    {
      other: 'other__acme-jira__createJiraIssue',
      pattern: 'mcp__*',
      position: 'trailing',
    },
  ])('a $position * in an MCP write tool name matches any run of characters', ({ other, pattern }) => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-4', {
          estimate: null,
        }),
      ];

      const setup = {
        answers: writeTools([pattern]),
        options: {
          projects: PROJECTS,
        },
      };

      const matched = yield* fieldsAnswer(toolCall('mcp__acme-jira__createJiraIssue'), issues, setup);
      const unmatched = yield* fieldsAnswer(toolCall(other), issues, setup);

      assert.deepStrictEqual([fixesOf(matched.decision, 'HAP-4').length, unmatched.asked], [1, 0]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a * in the middle of an issueKeyFields tool name picks the field for any server name', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(
        toolCall('mcp__acme-jira__updateIssue', 'id'),
        [
          withFields('HAP-4', {
            estimate: null,
          }),
        ],
        {
          answers: writeTools(['mcp__*__updateIssue']),
          options: {
            issueKeyFields: {
              'mcp__*__updateIssue': 'id',
            },
            projects: PROJECTS,
          },
        },
      );

      assert.strictEqual(fixesOf(decision, 'HAP-4').length, 1);
    }).pipe(withEnvironment({}));
  });
});
