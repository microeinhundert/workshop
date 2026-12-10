import { Array, Effect, MutableRef, Option } from 'effect';

/**
 * A test double of one port operation: it records the arguments of every call and answers each call from its script,
 * the next one-off answer if one is queued and its usual answer otherwise.
 */
export interface ScriptedOperation<Arguments extends readonly unknown[], Answer> {
  readonly calls: MutableRef.MutableRef<readonly Arguments[]>;
  readonly nextAnswers: MutableRef.MutableRef<readonly ((...parameters: Arguments) => Answer)[]>;
  readonly run: (...parameters: Arguments) => Answer;
  readonly usualAnswer: MutableRef.MutableRef<(...parameters: Arguments) => Answer>;
}

/**
 * A scripted operation whose calls are recorded and answered when `start` runs the step that does both, which is the
 * call itself for a plain operation and the running of its effect for an effectful one.
 */
const scripted = <Arguments extends readonly unknown[], Answer>(answer: (...parameters: Arguments) => Answer, start: (step: () => Answer) => Answer): ScriptedOperation<Arguments, Answer> => {
  const calls = MutableRef.make<readonly Arguments[]>([]);
  const nextAnswers = MutableRef.make<readonly ((...parameters: Arguments) => Answer)[]>([]);
  const usualAnswer = MutableRef.make(answer);

  return {
    calls,
    nextAnswers,
    run: (...parameters) => {
      return start(() => {
        const scriptedAnswer = nextAnswers.pipe(MutableRef.get, Array.head);
        MutableRef.update(calls, Array.append(parameters));
        MutableRef.update(nextAnswers, Array.drop(1));

        const next = Option.getOrElse(scriptedAnswer, () => {
          return MutableRef.get(usualAnswer);
        });

        return next(...parameters);
      });
    },
    usualAnswer,
  };
};

/**
 * A scripted port operation that answers every call the given way until a test scripts it otherwise; it records a call
 * when it is made.
 */
export const scriptedOperation = <Arguments extends readonly unknown[], Answer>(answer: (...parameters: Arguments) => Answer): ScriptedOperation<Arguments, Answer> => {
  return scripted(answer, (step) => {
    return step();
  });
};

/**
 * A scripted port operation that answers with an effect, until a test scripts it otherwise; it records a call, and
 * takes the scripted answer for it, when the returned effect runs, so an effect that is dropped or interrupted before
 * it started leaves no call behind.
 */
export const scriptedEffect = <Arguments extends readonly unknown[], Success, Failure, Requirements>(
  answer: (...parameters: Arguments) => Effect.Effect<Success, Failure, Requirements>,
): ScriptedOperation<Arguments, Effect.Effect<Success, Failure, Requirements>> => {
  return scripted(answer, Effect.suspend);
};

/**
 * Scripts the answer to the next call that has no scripted answer yet; later calls get the usual answer again.
 */
export const answerNext = <Arguments extends readonly unknown[], Answer>(operation: ScriptedOperation<Arguments, Answer>, answer: NoInfer<(...parameters: Arguments) => Answer>) => {
  MutableRef.update(operation.nextAnswers, Array.append(answer));
};

/**
 * Replaces the usual answer of an operation, which every call without a scripted one-off answer gets.
 */
export const answerAlways = <Arguments extends readonly unknown[], Answer>(operation: ScriptedOperation<Arguments, Answer>, answer: NoInfer<(...parameters: Arguments) => Answer>) => {
  MutableRef.set(operation.usualAnswer, answer);
};

/**
 * The arguments of every call an operation received, in call order.
 */
export const recordedCalls = <Arguments extends readonly unknown[], Answer>(operation: ScriptedOperation<Arguments, Answer>) => {
  return MutableRef.get(operation.calls);
};

/**
 * Forgets the calls an operation received so far, so a test reads back only the calls of its act phase.
 */
export const forgetCalls = <Arguments extends readonly unknown[], Answer>(operation: ScriptedOperation<Arguments, Answer>) => {
  MutableRef.set(operation.calls, []);
};
