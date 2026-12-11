import { Effect, Schema, Struct } from 'effect';

import { StateSchema } from '#src/features/claim/model/claim-records.ts';

/**
 * An issue of a list of the queue: its number, title and labels, whether the owner filed it by hand, and whether it has
 * the label `priority`.
 */
export const QueueEntrySchema = Schema.Struct({
  byOwner: Schema.Boolean,
  labels: Schema.Array(Schema.String),
  number: Schema.Int,
  priority: Schema.Boolean,
  title: Schema.String,
});

/**
 * An issue of the queue, decoded.
 */
export type QueueEntry = typeof QueueEntrySchema.Type;

/**
 * An issue a run works on: its entry, the state its comment holds and the run that holds it until when, each `null`
 * where there is none.
 */
export const InProgressEntrySchema = QueueEntrySchema.mapFields(
  Struct.assign({
    claim: Schema.NullOr(
      Schema.Struct({
        holder: Schema.String,
        until: Schema.DateTimeUtcFromString,
      }),
    ),
    state: Schema.NullOr(StateSchema),
  }),
);

/**
 * An issue a run works on, decoded.
 */
export type InProgressEntry = typeof InProgressEntrySchema.Type;

/**
 * The answer of `queue`: the numbers of the issues that pause the agents, or the open issues in the lists an agent
 * works through.
 */
export const QueueSchema = Schema.Union([
  Schema.Struct({
    pausedBy: Schema.Array(Schema.Int),
    status: Schema.Literal('paused'),
  }),
  Schema.Struct({
    inProgress: Schema.Array(InProgressEntrySchema),
    ready: Schema.Array(QueueEntrySchema),
    status: Schema.Literal('open'),
    untriaged: Schema.Array(QueueEntrySchema),
    waitingForOwner: Schema.Array(QueueEntrySchema),
  }),
]);

/**
 * The answer of `queue`, decoded.
 */
export type Queue = typeof QueueSchema.Type;

/**
 * Writes the answer of `queue` as one line of JSON.
 */
const encodeQueueJson = Schema.encodeEffect(Schema.fromJsonString(QueueSchema));

/**
 * Writes the answer of `queue` as one line of JSON. A value of the schema's own type always encodes, so a failure is a
 * defect.
 */
export const encodeQueue = (queue: Queue) => {
  return Effect.orDie(encodeQueueJson(queue));
};
