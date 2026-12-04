import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function } from 'effect';

import { callFailureFields, ExternalRefused } from '#src/shared/model/protocol-failures.ts';
import { mcpCall } from '#tests/helpers/hand-off-checks.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { bash, CAPABILITIES, fieldsAnswer, fixesOf, PROJECTS, refusal, update, withFields } from '#tests/helpers/tracker-fields-world.ts';

layer(SESSION_STATE_LAYER)('tracker-fields writes', (it) => {
  it.effect('an MCP transition is matched by the issue its input names; an MCP create through the key it answered', () => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-1', {
          estimate: null,
        }),
        withFields('HAP-2', {
          estimate: null,
        }),
      ];

      const transition = yield* fieldsAnswer((cwd) => {
        return mcpCall(
          {
            input: {
              issueIdOrKey: 'HAP-1',
            },
            response: {
              success: true,
            },
            tool: 'mcp__atlassian__transitionJiraIssue',
          },
          cwd,
        );
      }, issues);

      const created = yield* fieldsAnswer((cwd) => {
        return mcpCall(
          {
            input: {
              projectKey: 'HAP',
            },
            response: {
              id: '10002',
              key: 'HAP-2',
            },
            tool: 'mcp__atlassian__createJiraIssue',
          },
          cwd,
        );
      }, issues);

      assert.deepStrictEqual([fixesOf(transition.decision, 'HAP-1').length, fixesOf(created.decision, 'HAP-2').length], [1, 1]);
    }).pipe(withEnvironment({}));
  });

  it.effect("an MCP tool's issue is read from the input field the options name for the tool, Atlassian's issueIdOrKey by default", () => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-3', {
          estimate: null,
        }),
      ];

      const setup = {
        answers: {
          capabilities: Function.constant(
            Effect.succeed({
              ...CAPABILITIES,
              mcpWriteTools: ['mcp__atlassian__*', 'mcp__tracker__update_issue'],
            }),
          ),
        },
        options: {
          issueKeyFields: {
            'mcp__tracker__*': 'id',
          },
          projects: PROJECTS,
        },
      };

      const atlassian = yield* fieldsAnswer(
        (cwd) => {
          return mcpCall(
            {
              input: {
                issueIdOrKey: 'HAP-3',
              },
              response: 'updated',
              tool: 'mcp__atlassian__editJiraIssue',
            },
            cwd,
          );
        },
        issues,
        setup,
      );

      const other = yield* fieldsAnswer(
        (cwd) => {
          return mcpCall(
            {
              input: {
                id: 'HAP-3',
                issueIdOrKey: 'HAP-9',
              },
              response: 'updated',
              tool: 'mcp__tracker__update_issue',
            },
            cwd,
          );
        },
        issues,
        setup,
      );

      assert.deepStrictEqual([fixesOf(atlassian.decision, 'HAP-3').length, fixesOf(other.decision, 'HAP-3').length, other.asked], [1, 1, 1]);
    }).pipe(withEnvironment({}));
  });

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
  ])('a $position * in an MCP write tool name matches any run of characters', ({ other: otherTool, pattern }) => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-4', {
          estimate: null,
        }),
      ];

      const setup = {
        answers: {
          capabilities: Function.constant(
            Effect.succeed({
              ...CAPABILITIES,
              mcpWriteTools: [pattern],
            }),
          ),
        },
        options: {
          projects: PROJECTS,
        },
      };

      const call = (tool: string) => {
        return (cwd: string) => {
          return mcpCall(
            {
              input: {
                issueIdOrKey: 'HAP-4',
              },
              response: 'created',
              tool,
            },
            cwd,
          );
        };
      };

      const matched = yield* fieldsAnswer(call('mcp__acme-jira__createJiraIssue'), issues, setup);
      const other = yield* fieldsAnswer(call(otherTool), issues, setup);

      assert.deepStrictEqual([fixesOf(matched.decision, 'HAP-4').length, other.asked], [1, 0]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a * in the middle of an issueKeyFields tool name picks the field for any server name', () => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-5', {
          estimate: null,
        }),
      ];

      const { decision } = yield* fieldsAnswer(
        (cwd) => {
          return mcpCall(
            {
              input: {
                id: 'HAP-5',
              },
              response: 'updated',
              tool: 'mcp__acme-jira__updateIssue',
            },
            cwd,
          );
        },
        issues,
        {
          answers: {
            capabilities: Function.constant(
              Effect.succeed({
                ...CAPABILITIES,
                mcpWriteTools: ['mcp__*__updateIssue'],
              }),
            ),
          },
          options: {
            issueKeyFields: {
              'mcp__*__updateIssue': 'id',
            },
            projects: PROJECTS,
          },
        },
      );

      assert.strictEqual(fixesOf(decision, 'HAP-5').length, 1);
    }).pipe(withEnvironment({}));
  });

  it.effect('a shell create is matched on the key it printed', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(bash('jira issue create --project HAP --summary Login', 'Created HAP-7 https://tracker.example/browse/HAP-7'), [
        withFields('HAP-7', {
          estimate: null,
        }),
      ]);

      assert.include(refusal(decision), 'HAP-7: no estimate');
    }).pipe(withEnvironment({}));
  });

  it.effect('twg with global options is matched, an update and a create alike', () => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-1', {
          estimate: null,
        }),
        withFields('HAP-8', {
          estimate: null,
        }),
      ];

      const updated = yield* fieldsAnswer(bash('twg -o json --output-summary none jira workitem update --id HAP-1 --summary x'), issues);
      const created = yield* fieldsAnswer(bash('twg -o json jira workitem create --project HAP', '{"key":"HAP-8"}'), issues);

      assert.deepStrictEqual([fixesOf(updated.decision, 'HAP-1').length, fixesOf(created.decision, 'HAP-8').length], [1, 1]);
    }).pipe(withEnvironment({}));
  });

  it.effect('also matched: --description-file, a curl POST to an issue’s transitions, CI=1 sudo, a for-loop body, jira issue move and $(twg …)', () => {
    return Effect.gen(function* () {
      const issues = [
        withFields('HAP-1', {
          estimate: null,
        }),
      ];

      const commands = [
        'twg jira workitem update --id HAP-1 --description-file body.md',
        'curl -s -XPOST https://tracker.example/rest/api/3/issue/HAP-1/transitions -d @t.json',
        'CI=1 sudo twg jira workitem transition --id HAP-1 --to Done',
        'for key in HAP-1; do twg jira workitem update --id $key; done',
        'jira issue move HAP-1 "In Progress"',
        'echo $(twg jira workitem update --id HAP-1)',
      ];

      const answers = yield* Effect.forEach(
        commands,
        (command) => {
          return Effect.map(fieldsAnswer(bash(command), issues), (answer) => {
            return answer.decision._tag;
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, ['Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny']);
    }).pipe(withEnvironment({}));
  });

  it.effect('never matched: a read, a commit naming a write, a quoted echo, a commit "HAP-1 - move it", a search with a write in its query, a backticked mention', () => {
    return Effect.gen(function* () {
      const commands = [
        'twg jira workitem get --id HAP-1',
        'git commit -m "twg jira workitem update --id HAP-1"',
        'echo "jira issue move HAP-1"',
        'git commit -m "HAP-1 - move it"',
        'twg confluence search "jira issue edit HAP-1"',
        'git commit -m "run `jira issue edit HAP-1` later"',
      ];

      const answers = yield* Effect.forEach(
        commands,
        (command) => {
          return fieldsAnswer(bash(command), [
            withFields('HAP-1', {
              estimate: null,
            }),
          ]);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(answers, (answer) => {
          return [answer.decision._tag, answer.asked];
        }),
        Array.map(commands, Function.constant(['Allow', 0])),
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('a tracker that cannot be reached fails the check, which fails open', () => {
    return Effect.gen(function* () {
      const unreachable = ExternalRefused.make({
        ...callFailureFields('jira', 'get_issue', 'unreachable'),
        kind: 'network',
      });

      const failure = yield* fieldsAnswer(update('HAP-1'), [], {
        answers: {
          getIssue: Function.constant(Effect.fail(unreachable)),
        },
      }).pipe(Effect.flip);

      assert.include(failure.message, 'unreachable');
    }).pipe(withEnvironment({}));
  });
});
