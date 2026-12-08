import { Array, Effect, Function, Option, pipe, Predicate, Record, Schema, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { issuePath, issueUrl, type JiraConnection, jiraRefusal, readJira, requireKey, sendJira } from '#src/features/jira/api/jira-client.ts';
import { issueStatus } from '#src/features/jira/model/jira-issue-details.ts';
import { JiraCreatedSchema, type JiraTransition, JiraTransitionsSchema } from '#src/features/jira/model/jira-records.ts';
import { markdownToAdf } from '#src/features/jira/model/markdown-adf.ts';
import type { IssueFields } from '#src/features/tracker/model/issue-field-values.ts';
import { AddLinkSchema, type LINK_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { CREATE_ISSUE_OPERATION, TRANSITION_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { TrackerCall } from '#src/features/tracker/model/tracker.ts';

/**
 * Reads the answer of a create.
 */
const decodeCreated = HttpClientResponse.schemaBodyJson(JiraCreatedSchema);

/**
 * Reads the transitions an issue can take.
 */
const decodeTransitions = HttpClientResponse.schemaBodyJson(JiraTransitionsSchema);

/**
 * Whether a link input adds a link, not removes one.
 */
const isAddLink = Schema.is(AddLinkSchema);

/**
 * The fields of an issue as Jira takes them: a `description` given as Markdown text becomes rich text, every other field
 * goes as it is given.
 */
const jiraFields = (fields: IssueFields) => {
  return Record.map(fields, (value, name) => {
    if (name === 'description' && Predicate.isString(value)) {
      return markdownToAdf(value);
    }

    return value;
  });
};

/**
 * The body of a create: the given fields, then the parent, the description converted from Markdown, the type by name,
 * the project and the title as summary.
 */
const createBody = (input: Parameters<TrackerCall<typeof CREATE_ISSUE_OPERATION>>[0]) => {
  const parent = Option.match(input.parent, {
    onNone: Function.constant({}),
    onSome: (key) => {
      return {
        parent: {
          key,
        },
      };
    },
  });

  return {
    fields: {
      ...jiraFields(input.fields),
      ...parent,
      description: markdownToAdf(input.descriptionMd),
      issuetype: {
        name: input.type,
      },
      project: {
        key: input.project,
      },
      summary: input.title,
    },
  };
};

/**
 * `create_issue`: `POST /rest/api/3/issue` with the project, the type by name, the title as summary, the description
 * converted from Markdown, the parent and the given fields; answers the new issue's key and URL.
 */
export const createIssue = (jira: JiraConnection): TrackerCall<typeof CREATE_ISSUE_OPERATION> => {
  return Effect.fn('jiraCreateIssue')(function* (input) {
    const request = yield* Effect.orDie(HttpClientRequest.bodyJson(HttpClientRequest.post('/rest/api/3/issue'), createBody(input)));

    const created = yield* readJira(
      jira,
      {
        operation: 'create_issue',
        request,
      },
      decodeCreated,
    );

    return {
      key: created.key,
      url: issueUrl(jira.config, created.key),
    };
  });
};

/**
 * `update`: `PUT /rest/api/3/issue/{key}` with the given fields, a Markdown `description` converted to rich text.
 */
export const update = (jira: JiraConnection): TrackerCall<typeof UPDATE_OPERATION> => {
  return Effect.fn('jiraUpdate')(function* (input) {
    const key = yield* requireKey(jira, 'update', input.key);

    const request = yield* Effect.orDie(
      HttpClientRequest.bodyJson(HttpClientRequest.put(issuePath(key)), {
        fields: jiraFields(input.fields),
      }),
    );

    yield* sendJira(jira, {
      operation: 'update',
      request,
    });

    return {};
  });
};

/**
 * The status names a status word stands for, in lower case: the configured ones, or the word itself.
 */
const statusNames = (jira: JiraConnection, word: string) => {
  return pipe(Record.get(jira.config.statuses, word), Option.getOrElse(Function.constant([word])), Array.map(String.toLowerCase));
};

/**
 * The transition that leads to one of the given statuses, or the refusal that names the statuses the issue can reach.
 */
const transitionTo = (word: string, names: readonly string[], transitions: readonly JiraTransition[]) => {
  const chosen = Array.findFirst(transitions, (transition) => {
    return Array.contains(names, String.toLowerCase(transition.to.name));
  });

  return Effect.mapError(Effect.fromOption(chosen), () => {
    const reachable = Array.map(transitions, (transition) => {
      return transition.to.name;
    });

    return jiraRefusal('transition', 'invalid', `no transition leads to ${word}; the issue can move to: ${Array.join(reachable, ', ')}`);
  });
};

/**
 * `transition`: moves the issue along the transition that leads to the status the word names (`statuses` of the
 * configuration, or the status's own name, in any case), and answers the status it then has.
 */
export const transition = (jira: JiraConnection): TrackerCall<typeof TRANSITION_OPERATION> => {
  return Effect.fn('jiraTransition')(function* (input) {
    const key = yield* requireKey(jira, 'transition', input.key);

    const available = yield* readJira(
      jira,
      {
        operation: 'transition',
        request: HttpClientRequest.get(issuePath(key, '/transitions')),
      },
      decodeTransitions,
    );

    const chosen = yield* transitionTo(input.to, statusNames(jira, input.to), available.transitions);

    const request = yield* Effect.orDie(
      HttpClientRequest.bodyJson(HttpClientRequest.post(issuePath(key, '/transitions')), {
        transition: {
          id: chosen.id,
        },
      }),
    );

    yield* sendJira(jira, {
      operation: 'transition',
      request,
    });

    return {
      status: issueStatus(chosen.to),
    };
  });
};

/**
 * The request of a link input: adding the link, the type by its configured Jira name and `from` as the inward issue, or
 * removing the link of an id.
 */
const linkRequest = Effect.fnUntraced(function* (jira: JiraConnection, input: Parameters<TrackerCall<typeof LINK_OPERATION>>[0]) {
  if (!isAddLink(input)) {
    return HttpClientRequest.delete(`/rest/api/3/issueLink/${encodeURIComponent(input.remove)}`);
  }

  const from = yield* requireKey(jira, 'link', input.from);
  const to = yield* requireKey(jira, 'link', input.to);

  return yield* Effect.orDie(
    HttpClientRequest.bodyJson(HttpClientRequest.post('/rest/api/3/issueLink'), {
      inwardIssue: {
        key: from,
      },
      outwardIssue: {
        key: to,
      },
      type: {
        name: Option.getOrElse(Record.get(jira.config.linkTypes, input.type), Function.constant(input.type)),
      },
    }),
  );
});

/**
 * `link`: adds a link (`POST /rest/api/3/issueLink`), `from` as the inward issue, so `from` blocks `to` for `Blocks`; or
 * removes the link of an id (`DELETE /rest/api/3/issueLink/{id}`).
 */
export const link = (jira: JiraConnection): TrackerCall<typeof LINK_OPERATION> => {
  return Effect.fn('jiraLink')(function* (input) {
    const request = yield* linkRequest(jira, input);

    yield* sendJira(jira, {
      operation: 'link',
      request,
    });

    return {};
  });
};
