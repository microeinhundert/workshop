import { Array, Effect, Function, Option, pipe, Record, Result, Schema, Struct } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { type JiraConnection, jiraRefusal, readJira, requireKey } from '#src/features/jira/api/jira-client.ts';
import { JIRA_PAGE_SIZE, jqlString, searchAll, searchPage } from '#src/features/jira/lib/jira-search.ts';
import { type JiraFoundIssue, JiraMyselfSchema, ParentFieldsSchema, SprintFieldSchema } from '#src/features/jira/model/jira-records.ts';
import type { ACTIVE_SPRINT_OPERATION, CHILDREN_OPERATION, FIELDS_OPERATION, TRACKER_WHOAMI_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { Sprint } from '#src/features/tracker/model/tracker-records.ts';
import type { TrackerCall } from '#src/features/tracker/model/tracker.ts';

/**
 * Reads the account of the credentials.
 */
const decodeMyself = HttpClientResponse.schemaBodyJson(JiraMyselfSchema);

/**
 * Reads the parent a found issue names.
 */
const decodeParentFields = Schema.decodeUnknownOption(ParentFieldsSchema);

/**
 * Reads the sprints of a sprint field.
 */
const decodeSprints = Schema.decodeUnknownOption(SprintFieldSchema);

/**
 * The key of the parent a found issue names, if it names one.
 */
const parentKeyOf = (issue: JiraFoundIssue) => {
  return pipe(
    decodeParentFields(issue.fields ?? {}),
    Option.flatMapNullishOr((fields) => {
      return fields.parent?.key;
    }),
    Result.fromOption(Function.constVoid),
  );
};

/**
 * `children`: which of the issues another issue names as its parent (`parent in (…)`), in the order given.
 */
export const children = (jira: JiraConnection): TrackerCall<typeof CHILDREN_OPERATION> => {
  return Effect.fn('jiraChildren')(function* (input) {
    if (!Array.isReadonlyArrayNonEmpty(input.keys)) {
      return {
        parents: [],
      };
    }

    const keys = yield* Effect.forEach(
      input.keys,
      (key) => {
        return requireKey(jira, 'children', key);
      },
      {
        concurrency: 1,
      },
    );

    const issues = yield* searchAll(jira, {
      fields: ['parent'],
      jql: `parent in (${Array.join(Array.map(keys, jqlString), ', ')})`,
      operation: 'children',
    });

    const parents = Array.filterMap(issues, parentKeyOf);

    return {
      parents: Array.intersection(keys, parents),
    };
  });
};

/**
 * The field ids of a project: the configured ones, with the project's own overrides.
 */
export const projectFields = (jira: JiraConnection, project: string) => {
  return Struct.assign(jira.config.fields, Option.getOrElse(Record.get(jira.config.projectFields, project), Function.constant({})));
};

/**
 * `fields`: the field ids the configuration gives the project.
 */
export const fields = (jira: JiraConnection): TrackerCall<typeof FIELDS_OPERATION> => {
  return (input) => {
    return Effect.succeed(projectFields(jira, input.project));
  };
};

/**
 * The sprints of a found issue's sprint field, none when the field is empty or of another form.
 */
const sprintsOf = (sprintField: string) => {
  return (issue: JiraFoundIssue): readonly Sprint[] => {
    return pipe(Option.fromNullishOr(issue.fields?.[sprintField]), Option.flatMap(decodeSprints), Option.flatMap(Option.fromNullishOr), Option.getOrElse(Array.empty<Sprint>));
  };
};

/**
 * `active_sprint`: the first active sprint of the open sprints the project's issues are in, read from the configured
 * `sprint` field; a project with no `sprint` field configured does not support it.
 */
export const activeSprint = (jira: JiraConnection): TrackerCall<typeof ACTIVE_SPRINT_OPERATION> => {
  return Effect.fn('jiraActiveSprint')(function* (input) {
    const sprintField = yield* pipe(
      Record.get(projectFields(jira, input.project), 'sprint'),
      Effect.fromOption,
      Effect.mapError(() => {
        return jiraRefusal('active_sprint', 'unsupported', `no sprint field is configured for ${input.project}`);
      }),
    );

    const query = {
      fields: [sprintField],
      jql: `project = ${jqlString(input.project)} AND sprint in openSprints()`,
      operation: 'active_sprint',
    };

    const page = yield* searchPage(jira, query, {
      limit: JIRA_PAGE_SIZE,
      token: Option.none(),
    });

    const sprints = Array.flatMap(page.issues, sprintsOf(sprintField));

    return {
      sprint: Array.findFirst(sprints, (sprint) => {
        return sprint.state === 'active';
      }),
    };
  });
};

/**
 * `whoami`: the account the credentials sign in as (`GET /rest/api/3/myself`).
 */
export const whoami = (jira: JiraConnection): TrackerCall<typeof TRACKER_WHOAMI_OPERATION> => {
  return Effect.fn('jiraWhoami')(function* () {
    const myself = yield* readJira(
      jira,
      {
        operation: 'whoami',
        request: HttpClientRequest.get('/rest/api/3/myself'),
      },
      decodeMyself,
    );

    return {
      accountId: myself.accountId,
      name: myself.displayName,
    };
  });
};
