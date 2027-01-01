import type { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { ghRun } from '@microeinhundert/git';
import { REPOSITORY } from '@microeinhundert/owner-dashboard-documents';
import { Array, Duration, Effect, HashMap, Option, Schema, String, Tuple } from 'effect';

import { GithubRecordSchema, type GithubState, OpenPullRequestSchema } from '#src/features/comparing/model/github-record.ts';
import { CommandRefused } from '#src/shared/model/command-failures.ts';

/**
 * How long GitHub may take for its answer.
 */
const DEADLINE = Duration.seconds(30);

/**
 * What GitHub is asked about every number.
 */
const FIELDS = '__typename ... on Issue { state labels(first: 20) { nodes { name } } } ... on PullRequest { state mergedAt }';

/**
 * What the record of a number is called in the question, and so in the answer.
 */
const aliasOf = (number: number): `n${number}` => {
  return `n${number}`;
};

/**
 * One question for all numbers, so that all of the answer is of one moment.
 */
const questionOf = (numbers: readonly number[]) => {
  const records = Array.map(Array.dedupe(numbers), (number) => {
    return `${aliasOf(number)}: issueOrPullRequest(number: ${number}) { ${FIELDS} }`;
  });

  const open = 'open: pullRequests(states: OPEN, baseRefName: "main", first: 100) { nodes { isDraft number title } }';

  return `{ repository(owner: "${REPOSITORY.owner}", name: "${REPOSITORY.name}") { ${Array.join([open, ...records], ' ')} } }`;
};

/**
 * A number GitHub does not know. It answers all the others beside it.
 */
const UnknownNumberSchema = Schema.Struct({
  type: Schema.Literal('NOT_FOUND'),
});

/**
 * What GitHub answers: the open pull requests, and a record or nothing for each number. Any fault but an unknown number
 * makes the answer unreadable, since a record that is missing would then say nothing about the number.
 */
const AnswerSchema = Schema.fromJsonString(
  Schema.Struct({
    data: Schema.Struct({
      repository: Schema.StructWithRest(
        Schema.Struct({
          open: Schema.Struct({
            nodes: Schema.Array(OpenPullRequestSchema),
          }),
        }),
        [Schema.Record(Schema.TemplateLiteral(['n', Schema.Int]), Schema.NullOr(GithubRecordSchema))],
      ),
    }),
    errors: Schema.optionalKey(Schema.Array(UnknownNumberSchema)),
  }),
);

/**
 * Reads what GitHub answers.
 */
const decodeAnswer = Schema.decodeEffect(AnswerSchema);

/**
 * GitHub did not answer, with what is known of the reason.
 */
const unanswered = (cause: ProcessUnfinished | Schema.SchemaError, reason: string) => {
  return CommandRefused.make({
    cause,
    message: `GitHub gave no answer that can be read. ${reason}`,
  });
};

/**
 * Asks GitHub about the numbers, and gives its answer.
 */
const answerTo = Effect.fnUntraced(function* (numbers: readonly number[]) {
  const { stderr, stdout } = yield* ghRun(
    {
      args: ['api', 'graphql', '-f', `query=${questionOf(numbers)}`],
    },
    {
      deadline: DEADLINE,
    },
  ).pipe(
    Effect.mapError((cause) => {
      return unanswered(cause, cause.message);
    }),
  );

  // The exit code says nothing here: it is 1 for a number that does not exist too.
  return yield* decodeAnswer(stdout).pipe(
    Effect.mapError((cause) => {
      return unanswered(cause, String.trim(stderr));
    }),
  );
});

/**
 * What GitHub says now of the numbers, and which pull requests are open.
 */
export const githubState = Effect.fn('githubState')(function* (numbers: readonly number[]) {
  const {
    data: { repository },
  } = yield* answerTo(numbers);

  const known = Array.map(numbers, (number) => {
    return Option.map(Option.fromNullishOr(repository[aliasOf(number)]), (record) => {
      return Tuple.make(number, record);
    });
  });

  const state: GithubState = {
    open: repository.open.nodes,
    records: HashMap.fromIterable(Array.getSomes(known)),
  };

  return state;
});
