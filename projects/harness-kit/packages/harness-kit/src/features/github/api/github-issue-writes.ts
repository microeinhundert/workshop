import { Array, Effect, Function, Match, Number, Option, pipe, Predicate, Schema, String, Struct } from 'effect';

import { ghApi, ghApiWithBody, ghReader, type GhRequest, invalidInput, runGh, withNote } from '#src/features/github/api/gh-run.ts';
import { requireIssueNumber } from '#src/features/github/api/github-issue-reads.ts';
import type { GitHubConnection, GitHubIssuesConfig } from '#src/features/github/model/github-config.ts';
import { findStatus, GitHubIssueStateSchema, type GitHubIssueStatus, labelsAfter } from '#src/features/github/model/github-issue-status.ts';
import type { AddLinkSchema, LINK_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { CREATE_ISSUE_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { LinkId } from '#src/features/tracker/model/tracker-records.ts';

/**
 * The link types GitHub Issues supports: `parent`, the issue `from` is a sub-issue of the
 * issue `to`, and `blocks`, the issue `from` blocks the issue `to` (an issue dependency).
 */
const LinkTypeSchema = Schema.Literals(['parent', 'blocks']);

/**
 * A link type GitHub Issues supports.
 */
type LinkType = typeof LinkTypeSchema.Type;

/**
 * Whether a link type is one GitHub Issues supports.
 */
const isLinkType = Schema.is(LinkTypeSchema);

/**
 * The id of a link, as `get_issue` gives it: `<type>:<from>:<to>`,
 * such as `parent:<child>:<parent>` or `blocks:<blocker>:<blocked>`.
 */
const LINK_ID = /^(?<type>parent|blocks):(?<from>[1-9]\d*):(?<to>[1-9]\d*)$/u;

/**
 * A link between two issues of the repository, by their numbers.
 */
interface NumberedLink {
  readonly from: number;
  readonly to: number;
  readonly type: LinkType;
}

/**
 * An issue as GitHub's REST API answers for it: its number, its database
 * id (which the sub-issue endpoints take), URL, state and labels.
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
 * The number of the parent a new issue names, if any, once it is known
 * to exist, so a missing parent fails before the issue is created.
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
 * Makes a just-created issue a sub-issue of its parent; a failure names
 * the created issue, so the caller links it instead of creating it again.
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

  const target = yield* Effect.fromOption(findStatus(config.statuses, input.to), () => {
    return invalidInput('transition', `${input.to} is not a status of ${config.repository}`);
  });

  yield* moveIssue(config, number, target);

  return {
    status: {
      category: target.category,
      name: target.name,
    },
  };
});

/**
 * The type and issues of a link by its id, or the refusal of an id that names none.
 */
const requireLink = (id: LinkId) => {
  return pipe(
    id,
    String.match(LINK_ID),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap((groups): Option.Option<NumberedLink> => {
      return Option.all({
        from: Number.parse(groups.from ?? ''),
        to: Number.parse(groups.to ?? ''),
        type: Option.liftPredicate(groups.type, isLinkType),
      });
    }),
    Effect.fromOption(() => {
      return invalidInput('link', `${id} is not the id of a GitHub sub-issue or blocks link`);
    }),
  );
};

/**
 * A link to change, with the database id of its issue `from`, which GitHub's link endpoints take.
 */
interface LinkChange {
  readonly fromId: number;
  readonly link: NumberedLink;
}

/**
 * A builder of the REST request that changes a link: adds it or removes it.
 */
type LinkRequest = (connection: GitHubConnection, change: LinkChange) => Effect.Effect<GhRequest>;

/**
 * The REST path of a link's issue `to`.
 */
const targetPath = (connection: GitHubConnection, link: NumberedLink) => {
  return `repos/${connection.repository}/issues/${link.to}`;
};

/**
 * The REST request that adds a link: a sub-issue of `to`, or a dependency of `to` on the issue that blocks it.
 */
const addRequest: LinkRequest = (connection, change) => {
  return Match.value(change.link.type).pipe(
    Match.when('parent', () => {
      return ghApiWithBody(
        {
          sub_issue_id: change.fromId,
        },
        '-X',
        'POST',
        `${targetPath(connection, change.link)}/sub_issues`,
      );
    }),
    Match.when('blocks', () => {
      return ghApiWithBody(
        {
          issue_id: change.fromId,
        },
        '-X',
        'POST',
        `${targetPath(connection, change.link)}/dependencies/blocked_by`,
      );
    }),
    Match.exhaustive,
  );
};

/**
 * The REST request that removes a link: a sub-issue of `to`, or a dependency of `to` on the issue that blocks it.
 */
const removeRequest: LinkRequest = (connection, change) => {
  return Match.value(change.link.type).pipe(
    Match.when('parent', () => {
      return ghApiWithBody(
        {
          sub_issue_id: change.fromId,
        },
        '-X',
        'DELETE',
        `${targetPath(connection, change.link)}/sub_issue`,
      );
    }),
    Match.when('blocks', () => {
      return Effect.succeed(ghApi('-X', 'DELETE', `${targetPath(connection, change.link)}/dependencies/blocked_by/${change.fromId}`));
    }),
    Match.exhaustive,
  );
};

/**
 * Adds or removes a link with the given request: reads the issue `from` for its database id, then sends the request.
 */
const changeLink = Effect.fn('changeLink')(function* (connection: GitHubConnection, link: NumberedLink, request: LinkRequest) {
  const from = yield* restIssue(connection, 'link', link.from);

  const sent = yield* request(connection, {
    fromId: from.id,
    link,
  });

  yield* runGh(connection, 'link', sent);

  return {};
});

/**
 * Removes the link of the given id.
 */
const removeLink = Effect.fn('removeLink')(function* (connection: GitHubConnection, id: LinkId) {
  const link = yield* requireLink(id);

  return yield* changeLink(connection, link, removeRequest);
});

/**
 * The input of `link` that adds a link.
 */
type AddLink = typeof AddLinkSchema.Type;

/**
 * Adds a link of the given type: `parent` makes `from` a sub-issue of `to`, `blocks` makes `from` block `to`.
 */
const addLink = Effect.fn('addLink')(function* (connection: GitHubConnection, link: AddLink) {
  const type = link.type;

  if (!isLinkType(type)) {
    return yield* invalidInput('link', `GitHub Issues links only as ${Array.join(LinkTypeSchema.literals, ' or ')}, not ${type}`);
  }

  const from = yield* requireIssueNumber('link', link.from);
  const to = yield* requireIssueNumber('link', link.to);

  return yield* changeLink(
    connection,
    {
      from,
      to,
      type,
    },
    addRequest,
  );
});

/**
 * `link`: adds or removes a link of the two GitHub Issues has: `{from, to, type: "parent"}` makes
 * `from` a sub-issue of `to`, `{from, to, type: "blocks"}` makes `from` block `to` (an issue
 * dependency), and `{remove: id}` undoes either by the id `get_issue` gives it
 * (`parent:<child>:<parent>`, `blocks:<blocker>:<blocked>`). Any other type is refused as `invalid`.
 */
export const linkIssues = (config: GitHubConnection, input: (typeof LINK_OPERATION.request.Type)['input']) => {
  if (Predicate.hasProperty(input, 'remove')) {
    return removeLink(config, input.remove);
  }

  return addLink(config, input);
};
