import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Function, Option, type Schema, String, Struct } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { IssueFields } from '#src/features/tracker/model/issue-field-values.ts';
import { AccountIdSchema, type IssueDetails, SprintIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';
import { recordingTracker, type TrackerAnswers } from '#tests/helpers/fake-tracker.ts';
import { bashAfter, handOffRule, issueOf, issuesByKey } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';

/**
 * A `twg` command line: global options between `twg` and its `jira` group.
 */
const TWG = globalThis.String.raw`twg(?: +-{1,2}[a-z-]+(?: +[a-z]+)?)* +jira workitem`;

/**
 * What the stand-in Jira tracker reports as a write.
 */
export const CAPABILITIES = {
  cliWritePatterns: [
    RegExpTextSchema.make(globalThis.String.raw`jira issue (?:create|move|edit|assign)\b`),
    RegExpTextSchema.make(globalThis.String.raw`pnpm run jira:write\b`),
    RegExpTextSchema.make(`${TWG} (?:create|create-bulk|update|transition|bulk-transition)\\b`),
    RegExpTextSchema.make(globalThis.String.raw`curl\b.*-X ?(?:PUT|POST)\b.*rest/api/[0-9]+/issue`),
  ],
  createPatterns: [RegExpTextSchema.make(globalThis.String.raw`jira issue create\b`), RegExpTextSchema.make(`${TWG} create`)],
  issueUrlTemplate: 'https://tracker.example/browse/{key}',
  keyPattern: RegExpTextSchema.make('[A-Z][A-Z0-9]*-[0-9]+'),
  mcpWriteTools: ['mcp__atlassian__createJiraIssue', 'mcp__atlassian__editJiraIssue', 'mcp__atlassian__transitionJiraIssue'],
  operations: [],
};

/**
 * The required fields of the reference's boards by project: LEG without estimate and sprint, HAPI held to nothing but
 * its owner and description, RS without an epic owner, FB held to nothing; HAP and WH get the defaults.
 */
export const PROJECTS = {
  FB: {
    description: false,
    estimate: false,
    owner: false,
    sprint: false,
  },
  HAPI: {
    estimate: false,
    sprint: false,
  },
  LEG: {
    estimate: false,
    sprint: false,
  },
  RS: {
    epicOwner: false,
  },
};

/**
 * How a test sets the tracker up: answers that replace the stand-in's, and the check's options (the reference's
 * boards unless given).
 */
interface Setup {
  readonly answers?: TrackerAnswers;
  readonly options?: Schema.Json;
}

/**
 * A complete issue in progress: owned, described, estimated and in the active sprint.
 */
export const complete = (key: string, changes: Partial<IssueDetails> = {}) => {
  return issueOf(key, {
    assignee: Option.some({
      accountId: AccountIdSchema.make('ada'),
      name: 'Ada',
    }),
    descriptionMd: 'Fix the login.',
    fields: {
      estimate: 3,
      sprint: [
        {
          id: 42,
          name: 'Sprint 42',
          state: 'active',
        },
      ],
      subtasks: [],
    },
    ...changes,
  });
};

/**
 * A complete issue with the given fields replaced.
 */
export const withFields = (key: string, fields: IssueFields, changes: Partial<IssueDetails> = {}) => {
  return complete(key, {
    ...changes,
    fields: Struct.assign(complete(key).fields ?? {}, fields),
  });
};

/**
 * The stand-in tracker's answers: the given issues, an active sprint 42, no parents and the Jira capabilities.
 */
const trackerAnswers = (issues: readonly IssueDetails[], answers: TrackerAnswers): TrackerAnswers => {
  return {
    activeSprint: Function.constant(
      Effect.succeed({
        sprint: Option.some({
          id: SprintIdSchema.make(42),
          name: 'Sprint 42',
          state: 'active',
        }),
      }),
    ),
    capabilities: Function.constant(Effect.succeed(CAPABILITIES)),
    children: Function.constant(
      Effect.succeed({
        parents: [],
      }),
    ),
    getIssue: issuesByKey(issues),
    ...answers,
  };
};

/**
 * The check's answer to one call, on a tracker with the given issues, and how many issues it read.
 */
export const fieldsAnswer = Effect.fnUntraced(function* (call: (cwd: string) => HookInput, issues: readonly IssueDetails[], setup: Setup = {}) {
  const cwd = yield* temporaryDirectory();

  const rule = yield* handOffRule(
    'tracker-fields',
    setup.options ?? {
      projects: PROJECTS,
    },
  );

  const { calls, tracker } = yield* recordingTracker(trackerAnswers(issues, setup.answers ?? {}));
  const decision = yield* rule.run(call(cwd)).pipe(placedAt(cwd), Effect.provideService(Tracker, tracker));

  const made = yield* calls;

  const reads = Array.filter(made, (record) => {
    return record.method === 'getIssue';
  });

  return {
    asked: reads.length,
    decision,
  };
});

/**
 * A Bash call that ran the command and printed the given text.
 */
export const bash = (command: string, printed = '') => {
  return (cwd: string) => {
    return bashAfter(command, cwd, {
      stdout: printed,
    });
  };
};

/**
 * The text of a refusal, empty for any other Decision.
 */
export const refusal = (decision: Decision) => {
  if (!DecisionSchema.guards.Deny(decision)) {
    return '';
  }

  return `${decision.reason}\n${decision.fix}`;
};

/**
 * The lines of the fix that name the given key.
 */
export const fixesOf = (decision: Decision, key: string) => {
  return Array.filter(String.split(refusal(decision), '\n'), String.includes(`${key}:`));
};

/**
 * An update of the given key with `twg`.
 */
export const update = (key: string) => {
  return bash(`twg jira workitem update --id ${key} --summary "Login"`);
};
