import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Function, Option, Predicate, Record, Ref, type Schema } from 'effect';

import type { PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import type { ForgePort } from '#src/features/forge/model/forge.ts';
import { HAND_OFF_CONSTRUCTORS } from '#src/features/hand-off/lib/hand-off-constructors.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import type { IssueDetails } from '#src/features/tracker/model/tracker-records.ts';
import { callFailureFields, ExternalNotFound } from '#src/shared/model/protocol-failures.ts';
import { git } from '#tests/helpers/git-repositories.ts';
import { standInForge } from '#tests/helpers/stand-in-forge.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * What a Bash call printed when a test names nothing else.
 */
const NOTHING_PRINTED = {
  stdout: '',
};

/**
 * A finished call of an MCP tool: the tool, the issue its input names (Atlassian's `issueIdOrKey`) and its answer.
 */
interface McpCall {
  readonly issue: Option.Option<string>;
  readonly response: Schema.Json;
  readonly tool: string;
}

/**
 * The rule of a hand-off check's constructor with the given options, under the constructor's name as its id.
 */
export const handOffRule = Effect.fnUntraced(function* (name: string, options: Schema.Json = {}) {
  const constructor = yield* Effect.fromOption(
    Array.findFirst(HAND_OFF_CONSTRUCTORS, (candidate) => {
      return candidate.name === name;
    }),
  ).pipe(Effect.orDie);

  const rule: PolicyRule = yield* Effect.fromResult(
    constructor.requireRule(options, {
      id: PolicyIdSchema.make(name),
    }),
  );

  return rule;
});

/**
 * A stop of the session in the given working copy, its transcript (with the given lines) outside it, and the final
 * reply Claude Code hands the hook, if any.
 */
export const stopWith = Effect.fnUntraced(function* (root: string, transcript: string = '', reply: Option.Option<string> = Option.none()) {
  const transcripts = yield* temporaryDirectory({
    'transcript.jsonl': transcript,
  });

  const stop: StopInput = {
    ...stopIn(root, transcripts),
    lastAssistantMessage: reply,
  };

  return stop;
});

/**
 * Checks a new branch out in a working copy and records it as touched by the stop's session.
 */
export const touchBranch = Effect.fnUntraced(function* (root: string, branch: string, stop: StopInput) {
  yield* git(root, ['checkout', '--quiet', '-b', branch]);
  yield* recordTouch(stop, root);
});

/**
 * A Bash call about to run the command in the folder.
 */
export const bashBefore = (command: string, cwd: string): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    cwd,
  });
};

/**
 * A Bash call that ran the command in the folder and printed the given answer.
 */
export const bashAfter = (command: string, cwd: string, response: Schema.Json = NOTHING_PRINTED): HookInput => {
  return HookInputSchema.cases.PostToolUse.make({
    ...preToolUse(command),
    cwd,
    event: 'PostToolUse',
    toolResponse: response,
  });
};

/**
 * A finished call of an MCP tool, from the folder.
 */
export const mcpCall = (call: McpCall, cwd: string): HookInput => {
  const issue = Option.match(call.issue, {
    onNone: Function.constant({}),
    onSome: (issueIdOrKey) => {
      return {
        issueIdOrKey,
      };
    },
  });

  return HookInputSchema.cases.PostToolUse.make({
    ...preToolUse(''),
    cwd,
    event: 'PostToolUse',
    toolInput: {
      command: Option.none(),
      filePath: Option.none(),
      notebookPath: Option.none(),
      ...issue,
    },
    toolName: call.tool,
    toolResponse: call.response,
  });
};

/**
 * A pull request of the given head branch, open and ready unless the changes say otherwise.
 */
export const pullRequestOf = (head: string, changes: Partial<PullRequest> = {}): PullRequest => {
  return {
    author: 'ada',
    base: 'develop',
    body: '',
    createdAt: '2026-01-01T10:00:00Z',
    draft: false,
    editedAt: Option.none(),
    finish: Option.none(),
    fork: false,
    head,
    headCommittedAt: Option.none(),
    headSha: 'c0ffee0',
    number: 7,
    state: 'open',
    threads: [],
    title: 'Change',
    url: 'https://github.com/team/app/pull/7',
    ...changes,
  };
};

/**
 * The `not_found` refusal of a stand-in adapter's operation.
 */
const notFound = (executable: string, operation: string) => {
  return () => {
    return ExternalNotFound.make(callFailureFields(executable, operation, 'not found'));
  };
};

/**
 * The pull request `pr_get` asks for among the given ones by head branch: by its head, or by its number.
 */
const askedPullRequest = (byBranch: { readonly [key: string]: PullRequest }, input: Parameters<ForgePort['prGet']>[0]) => {
  if (Predicate.hasProperty(input, 'branch')) {
    return Record.get(byBranch, input.branch);
  }

  return Array.findFirst(Record.values(byBranch), (pullRequest) => {
    return pullRequest.number === input.number;
  });
};

/**
 * The name a `pr_get` input is recorded under: the branch, or `#` and the number.
 */
const askedName = (input: Parameters<ForgePort['prGet']>[0]) => {
  if (Predicate.hasProperty(input, 'branch')) {
    return input.branch;
  }

  return `#${input.number}`;
};

/**
 * The repository the stand-in forge works on, whose default branch is `develop`.
 */
const REPOSITORY = {
  archived: false,
  defaultBranch: 'develop',
  nameWithOwner: 'team/app',
  private: true,
  url: 'https://github.com/team/app',
};

/**
 * A forge that knows the given pull requests by head branch (any other is `not_found`), whose default branch is
 * `develop`, and records what it was asked for.
 */
export const pullRequestForge = Effect.fnUntraced(function* (byBranch: { readonly [key: string]: PullRequest }) {
  const asked = yield* Ref.make<readonly string[]>([]);

  const forge = standInForge({
    prGet: (input) => {
      const answer = Effect.fromOption(askedPullRequest(byBranch, input)).pipe(Effect.mapError(notFound('gh', 'pr_get')));

      return Effect.andThen(Ref.update(asked, Array.append(askedName(input))), answer);
    },
    repoGet: Function.constant(Effect.succeed(REPOSITORY)),
  });

  return {
    asked: Ref.get(asked),
    forge,
  };
});

/**
 * An issue as the tracker reads it, in progress and of level 0 unless the changes say otherwise.
 */
export const issueOf = (key: string, changes: Partial<IssueDetails> = {}): IssueDetails => {
  return {
    assignee: Option.none(),
    descriptionMd: '',
    fields: {},
    key,
    links: [],
    parent: Option.none(),
    status: {
      category: 'in_progress',
      name: 'In Progress',
    },
    title: `Issue ${key}`,
    type: Option.some({
      level: 0,
      name: 'Story',
    }),
    ...changes,
  };
};

/**
 * A tracker answer for `get_issue` from the given issues by key; any other key is `not_found`.
 */
export const issuesByKey = (issues: readonly IssueDetails[]) => {
  return (input: { readonly key: string }) => {
    const found = Array.findFirst(issues, (issue) => {
      return issue.key === input.key;
    });

    return Effect.fromOption(found).pipe(Effect.mapError(notFound('fake-tracker', 'get_issue')));
  };
};
