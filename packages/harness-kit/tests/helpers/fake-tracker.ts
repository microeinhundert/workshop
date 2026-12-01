import { Array, Effect, Function, Option, Ref } from 'effect';

import type { TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { callFailureFields, type ExternalFailure, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

/**
 * The name of the executable a fake tracker's failures name.
 */
export const FAKE_TRACKER = 'fake-tracker';

/**
 * A call a fake tracker received: the method of the port and its input.
 */
export interface TrackerCallRecord {
  readonly input: unknown;
  readonly method: keyof TrackerPort;
}

/**
 * The answers of a fake tracker, by the methods of the port the test gives; every other method fails as unsupported.
 */
export type TrackerAnswers = Partial<TrackerPort>;

/**
 * A method no test gave an answer for: it fails as unsupported, as an adapter without the operation does.
 */
const unsupported = (method: keyof TrackerPort) => {
  return () => {
    return Effect.fail(ExternalUnsupported.make(callFailureFields(FAKE_TRACKER, method, 'unsupported')));
  };
};

/**
 * A method of a fake tracker that records each call in the given list before it answers with the given answer, or as
 * unsupported when the test gave none.
 */
const recordingInto = (calls: Ref.Ref<readonly TrackerCallRecord[]>) => {
  return <Input, Output>(method: keyof TrackerPort, answer: ((input: Input) => Effect.Effect<Output, ExternalFailure>) | undefined) => {
    const call = Option.getOrElse(Option.fromUndefinedOr(answer), () => {
      return unsupported(method);
    });

    return (input: Input) => {
      return Effect.andThen(
        Ref.update(calls, (received) => {
          return Array.append(received, {
            input,
            method,
          });
        }),
        call(input),
      );
    };
  };
};

/**
 * A fake tracker with the given answers, and the calls it has received so far, in their order.
 */
export const recordingTracker = Effect.fn('recordingTracker')(function* (answers: TrackerAnswers) {
  const calls = yield* Ref.make<readonly TrackerCallRecord[]>([]);

  const record = recordingInto(calls);

  const tracker: TrackerPort = {
    activeSprint: record('activeSprint', answers.activeSprint),
    capabilities: record('capabilities', answers.capabilities),
    children: record('children', answers.children),
    count: record('count', answers.count),
    createIssue: record('createIssue', answers.createIssue),
    fields: record('fields', answers.fields),
    findRecent: record('findRecent', answers.findRecent),
    getComments: record('getComments', answers.getComments),
    getIssue: record('getIssue', answers.getIssue),
    link: record('link', answers.link),
    rank: record('rank', answers.rank),
    search: record('search', answers.search),
    transition: record('transition', answers.transition),
    update: record('update', answers.update),
    whoami: record('whoami', answers.whoami),
  };

  return {
    calls: Ref.get(calls),
    tracker,
  };
});

/**
 * The answers of a tracker whose project holds no issue with the title, and that creates `T-8`.
 */
export const EMPTY_PROJECT = {
  createIssue: Function.constant(
    Effect.succeed({
      key: 'T-8',
      url: 'https://tracker.example/browse/T-8',
    }),
  ),
  findRecent: Function.constant(
    Effect.succeed({
      issues: [],
    }),
  ),
};
