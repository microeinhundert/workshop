import { Array, Option, Predicate, Record, Struct } from 'effect';

import type { PlayedClip, PlayedCommandEntry, PlayedEntry, PlayedLane, PlayedScore } from '#tests/helpers/player/played-documents.ts';
import { entriesOf, type Head, namedBy, namedHeads, sentTo } from '#tests/helpers/player/played-entries.ts';

/**
 * A group and how many heads it is played with.
 */
type Group = Omit<Head, 'index'>;

/**
 * The heads of a group that an entry sends to its stored position. It picks by `Every` and `Offset` (`position-picks`).
 */
const sentHeads = (entry: PlayedEntry, count: number) => {
  const { Every = 1, Offset = 0 } = entry.Selection ?? {};

  return Option.match(namedHeads(entry).index, {
    onNone: () => {
      return Array.filter(Array.range(0, count - 1), (index) => {
        return index >= Offset && (index - Offset) % Every === 0;
      });
    },
    onSome: Array.of,
  });
};

/**
 * The place a stored position sends a head to, as an entry for this head alone.
 */
const headWrittenOut = (score: PlayedScore, position: string, head: Head): PlayedCommandEntry => {
  return {
    Group: {
      Group: head.group,
    },
    Index: {
      Index: head.index,
    },
    Parameters: Record.map(sentTo(score, position, head), ({ base }) => {
      return {
        Values: [Option.getOrThrow(base)],
      };
    }),
  };
};

/**
 * An entry in the values it stands for. One that sends its whole group to a stored position becomes the entries
 * of that, and one that picks some becomes an entry for each, with the pan and tilt of that head alone.
 */
const entryWrittenOut = (score: PlayedScore, entry: PlayedEntry, group: Group): readonly PlayedCommandEntry[] => {
  if (!Predicate.hasProperty(entry, 'Position')) {
    return [entry];
  }

  if (Predicate.isUndefined(entry.Index) && Predicate.isUndefined(entry.Selection)) {
    return Array.filter(namedBy(score.Positions, entry.Position).Entries, (stored) => {
      return namedHeads(stored).group === group.group;
    });
  }

  return Array.map(sentHeads(entry, group.count), (index) => {
    return headWrittenOut(score, entry.Position, {
      ...group,
      index,
    });
  });
};

/**
 * A Clip with the entries of its own for one group alone, in the values they stand for.
 * It has none where its Look leaves the group free, which no Lane of a file could say.
 */
const clipWrittenOut = (score: PlayedScore, clip: PlayedClip, group: Group): PlayedClip => {
  const ofGroup = Array.filter(entriesOf(score, clip), (entry) => {
    return namedHeads(entry).group === group.group;
  });

  const { FadeInBeats, FadeOutBeats, LengthBeats, StartBeat } = clip;

  return {
    Entries: Array.flatMap(ofGroup, (entry) => {
      return entryWrittenOut(score, entry, group);
    }),
    FadeInBeats,
    FadeOutBeats,
    LengthBeats,
    StartBeat,
    ...Struct.pick(clip, ['FadeRampBeats', 'OffsetBeats', 'Reaction']),
  };
};

/**
 * A Score that names no stored position and no Look: each Lane is one Lane for
 * each group, at the same place in the order, whose Clips have the values.
 */
export const writtenOut = (score: PlayedScore, groups: readonly Group[]): PlayedScore => {
  const lanes = Array.flatMap(score.Lanes, ({ Clips }): readonly PlayedLane[] => {
    return Array.map(groups, (group) => {
      return {
        Clips: Array.map(Clips, (clip) => {
          return clipWrittenOut(score, clip, group);
        }),
      };
    });
  });

  return {
    ...score,
    Lanes: lanes,
    Looks: [],
    Positions: [],
  };
};
