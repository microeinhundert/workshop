import { Array, Effect, Function, Number, Option, pipe, Predicate, Schema, String, Struct } from 'effect';

import { ghApi, ghApiWithBody, ghReader, type GitHubConnection, invalidInput, runGh, withNote } from '#src/features/github/api/gh-run.ts';
import { type GitHubIssuesConfig, requireIssueNumber } from '#src/features/github/api/github-issue-reads.ts';
import { findStatus, GitHubIssueStateSchema, type GitHubIssueStatus, labelsAfter } from '#src/features/github/model/github-issue-status.ts';
import type { AddLinkSchema, CREATE_ISSUE_OPERATION, LINK_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { LinkId } from '#src/features/tracker/model/tracker-records.ts';

/**
 * The link type GitHub Issues supports: the issue `from` is a sub-issue of the issue `to`.
 */
const PARENT_LINK = 'parent';

/**
 * The id of a `parent` link, as `get_issue` gives it: `parent:<child>:<parent>`.
 */
const PARENT_LINK_ID = /^parent:(?<child>[1-9]\d*):(?<parent>[1-9]\d*)$/u;

/**
 * An issue as GitHub's REST API answers for it: its number, its database id (which the sub-issue endpoints take), URL,
 * state and labels.
 */
const RestIssueSchema = Schema.Struct({
  html_url: Schema.String,
  id: Schema.Int,
  labels: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  number: Schema.Int,
  state: GitHubIssueStateSchema,
});

/**
 * An issue as GitHub's REST API answers for it.
 */
type RestIssue = typeof RestIssueSchema.Type;

/**
 * Reads an issue GitHub's REST API answered with.
 */
const readRestIssue = ghReader(RestIssueSchema);

/**
 * Reads an issue of the repository by its number through the REST API.
 */
const restIssue = (connection: GitHubConnection, operation: string, number: number) => {
  return readRestIssue(connection, operation, ghApi(`repos/${connection.repository}/issues/${number}`));
};

/**
 * Makes the issue of the given database id a sub-issue of the issue of the given number.
 */
const addSubIssue = Effect.fn('addSubIssue')(function* (connection: GitHubConnection, operation: string, link: { readonly childId: number; readonly parent: number }) {
  const request = yield* ghApiWithBody(
    {
      sub_issue_id: link.childId,
    },
    '-X',
    'POST',
    `repos/${connection.repository}/issues/${link.parent}/sub_issues`,
  );

  yield* runGh(connection, operation, request);
});

/**
 * The input of `create_issue`.
 */
type CreateIssueInput = (typeof CREATE_ISSUE_OPERATION.request.Type)['input'];

/**
 * The REST body of a new issue: its fields by GitHub's names, its type when one is given, its title and its body.
 */
const issueBody = (input: CreateIssueInput) => {
  const type = Option.match(Option.liftPredicate(input.type, String.isNonEmpty), {
    onNone: Function.constant({}),
    onSome: (name) => {
      return {
        type: name,
      };
    },
  });

  return Struct.assign(Struct.assign(input.fields, type), {
    body: input.descriptionMd,
    title: input.title,
  });
};

/**
 * The number of the issue a key names, once GitHub has it.
 */
const existingIssueNumber = Effect.fn('existingIssueNumber')(function* (connection: GitHubConnection, key: string) {
  const number = yield* requireIssueNumber('create_issue', key);

  yield* restIssue(connection, 'create_issue', number);

  return number;
});

/**
 * The number of the parent a new issue names, if any, once it is known to exist, so a missing parent fails before the
 * issue is created.
 */
const existingParent = (connection: GitHubConnection, parent: Option.Option<string>) => {
  return Option.match(parent, {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (key) => {
      return Effect.asSome(existingIssueNumber(connection, key));
    },
  });
};

/**
 * Makes a just-created issue a sub-issue of its parent; a failure names the created issue, so the caller links it
 * instead of creating it again.
 */
const linkCreated = (connection: GitHubConnection, created: RestIssue, parent: number) => {
  return addSubIssue(connection, 'create_issue', {
    childId: created.id,
    parent,
  }).pipe(
    Effect.mapError((failure) => {
      return withNote(failure, `issue ${created.number} was created (${created.html_url}) but is not yet a sub-issue of ${parent}: link it with link {from: "${created.number}", to: "${parent}", type: "parent"} instead of creating it again`);
    }),
  );
};

/**
 * `create_issue`: a new issue in the repository `project` names (`owner/name`), or the configured one when it names
 * none, with `fields` sent as GitHub's own fields (`labels`, `assignees`, `milestone` …) and `type` as its issue type;
 * a `parent`, which must exist before the issue is created, makes it a sub-issue of that issue.
 */
export const createIssue = Effect.fn('createIssue')(function* (config: GitHubConnection, input: CreateIssueInput) {
  const connection = Struct.assign(config, {
    repository: Option.getOrElse(Option.liftPredicate(input.project, String.isNonEmpty), Function.constant(config.repository)),
  });

  const parent = yield* existingParent(connection, input.parent);
  const request = yield* ghApiWithBody(issueBody(input), '-X', 'POST', `repos/${connection.repository}/issues`);
  const created = yield* readRestIssue(connection, 'create_issue', request);

  if (Option.isSome(parent)) {
    yield* linkCreated(connection, created, parent.value);
  }

  return {
    key: `${created.number}`,
    url: created.html_url,
  };
});

/**
 * `update`: sets fields of an issue, by GitHub's own names (`title`, `body`, `labels`, `assignees`, `milestone` …).
 */
export const updateIssue = Effect.fn('updateIssue')(function* (config: GitHubConnection, input: (typeof UPDATE_OPERATION.request.Type)['input']) {
  const number = yield* requireIssueNumber('update', input.key);
  const request = yield* ghApiWithBody(input.fields, '-X', 'PATCH', `repos/${config.repository}/issues/${number}`);

  yield* runGh(config, 'update', request);

  return {};
});

/**
 * Sets the state of an issue to the target status's and swaps the labels of the configured statuses for its.
 */
const moveIssue = Effect.fn('moveIssue')(function* (config: GitHubIssuesConfig, number: number, target: GitHubIssueStatus) {
  const issue = yield* restIssue(config, 'transition', number);

  const labels = labelsAfter(
    config.statuses,
    target,
    Array.map(issue.labels, (label) => {
      return label.name;
    }),
  );

  const request = yield* ghApiWithBody(
    {
      labels,
      state: target.state,
    },
    '-X',
    'PATCH',
    `repos/${config.repository}/issues/${number}`,
  );

  yield* runGh(config, 'transition', request);
});

/**
 * `transition`: moves an issue to the status of the given name: sets its state and swaps the labels of the configured
 * statuses for the target's. A name that is no status is refused as `invalid`.
 */
export const transitionIssue = Effect.fn('transitionIssue')(function* (config: GitHubIssuesConfig, input: { readonly key: string; readonly to: string }) {
  const number = yield* requireIssueNumber('transition', input.key);

  const target = yield* Effect.fromOption(findStatus(config.statuses, input.to)).pipe(
    Effect.mapError(() => {
      return invalidInput('transition', `${input.to} is not a status of ${config.repository}`);
    }),
  );

  yield* moveIssue(config, number, target);

  return {
    status: {
      category: target.category,
      name: target.name,
    },
  };
});

/**
 * The child and parent of a `parent` link by its id, or the refusal of an id that names none.
 */
const requireParentLink = (id: LinkId) => {
  return pipe(
    id,
    String.match(PARENT_LINK_ID),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap((groups) => {
      return Option.all({
        child: Number.parse(groups.child ?? ''),
        parent: Number.parse(groups.parent ?? ''),
      });
    }),
    Effect.fromOption,
    Effect.mapError(() => {
      return invalidInput('link', `${id} is not the id of a GitHub sub-issue link`);
    }),
  );
};

/**
 * Removes the issue of the given database id from the sub-issues of the issue of the given number.
 */
const removeSubIssue = Effect.fn('removeSubIssue')(function* (connection: GitHubConnection, link: { readonly childId: number; readonly parent: number }) {
  const request = yield* ghApiWithBody(
    {
      sub_issue_id: link.childId,
    },
    '-X',
    'DELETE',
    `repos/${connection.repository}/issues/${link.parent}/sub_issue`,
  );

  yield* runGh(connection, 'link', request);
});

/**
 * Removes the `parent` link of the given id.
 */
const removeParentLink = Effect.fn('removeParentLink')(function* (config: GitHubConnection, id: LinkId) {
  const link = yield* requireParentLink(id);
  const child = yield* restIssue(config, 'link', link.child);

  yield* removeSubIssue(config, {
    childId: child.id,
    parent: link.parent,
  });

  return {};
});

/**
 * The input of `link` that adds a link.
 */
type AddLink = typeof AddLinkSchema.Type;

/**
 * Adds a link of the given type: `parent` makes `from` a sub-issue of `to`.
 */
const addParentLink = Effect.fn('addParentLink')(function* (config: GitHubConnection, link: AddLink) {
  if (link.type !== PARENT_LINK) {
    return yield* invalidInput('link', `GitHub Issues links only as ${PARENT_LINK}, not ${link.type}`);
  }

  const childNumber = yield* requireIssueNumber('link', link.from);
  const parent = yield* requireIssueNumber('link', link.to);
  const child = yield* restIssue(config, 'link', childNumber);

  yield* addSubIssue(config, 'link', {
    childId: child.id,
    parent,
  });

  return {};
});

/**
 * `link`: adds or removes a `parent` link, the one link GitHub Issues has: `{from, to, type: "parent"}` makes `from` a
 * sub-issue of `to`, `{remove: "parent:<child>:<parent>"}` undoes it. Any other type is refused as `invalid`.
 */
export const linkIssues = (config: GitHubConnection, input: (typeof LINK_OPERATION.request.Type)['input']) => {
  if (Predicate.hasProperty(input, 'remove')) {
    return removeParentLink(config, input.remove);
  }

  return addParentLink(config, input);
};
