import { Array, Effect, Option } from 'effect';

import { lookUpContext } from '#src/features/command/api/context-lookup.ts';
import type { CommandCall } from '#src/features/command/model/command-call.ts';
import { ContextSource, contextSource } from '#src/features/command/model/command-context.ts';
import { screenAfterContext, screenBeforeContext, type ScreeningTable, watchesContext } from '#src/features/command/model/command-judgement.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';

/**
 * A command of the table with what decides it before its context is known (none when the context and the rest of the
 * lists decide), and where its context comes from (none: nothing tells it).
 */
interface EarlyScreening {
  readonly call: CommandCall;
  readonly decided: Option.Option<Decision>;
  readonly source: Option.Option<ContextSource>;
}

/**
 * What a context command printed, under the key of its words.
 */
interface ContextAnswer {
  readonly answer: Option.Option<string>;
  readonly key: string;
}

/**
 * A command of the table with its Decision.
 */
export interface ScreenedCall {
  readonly call: CommandCall;
  readonly decision: Decision;
}

/**
 * The text a context lookup is kept under: its command's words.
 */
const lookupKey = (argv: readonly string[]) => {
  return Array.join(argv, '\u0000');
};

/**
 * Whether two context commands are the same command.
 */
const sameLookup = (first: readonly string[], second: readonly string[]) => {
  return lookupKey(first) === lookupKey(second);
};

/**
 * The context commands a line needs run, each once: those of the commands the table did not decide before their
 * context, when it watches the context.
 */
const neededLookups = (screening: ScreeningTable, early: readonly EarlyScreening[]) => {
  const lookups = Array.flatMap(early, ({ decided, source }): readonly (readonly [string, ...string[]])[] => {
    if (Option.isSome(decided) || !watchesContext(screening)) {
      return [];
    }

    return Option.match(Option.filter(source, ContextSource.$is('Lookup')), {
      onNone: Array.empty,
      onSome: ({ argv }) => {
        return [argv];
      },
    });
  });

  return Array.dedupeWith(lookups, sameLookup);
};

/**
 * What each context command the line needs prints, run in the session's folder, all at once.
 */
const contextAnswers = (lookups: readonly (readonly [string, ...string[]])[], cwd: string) => {
  return Effect.forEach(
    lookups,
    (argv) => {
      return Effect.map(lookUpContext(argv, cwd), (answer): ContextAnswer => {
        return {
          answer,
          key: lookupKey(argv),
        };
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
};

/**
 * The context a source gives, from the answers of the line's context commands; none when it is unknown.
 */
const contextFrom = (answers: readonly ContextAnswer[]) => {
  return ContextSource.$match({
    Lookup: ({ argv }) => {
      return Option.flatMap(
        Array.findFirst(answers, ({ key }) => {
          return key === lookupKey(argv);
        }),
        ({ answer }) => {
          return answer;
        },
      );
    },
    Named: ({ name }) => {
      return Option.some(name);
    },
  });
};

/**
 * The Decision of a command once the line's contexts are known: what decided it early, else the rest of the lists in
 * its context (only when the table watches the context).
 */
const decided = (screening: ScreeningTable, answers: readonly ContextAnswer[]) => {
  return ({ call, decided: early, source }: EarlyScreening): ScreenedCall => {
    const decision = Option.getOrElse(early, () => {
      const context = Option.as(Option.liftPredicate(screening, watchesContext), Option.flatMap(source, contextFrom(answers)));

      return screenAfterContext(screening, call, context);
    });

    return {
      call,
      decision,
    };
  };
};

/**
 * Each command with its Decision, in their order: what decides it before its context; then, for a table that watches
 * the context, its context, each context command run once for the line; then the rest of the lists.
 */
export const screenCalls = Effect.fnUntraced(function* (screening: ScreeningTable, calls: readonly CommandCall[], cwd: string) {
  const early = Array.map(calls, (call): EarlyScreening => {
    return {
      call,
      decided: screenBeforeContext(screening, call),
      source: contextSource(screening.table, call),
    };
  });

  const answers = yield* contextAnswers(neededLookups(screening, early), cwd);

  return Array.map(early, decided(screening, answers));
});
