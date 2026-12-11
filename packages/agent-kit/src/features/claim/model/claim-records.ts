import { Array, DateTime, Duration, Effect, Function, Option, pipe, Schema, String } from 'effect';

/**
 * The shortest time a claim may be live.
 */
export const MIN_TTL = Duration.minutes(5);

/**
 * The longest time a claim may be live.
 */
export const MAX_TTL = Duration.minutes(720);

/**
 * How long a claim is live where the run names no time.
 */
export const DEFAULT_TTL = Duration.minutes(120);

/**
 * The time a claim is live, in minutes.
 */
export const TtlMinutesSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: Duration.toMinutes(MAX_TTL),
    minimum: Duration.toMinutes(MIN_TTL),
  }),
);

/**
 * What a claim comment's marker holds: the run that claims and for how long, and the attempt that posted it (a random
 * id of one invocation of `claim`, so that a run can tell its own overlapping attempts apart; markers written without
 * one still decode).
 */
export const ClaimMarkerSchema = Schema.Struct({
  attempt: Schema.optionalKey(Schema.NonEmptyString),
  run: Schema.NonEmptyString,
  ttlMinutes: TtlMinutesSchema,
});

/**
 * The marker of a claim comment, decoded.
 */
export type ClaimMarker = typeof ClaimMarkerSchema.Type;

/**
 * A claim on an issue, as its comment shows it: the comment's id, the run, time and attempt its marker names, and when
 * GitHub created the comment, which is when the claim starts.
 */
export const ClaimSchema = Schema.Struct({
  attempt: Schema.optionalKey(Schema.NonEmptyString),
  createdAt: Schema.DateTimeUtc,
  id: Schema.Int,
  run: Schema.NonEmptyString,
  ttlMinutes: TtlMinutesSchema,
});

/**
 * A claim, decoded.
 */
export type Claim = typeof ClaimSchema.Type;

/**
 * A failed attempt of a run at the task: when, which run and what it tried.
 */
export const FailureSchema = Schema.Struct({
  at: Schema.DateTimeUtcFromString,
  run: Schema.String,
  tried: Schema.String,
});

/**
 * A failed attempt, decoded.
 */
export type Failure = typeof FailureSchema.Type;

/**
 * What the state comment of an issue holds, which runs hand to one another: the branch and pull request of the work,
 * the last and next step, a brief, the failed attempts, an older flag `parked` (no decision reads it, the label
 * `ready-for-human` is the truth; a hand-back clears it, and the readable line shows a legacy `true`), and when and by
 * which run it was last written.
 */
export const StateSchema = Schema.Struct({
  branch: Schema.optionalKey(Schema.String),
  brief: Schema.optionalKey(Schema.String),
  failures: Schema.Array(FailureSchema),
  lastStep: Schema.optionalKey(Schema.String),
  nextStep: Schema.optionalKey(Schema.String),
  parked: Schema.optionalKey(Schema.Boolean),
  pullRequest: Schema.optionalKey(Schema.Int),
  updatedAt: Schema.DateTimeUtcFromString,
  updatedBy: Schema.String,
});

/**
 * The state of an issue, decoded.
 */
export type State = typeof StateSchema.Type;

/**
 * The marker word of a claim comment.
 */
const CLAIM_MARKER = 'agent-kit:claim';

/**
 * The marker word of a state comment.
 */
const STATE_MARKER = 'agent-kit:state';

/**
 * The marker's JSON as text, which `-->` inside a string cannot end early: `>` is written as its escape, which JSON
 * reads back as `>`.
 */
const safeAngle = (json: string) => {
  return String.replaceAll(json, '>', '\\u003e');
};

/**
 * The codec of a claim marker's JSON.
 */
const claimMarkerJson = Schema.fromJsonString(ClaimMarkerSchema);

/**
 * The codec of a state's JSON.
 */
const stateJson = Schema.fromJsonString(StateSchema);

/**
 * Reads a claim marker's JSON.
 */
const decodeClaimMarker = Schema.decodeOption(claimMarkerJson);

/**
 * Reads a state's JSON.
 */
const decodeState = Schema.decodeOption(stateJson);

/**
 * Writes a claim marker's JSON.
 */
const encodeClaimMarkerJson = Schema.encodeEffect(claimMarkerJson);

/**
 * Writes a state's JSON.
 */
const encodeStateJson = Schema.encodeEffect(stateJson);

/**
 * Writes a state as one line of JSON. A value of the schema's own type always encodes, so a failure is a defect.
 */
export const encodeState = (state: State) => {
  return Effect.orDie(encodeStateJson(state));
};

/**
 * The text of the marker line `<!-- <word> <json> -->`, which is the comment's first line.
 */
const markerLine = (word: string, json: string) => {
  return `<!-- ${word} ${safeAngle(json)} -->`;
};

/**
 * The JSON of the marker on the first line of a comment, where it starts with the word.
 */
const markerJson = (word: string, body: string) => {
  const prefix = `<!-- ${word} `;
  const suffix = ' -->';
  const line = pipe(body, String.split('\n'), Array.headNonEmpty, String.trimEnd);

  if (!String.startsWith(line, prefix) || !String.endsWith(line, suffix)) {
    return Option.none();
  }

  return Option.some(String.slice(line, prefix.length, line.length - suffix.length));
};

/**
 * The comment that claims an issue: the marker line and a line in words. A value of the schema's own type always
 * encodes, so a failure is a defect.
 */
export const claimBody = Effect.fn('claimBody')(function* (marker: ClaimMarker) {
  const json = yield* Effect.orDie(encodeClaimMarkerJson(marker));

  return `${markerLine(CLAIM_MARKER, json)}\nClaimed by run \`${marker.run}\` for ${marker.ttlMinutes} minutes.`;
});

/**
 * The marker of a claim comment, none where the comment is no claim: the marker is not on its first line or does not
 * decode.
 */
export const claimMarkerOf = (body: string) => {
  return Option.flatMap(markerJson(CLAIM_MARKER, body), decodeClaimMarker);
};

/**
 * A text for the readable part of a comment: the start of an HTML comment is written as an entity, which a reader sees
 * as typed and which hides nothing below it.
 */
const readable = (text: string) => {
  return String.replaceAll(text, '<!--', '&lt;!--');
};

/**
 * A text for a single line of the readable part of a comment: line breaks become spaces, so that it cannot start a line
 * of its own (a list item, a heading).
 */
const oneLine = (text: string) => {
  return pipe(text, String.replaceAll(/\r?\n/gu, ' '), readable);
};

/**
 * A line of a state's rendering for a field the state holds, none where it does not.
 */
const fieldLine = <Value>(value: undefined | Value, line: (present: Value) => string) => {
  return Option.map(Option.fromUndefinedOr(value), line);
};

/**
 * The lines of the failures a state holds, with a heading and a blank line before them, none where it holds none.
 */
const failureLines = (failures: State['failures']) => {
  return Array.match(failures, {
    onEmpty: Function.constant([]),
    onNonEmpty: (listed) => {
      return [
        '',
        'Failures:',
        ...Array.map(listed, (failure) => {
          return `- ${DateTime.formatIso(failure.at)}, run \`${oneLine(failure.run)}\`: ${oneLine(failure.tried)}`;
        }),
      ];
    },
  });
};

/**
 * The readable lines of a state, below its marker.
 */
const stateLines = (state: State) => {
  const fields = Array.getSomes([
    fieldLine(state.branch, (branch) => {
      return `- Branch: \`${oneLine(branch)}\``;
    }),
    fieldLine(state.pullRequest, (pullRequest) => {
      return `- Pull request: #${pullRequest}`;
    }),
    fieldLine(state.lastStep, (lastStep) => {
      return `- Last step: ${oneLine(lastStep)}`;
    }),
    fieldLine(state.nextStep, (nextStep) => {
      return `- Next step: ${oneLine(nextStep)}`;
    }),
    fieldLine(state.brief, (brief) => {
      return `- Brief: ${String.replaceAll(readable(brief), '\n', '\n  ')}`;
    }),
  ]);

  const parked = state.parked === true ? ' Parked for the owner.' : '';

  return [`State of the task, written by run \`${oneLine(state.updatedBy)}\` at ${DateTime.formatIso(state.updatedAt)}.${parked}`, '', ...fields, ...failureLines(state.failures)];
};

/**
 * The state comment of an issue: the marker line and the same state as a readable list.
 */
export const stateBody = Effect.fn('stateBody')(function* (state: State) {
  const json = yield* encodeState(state);

  return Array.join([markerLine(STATE_MARKER, json), ...stateLines(state)], '\n');
});

/**
 * The state a comment holds, none where the comment is no state comment: the marker is not on its first line or does
 * not decode.
 */
export const stateOf = (body: string) => {
  return Option.flatMap(markerJson(STATE_MARKER, body), decodeState);
};
