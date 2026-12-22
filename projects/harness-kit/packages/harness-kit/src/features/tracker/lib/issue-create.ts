import { Array, Console, Effect, Function, Option } from 'effect';

import { titleRuleViolation } from '#src/features/tracker/model/title-rule.ts';
import { trackerCallFailed, trackerUsageRefused } from '#src/features/tracker/model/tracker-command-failures.ts';
import type { CREATE_ISSUE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { FoundIssue } from '#src/features/tracker/model/tracker-records.ts';
import { dedupeWindowMinutes, type TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { shownLines, shownName } from '#src/shared/model/printed-text.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * An issue to create, as `create_issue` takes it.
 */
type NewIssue = typeof CREATE_ISSUE_OPERATION.request.Type.input;

/**
 * What the agent must do after a create whose outcome the command could not settle.
 */
const NEVER_RETRY_BLIND = 'Never retry a create blind: search the project for the title before you run a create again.';

/**
 * Refuses a title that breaks the configured rule, before the tracker is asked anything.
 */
const checkTitle = (settings: TrackerSettings, title: string) => {
  return Option.fromUndefinedOr(settings.titleRule).pipe(
    Option.flatMap((rule) => {
      return titleRuleViolation(rule, title);
    }),
    Option.match({
      onNone: Function.constant(Effect.void),
      onSome: (violation) => {
        return Effect.fail(trackerUsageRefused(violation));
      },
    }),
  );
};

/**
 * The oldest issue of the project with exactly the new issue's title, created within the configured window.
 */
const findSame = Effect.fn('findSame')(function* (settings: TrackerSettings, issue: NewIssue) {
  const tracker = yield* Tracker;

  const found = yield* tracker.findRecent({
    project: issue.project,
    sinceMinutes: dedupeWindowMinutes(settings),
    title: issue.title,
  });

  return Array.head(found.issues);
});

/**
 * Prints the key of an issue alone on standard output, for a script to read, with the human report on standard error.
 */
const printIssue = Effect.fn('printIssue')(function* (key: string, report: string) {
  yield* Console.error(shownLines(report));
  yield* Console.log(key);
});

/**
 * The words that say what the project of the new issue holds: an issue with its title.
 */
const titled = (issue: NewIssue) => {
  return `an issue titled "${issue.title}"`;
};

/**
 * The key and link of an issue the tracker holds, as a report names it.
 */
const named = (found: FoundIssue) => {
  return `${found.key}. Link: ${found.url}`;
};

/**
 * After a create that failed, searches for the issue it may have created anyway: prints it when the tracker holds it,
 * and otherwise fails with the create's reason and the rule never to retry blind.
 */
const recoverCreate = Effect.fn('recoverCreate')(function* (settings: TrackerSettings, issue: NewIssue, createFailure: ExternalFailure) {
  const found = yield* Effect.mapError(findSame(settings, issue), (searchFailure) => {
    return trackerCallFailed(createFailure, `The search after the failed create failed too (${searchFailure.message}), so whether ${issue.project} holds the issue is unknown. ${NEVER_RETRY_BLIND}`);
  });

  return yield* Option.match(found, {
    onNone: () => {
      return Effect.fail(trackerCallFailed(createFailure, `${issue.project} holds no issue titled "${shownName(issue.title)}" after the failed create. ${NEVER_RETRY_BLIND}`));
    },
    onSome: (same) => {
      return printIssue(same.key, `The create failed (${createFailure.message}), but ${issue.project} holds ${titled(issue)} now: ${named(same)}`);
    },
  });
});

/**
 * Creates the issue and prints its key; a create that fails ends in a search for the issue it may have created.
 */
const createNew = Effect.fn('createNew')(function* (settings: TrackerSettings, issue: NewIssue) {
  const tracker = yield* Tracker;

  yield* tracker.createIssue(issue).pipe(
    Effect.matchEffect({
      onFailure: (failure) => {
        return recoverCreate(settings, issue, failure);
      },
      onSuccess: (created) => {
        return printIssue(created.key, `created ${created.key}. Link: ${created.url}`);
      },
    }),
  );
});

/**
 * `tracker create PROJECT TITLE`: creates an issue once, never twice. The title must keep the configured rule; an issue
 * of the project with exactly the title, created within the configured window, is printed instead of creating another;
 * a search that fails creates nothing; and a create that fails is followed by a search, so an issue the tracker stored
 * anyway is printed instead of failing. The key goes alone to standard output, the report to standard error.
 */
export const createIssueOnce = Effect.fn('createIssueOnce')(function* (settings: TrackerSettings, issue: NewIssue) {
  yield* checkTitle(settings, issue.title);

  const existing = yield* Effect.mapError(findSame(settings, issue), (failure) => {
    return trackerCallFailed(failure, 'Create nothing until the search works: without it, an issue created before cannot be told apart.');
  });

  yield* Option.match(existing, {
    onNone: () => {
      return createNew(settings, issue);
    },
    onSome: (same) => {
      return printIssue(same.key, `${issue.project} already holds ${titled(issue)}: ${named(same)}. Nothing was created.`);
    },
  });
});
