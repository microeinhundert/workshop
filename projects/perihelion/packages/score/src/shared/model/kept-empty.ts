import { between } from '@microeinhundert/perihelion-remote-control';
import { Array, Function, Option, Order, Schema } from 'effect';

import { endOf, type Span } from '#src/shared/model/clip-order.ts';
import { type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { BEAT_TOLERANCE, MOST_BEATS, ShowBeat } from '#src/shared/model/show-time.ts';

/**
 * The most spans of a Lane.
 */
const MOST_SPANS = 1024;

/**
 * How long a span is, beats. It may be shorter than any Clip, since a person may trim one by less.
 */
const SpanBeats = Schema.Finite.check(between(BEAT_TOLERANCE, MOST_BEATS));

/**
 * Beats of a Lane that a person took a Clip from.
 */
const KeptSpan = Schema.Struct({
  lengthBeats: SpanBeats.annotate({
    description: 'How long the span is, beats.',
  }),
  startBeat: ShowBeat.annotate({
    description: 'The beat it starts on, counted from the Show’s start.',
  }),
}).pipe(
  Schema.encodeKeys({
    lengthBeats: 'LengthBeats',
    startBeat: 'StartBeat',
  }),
);

/**
 * The spans of a Lane that a program leaves empty.
 */
export const KeptEmpty = Schema.Array(KeptSpan).check(Schema.isMaxLength(MOST_SPANS));

/**
 * A Lane, as far as its Clips and its spans go.
 */
interface Keeping {
  readonly clips: readonly Span[];
  readonly keptEmpty?: readonly Span[];
}

/**
 * The spans that touch the one before them, or start before it ends.
 */
const joinedRefusals = (spans: readonly Span[]) => {
  return refusalsOf(spans, ({ startBeat }, index) => {
    return Option.flatMap(Array.get(spans, index - 1), (before) => {
      const end = endOf(before);

      return refusedUnless(
        startBeat > end + BEAT_TOLERANCE,
        refusedBy('kept-empty-in-order', {
          issue: `the span starts at beat ${startBeat}, and the one before it ends at beat ${end}: spans that touch are one`,
          path: ['keptEmpty', index, 'startBeat'],
        }),
      );
    });
  });
};

/**
 * Something on a Lane, with its place among the spans if it is one of them.
 */
interface Laid extends Span {
  readonly span: Option.Option<number>;
}

/**
 * All that is on a Lane, by the beat it starts on.
 */
const laidOut = (clips: readonly Span[], spans: readonly Span[]): readonly Laid[] => {
  const played = Array.map(clips, ({ lengthBeats, startBeat }): Laid => {
    return {
      lengthBeats,
      span: Option.none(),
      startBeat,
    };
  });

  const kept = Array.map(spans, ({ lengthBeats, startBeat }, index): Laid => {
    return {
      lengthBeats,
      span: Option.some(index),
      startBeat,
    };
  });

  return Array.sortWith(
    [...played, ...kept],
    ({ startBeat }) => {
      return startBeat;
    },
    Order.Number,
  );
};

/**
 * The spans that a Clip lies in. Only neighbours are compared, since a file may have thousands of Clips and
 * spans: where neither the Clips nor the spans overlap among themselves, one in the other is beside it.
 */
const coveredRefusals = (clips: readonly Span[], spans: readonly Span[]) => {
  return refusalsOf(Array.window(laidOut(clips, spans), 2), ([before, after]) => {
    const isOneKind = Option.isSome(before.span) === Option.isSome(after.span);

    if (isOneKind || after.startBeat >= endOf(before) - BEAT_TOLERANCE) {
      return Option.none();
    }

    return Option.map(Option.orElse(before.span, Function.constant(after.span)), (index) => {
      return refusedBy('kept-empty-in-order', {
        issue: 'a Clip lies in the span: the beats that a Clip plays leave the span',
        path: ['keptEmpty', index],
      });
    });
  });
};

/**
 * The spans of a Lane that are not in order, or that a Clip lies in.
 */
export const keptRefusals = ({ clips, keptEmpty = [] }: Keeping): readonly Refusal[] => {
  if (Array.isReadonlyArrayEmpty(keptEmpty)) {
    return [];
  }

  return [...joinedRefusals(keptEmpty), ...coveredRefusals(clips, keptEmpty)];
};
