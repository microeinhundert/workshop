import { Array, Cause, Effect, ErrorReporter, Function, Option, Struct } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import type { StudioLinks } from '#src/app/views/studio-links.ts';
import { type GenerationStatusSchema, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import { withSiteLinks } from '#src/features/results/model/result-card-link.ts';
import type { ResultCardFacts, ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * A generation a result card shows: its address, its status and, once it failed, why.
 */
export interface CardSubject extends GenerationRef {
  readonly error?: Option.Option<string>;
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * What an operation answered together with the facts the Studio read of the finished generations it answered.
 */
interface FactedValue<Value> {
  readonly facts: readonly ResultCardFacts[];
  readonly value: Value;
}

/**
 * An operation's view together with the card that shows its generations in the chat.
 */
export interface ResultCardedView<View> {
  readonly card: typeof ResultCardSchema.Type;
  readonly view: View;
}

/**
 * The absolute URLs of a finished generation: the download of its original and its result page, on the viewer's
 * origin; none while it is not finished.
 */
const linksOf = (subject: CardSubject, links: StudioLinks) => {
  if (!isGenerationReady(subject.status)) {
    return {};
  }

  return {
    detailsUrl: links.result(subject),
    downloadUrl: links.download(subject),
  };
};

/**
 * The reason a subject failed, when it stored one.
 */
const failureOf = (subject: CardSubject) => {
  return Option.fromUndefinedOr(subject.error).pipe(
    Option.flatten,
    Option.match({
      onNone: Function.constant({}),
      onSome: (error) => {
        return {
          error,
        };
      },
    }),
  );
};

/**
 * The image of a subject: its status and the links that are https URLs on the viewer's origin, and the facts read of it
 * when it is finished.
 */
const imageOf = (subject: CardSubject, facts: readonly ResultCardFacts[], links: StudioLinks) => {
  const found = Array.findFirst(facts, ({ requestId }) => {
    return requestId === subject.requestId;
  });

  return withSiteLinks(links.origin, {
    ...Option.getOrElse(found, Function.constant({})),
    ...linksOf(subject, links),
    ...Struct.pick(subject, GENERATION_REF_KEYS),
    ...failureOf(subject),
    status: subject.status,
  });
};

/**
 * Reads the facts and size-capped previews of the finished generations among the subjects; a defect while reading them
 * is reported and leaves the card without facts.
 */
const readFacts = (studio: Studio, subjects: readonly CardSubject[]) => {
  const finished = Array.filter(subjects, ({ status }) => {
    return isGenerationReady(status);
  });

  return studio
    .resultCardFacts(
      Array.map(finished, (subject) => {
        return Struct.pick(subject, GENERATION_REF_KEYS);
      }),
    )
    .pipe(
      Effect.catchDefect((defect) => {
        return Effect.as(ErrorReporter.report(Cause.die(defect)), []);
      }),
    );
};

/**
 * The view of an operation extended with the card of the generations it answered: after the operation ran, the facts
 * and size-capped previews of its finished generations are read, and its presentation answers the card, with the links
 * of the viewer's origin, beside the view it presented before.
 */
export const withResultCard = <Input, Value, View>(linked: LinkedView<Input, Value, View>, subjectsOf: (value: Value) => readonly CardSubject[]): LinkedView<Input, FactedValue<Value>, ResultCardedView<View>> => {
  return {
    input: linked.input,
    present: ({ facts, value }, links) => {
      return Effect.map(linked.present(value, links), (view) => {
        return {
          card: {
            images: Array.map(subjectsOf(value), (subject) => {
              return imageOf(subject, facts, links);
            }),
          },
          view,
        };
      });
    },
    run: Effect.fnUntraced(function* (studio: Studio, input: Input) {
      const value = yield* linked.run(studio, input);

      const facts = yield* readFacts(studio, subjectsOf(value));

      return {
        facts,
        value,
      };
    }),
  };
};
