import { MOST_BEATS } from '@microeinhundert/perihelion-remote-control';
import { Array, HashSet, Number, Tuple } from 'effect';

import { type ActId, type Lasting, showBeats } from '#src/shared/model/act.ts';
import { endOf, type Span } from '#src/shared/model/clip-order.ts';
import type { ClipId, Placed } from '#src/shared/model/clip.ts';
import type { LaneId } from '#src/shared/model/lane.ts';
import { type DocumentPath, type Refusal, refusalsOf, refusedBy, refusedUnless, type Rule } from '#src/shared/model/refusal.ts';
import { BEAT_TOLERANCE } from '#src/shared/model/show-time.ts';

/**
 * The most Clips of a Score.
 */
const MOST_CLIPS = 4096;

/**
 * The effects, whose devices run for one Clip at a time.
 */
const EFFECT_KINDS = ['confetti', 'flames', 'jets', 'smoke-bed', 'smoke-columns', 'sparks'];

/**
 * A Lane, as far as the place of its Clips goes.
 */
interface Laid {
  readonly clips: readonly Placed[];
  readonly id: LaneId;
  readonly keptEmpty?: readonly Span[];
  readonly kind: string;
}

/**
 * A Clip and where it stands in its Score.
 */
interface Standing {
  readonly clip: Placed;
  readonly path: DocumentPath;
}

/**
 * Every Clip of some Lanes, Lane by Lane.
 */
const standingClips = (lanes: readonly Laid[]): readonly Standing[] => {
  return Array.flatMap(lanes, ({ clips }, lane) => {
    return Array.map(clips, (clip, index) => {
      return {
        clip,
        path: ['lanes', lane, 'clips', index],
      };
    });
  });
};

/**
 * An Act, a Lane or a Clip, by its ID, and where it stands.
 */
interface Known {
  readonly id: ActId | ClipId | LaneId;
  readonly path: DocumentPath;
}

/**
 * Those that have the ID of one before them.
 */
const repeatedIdRefusals = (parts: readonly Known[], rule: Rule): readonly Refusal[] => {
  const [, refusals] = Array.mapAccum(parts, HashSet.empty<string>(), (ids, { id, path }) => {
    const refused = HashSet.has(ids, id)
      ? [
          refusedBy(rule, {
            issue: `the ID ${id} is given twice: each of a Score has one of its own`,
            path: [...path, 'id'],
          }),
        ]
      : [];

    return Tuple.make(HashSet.add(ids, id), refused);
  });

  return Array.flatten(refusals);
};

/**
 * An Act, as far as its ID and its length go.
 */
interface NamedAct extends Lasting {
  readonly id: ActId;
}

/**
 * The Clips of a Score that end after its Acts.
 */
const lateRefusals = (clips: readonly Standing[], acts: readonly Lasting[]) => {
  const showEnd = showBeats(acts);

  return refusalsOf(clips, ({ clip, path }) => {
    return refusedUnless(
      endOf(clip) <= showEnd + BEAT_TOLERANCE,
      refusedBy('clip-in-show', {
        issue: `the Clip ends at beat ${endOf(clip)}, after the Show, which its Acts end at beat ${showEnd}`,
        path: [...path, 'lengthBeats'],
      }),
    );
  });
};

/**
 * Whether a Score has no more Clips than it may, or that it has.
 */
export const clipCountRefusal = (lanes: readonly Laid[]) => {
  const count = Number.sumAll(
    Array.map(lanes, ({ clips }) => {
      return clips.length;
    }),
  );

  return (
    count <= MOST_CLIPS ||
    refusedBy('clip-count', {
      issue: `a Score has ${MOST_CLIPS} Clips at most, and this one ${count}`,
      path: ['lanes'],
    })
  );
};

/**
 * The Clips of a Score that share an ID or end after the Show.
 */
export const clipRefusals = (lanes: readonly Laid[], acts: readonly Lasting[]): readonly Refusal[] => {
  const clips = standingClips(lanes);

  const known = Array.map(clips, ({ clip, path }) => {
    return {
      id: clip.id,
      path,
    };
  });

  return [...repeatedIdRefusals(known, 'one-clip-id'), ...lateRefusals(clips, acts)];
};

/**
 * The Lanes of a Score that share an ID, and the beats they keep empty after the Show.
 */
export const laneRefusals = (lanes: readonly Laid[], acts: readonly Lasting[]): readonly Refusal[] => {
  const showEnd = showBeats(acts);

  const known = Array.map(lanes, ({ id }, index) => {
    return {
      id,
      path: ['lanes', index],
    };
  });

  const late = Array.flatMap(lanes, ({ keptEmpty = [] }, lane) => {
    return refusalsOf(keptEmpty, (span, index) => {
      return refusedUnless(
        endOf(span) <= showEnd + BEAT_TOLERANCE,
        refusedBy('kept-empty-in-order', {
          issue: `the span ends at beat ${endOf(span)}, after the Show, which its Acts end at beat ${showEnd}`,
          path: ['lanes', lane, 'keptEmpty', index, 'lengthBeats'],
        }),
      );
    });
  });

  return [...repeatedIdRefusals(known, 'one-lane-id'), ...late];
};

/**
 * The Lanes of an effect that another one before them plays too: its devices could not follow both.
 */
export const effectLaneRefusals = (lanes: readonly Laid[]): readonly Refusal[] => {
  return refusalsOf(lanes, ({ kind }, index) => {
    const isPlayed = Array.some(Array.take(lanes, index), (before) => {
      return before.kind === kind;
    });

    return refusedUnless(
      !isPlayed || !Array.contains(EFFECT_KINDS, kind),
      refusedBy('one-lane-per-effect', {
        issue: `an effect has one Lane, and ${kind} has one already`,
        path: ['lanes', index, 'kind'],
      }),
    );
  });
};

/**
 * The shots of confetti after the first: the pieces of one take a minute and more to come down.
 */
export const confettiRefusals = (lanes: readonly Laid[]): readonly Refusal[] => {
  const shots = Array.flatMap(lanes, ({ clips, kind }, lane) => {
    if (kind !== 'confetti') {
      return [];
    }

    return Array.map(clips, (_, index) => {
      return ['lanes', lane, 'clips', index];
    });
  });

  return Array.map(Array.drop(shots, 1), (path) => {
    return refusedBy('one-confetti-shot', {
      issue: 'a Show has one shot of confetti at most',
      path,
    });
  });
};

/**
 * The Acts of a Score that share an ID, and that they are longer together than a Show may be.
 */
export const actRefusals = (acts: readonly NamedAct[]): readonly Refusal[] => {
  const beats = showBeats(acts);

  const known = Array.map(acts, ({ id }, index) => {
    return {
      id,
      path: ['acts', index],
    };
  });

  if (beats <= MOST_BEATS) {
    return repeatedIdRefusals(known, 'one-act-id');
  }

  return [
    ...repeatedIdRefusals(known, 'one-act-id'),
    refusedBy('acts-length', {
      issue: `the Acts are ${beats} beats long together, and a Show has ${MOST_BEATS} at most`,
      path: ['acts'],
    }),
  ];
};
