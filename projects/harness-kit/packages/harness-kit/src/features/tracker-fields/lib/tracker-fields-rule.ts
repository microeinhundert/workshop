import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, Predicate, Result } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { allowFilePath } from '#src/features/config/lib/policy-override.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { type FieldHints, gapFixes, type IssueGaps } from '#src/features/tracker-fields/model/gap-fixes.ts';
import { CHECKED_FIELDS, decodeRequiredFields, issueGaps, mergedFields } from '#src/features/tracker-fields/model/required-fields.ts';
import { OverrideFileUnreadable } from '#src/features/tracker-fields/model/tracker-fields-failures.ts';
import type { RequiredFields, TrackerFieldsOptions } from '#src/features/tracker-fields/model/tracker-fields-options.ts';
import { type FinishedCall, mcpInputIssue, writtenKeys } from '#src/features/tracker-fields/model/tracker-writes.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import type { IssueDetails, Sprint } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * A call the check lets through.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The path of the user's override file, unless it lies inside the project, which the agent could write.
 */
const overridePath = Effect.fnUntraced(function* (file: string, input: HookInput) {
  const path = yield* Path.Path;
  const absolute = yield* allowFilePath(file);
  const project = yield* Effect.map(sessionVariable('CLAUDE_PROJECT_DIR'), Option.getOrElse(Function.constant(input.cwd)));

  return Option.liftPredicate(absolute, () => {
    return !liesWithin(path, absolute, path.resolve(project));
  });
});

/**
 * The refusal of an override file that exists but cannot be used, naming it and the problem.
 */
const unreadableOverride = (file: string) => {
  return (problem: { readonly message: string }) => {
    return OverrideFileUnreadable.make({
      message: `the override file ${shownName(file)} cannot be used: ${problem.message}`,
      path: file,
    });
  };
};

/**
 * The required fields of the override file at the path, if there is one; none when it does not exist. A file that
 * cannot be read or is not JSON of the form fails with `OverrideFileUnreadable`, so the check fails by its fail mode
 * instead of checking without the override.
 */
const readOverride = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* absentWhenMissing(fileSystem.readFileString(file)).pipe(Effect.mapError(unreadableOverride(file)));

  if (Option.isNone(text)) {
    return Option.none<RequiredFields>();
  }

  return yield* decodeRequiredFields(text.value).pipe(Effect.asSome, Effect.mapError(unreadableOverride(file)));
});

/**
 * The required fields of the options with the user's override file deep-merged on top. A file inside the project, which
 * the agent could write, or one that does not exist is not read.
 */
const requiredFields = Effect.fnUntraced(function* (options: TrackerFieldsOptions, input: HookInput) {
  const written: RequiredFields = mergedFields({}, options);

  if (Predicate.isUndefined(options.overrideFile)) {
    return written;
  }

  const file = yield* overridePath(options.overrideFile, input);

  if (Option.isNone(file)) {
    return written;
  }

  const override = yield* readOverride(file.value);

  return Option.match(override, {
    onNone: Function.constant(written),
    onSome: (found) => {
      return mergedFields(written, found);
    },
  });
});

/**
 * The finished call as the write detection reads it, an MCP tool's issue read from the input field the options name for
 * it; none for any other event.
 */
const finishedCall = (input: HookInput, options: TrackerFieldsOptions): Option.Option<FinishedCall> => {
  return Option.map(Option.liftPredicate(input, HookInputSchema.guards.PostToolUse), (call) => {
    return {
      command: call.toolInput.command,
      issue: mcpInputIssue(call.toolName, call.toolInput.raw, options.issueKeyFields ?? {}),
      response: call.toolResponse,
      tool: call.toolName,
    };
  });
};

/**
 * Which of the issues are parents, as the tracker's `children` tells; a tracker without it names none.
 */
const parentsAmong = Effect.fnUntraced(function* (keys: readonly string[]) {
  if (!Array.isReadonlyArrayNonEmpty(keys)) {
    return [];
  }

  const tracker = yield* Tracker;

  return yield* tracker
    .children({
      keys,
    })
    .pipe(
      Effect.map((answer) => {
        return answer.parents;
      }),
      Effect.catchTag('ExternalUnsupported', () => {
        return Effect.succeed(Array.empty<string>());
      }),
    );
});

/**
 * The active sprint of an issue's project when the issue lacks a sprint; none when the project has none open.
 */
const activeSprintFor = Effect.fnUntraced(function* (issue: IssueDetails, lacksSprint: boolean) {
  if (!lacksSprint) {
    return Option.none<Sprint>();
  }

  const tracker = yield* Tracker;

  const answer = yield* tracker.activeSprint({
    project: issueKeyProject(issue.key),
  });

  return answer.sprint;
});

/**
 * The gaps of the written issues: each issue's own, the issues that lack an estimate asked once whether they are
 * parents (`children`), and the active sprint of each project an issue lacks one in.
 */
const writtenGaps = Effect.fnUntraced(function* (issues: readonly IssueDetails[], fields: RequiredFields) {
  const unestimated = Array.filterMap(issues, (issue) => {
    if (!Array.contains(issueGaps(issue, fields, []), 'estimate')) {
      return Result.failVoid;
    }

    return Result.succeed(issue.key);
  });

  const parents = yield* parentsAmong(unestimated);

  return yield* Effect.forEach(
    issues,
    Effect.fnUntraced(function* (issue: IssueDetails) {
      const gaps = issueGaps(issue, fields, parents);
      const activeSprint = yield* activeSprintFor(issue, Array.contains(gaps, 'sprint'));

      const found: IssueGaps = {
        activeSprint,
        gaps,
        issue,
      };

      return found;
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * The written issues as the tracker reads them, with the fields the check needs.
 */
const writtenIssues = (keys: readonly string[]) => {
  return Tracker.use((tracker) => {
    return Effect.forEach(
      keys,
      (key) => {
        return tracker.getIssue({
          fields: CHECKED_FIELDS,
          key,
        });
      },
      {
        concurrency: 'unbounded',
      },
    );
  });
};

/**
 * The answer to the issues a write touched: a refusal with a fix per gap when one is incomplete, else an allow.
 */
const answerWrite = Effect.fnUntraced(function* (keys: readonly [string, ...string[]], fields: RequiredFields, hints: FieldHints) {
  const issues = yield* writtenIssues(keys);
  const checked = yield* writtenGaps(issues, fields);

  const incomplete = Array.filter(checked, (found) => {
    return Array.isReadonlyArrayNonEmpty(found.gaps);
  });

  if (!Array.isReadonlyArrayNonEmpty(incomplete)) {
    return ALLOW;
  }

  const fixes = gapFixes(incomplete, hints);

  const refusal: Decision = DecisionSchema.cases.Deny.make({
    ...ownFixWhen(fixes.custom),
    facts: {
      key: Array.join(
        Array.map(incomplete, ({ issue }) => {
          return issue.key;
        }),
        ', ',
      ),
    },
    fix: fixes.text,
    reason: 'The write landed, but the tracker is not true yet: these issues are in progress and incomplete.',
  });

  return refusal;
});

/**
 * The issues a finished call wrote to, as the tracker's `capabilities` tell what counts as a write.
 */
const callKeys = Effect.fnUntraced(function* (call: FinishedCall, input: HookInput) {
  const tracker = yield* Tracker;
  const capabilities = yield* tracker.capabilities({});
  const start = yield* commandStart(input.cwd);

  return writtenKeys(call, start, capabilities);
});

/**
 * The `run` of the tracker-fields Policy (P16): after a tool call that wrote to the tracker, as the tracker's
 * `capabilities` tell (its MCP write tools and command-line patterns), checks every issue it wrote that is in progress
 * for the required fields of its project, and objects with a fix for each gap. Every other call is allowed; a tracker
 * that cannot be read fails the check, which fails open.
 */
export const trackerFieldsRule = (options: TrackerFieldsOptions): RuleRun => {
  return Effect.fnUntraced(function* (input: HookInput) {
    const call = finishedCall(input, options);

    if (Option.isNone(call)) {
      return ALLOW;
    }

    const keys = yield* callKeys(call.value, input);

    if (!Array.isReadonlyArrayNonEmpty(keys)) {
      return ALLOW;
    }

    const fields = yield* requiredFields(options, input);

    return yield* answerWrite(keys, fields, options.hints ?? {});
  });
};
