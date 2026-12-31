import { repeatedNameRefusal } from '@microeinhundert/perihelion-remote-control';
import { Array, HashSet, Option, Predicate, Struct } from 'effect';

import { changeableIn, kindRefusal } from '#src/shared/model/clip-checks.ts';
import { foundByName } from '#src/shared/model/found-by-name.ts';
import { type HeadEntry, isPositionEntry, type PositionEntry } from '#src/shared/model/head-entry.ts';
import type { Lane } from '#src/shared/model/lane.ts';
import { answeringEntries, type Look } from '#src/shared/model/look.ts';
import type { Reaction } from '#src/shared/model/reaction.ts';
import { type DocumentPath, heldBy, type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { saidRefusals } from '#src/shared/model/said-values.ts';
import { unknownRefusals } from '#src/shared/model/score-references.ts';
import type { StoredPosition } from '#src/shared/model/stored-position.ts';

/**
 * A Score, as far as its stored positions and its Looks go.
 */
interface Storing {
  readonly lanes: readonly Lane[];
  readonly looks: readonly Look[];
  readonly positions: readonly StoredPosition[];
}

/**
 * An entry that sends heads to a stored position, and where it stands.
 */
interface StandingEntry {
  readonly entry: PositionEntry;
  readonly path: DocumentPath;
}

/**
 * The entries of a list that send heads to a stored position, by where the list stands.
 */
const positionEntriesIn = (entries: readonly HeadEntry[], list: DocumentPath): readonly StandingEntry[] => {
  return Array.flatMap(entries, (entry, index) => {
    if (!isPositionEntry(entry)) {
      return [];
    }

    return [
      {
        entry,
        path: [...list, index],
      },
    ];
  });
};

/**
 * Every entry of a Score that sends heads to a stored position.
 */
const positionEntries = ({ lanes, looks }: Storing): readonly StandingEntry[] => {
  const inLanes = Array.flatMap(lanes, (lane, laneIndex) => {
    if (lane.kind !== 'fixtures') {
      return [];
    }

    return Array.flatMap(lane.clips, ({ entries }, clipIndex) => {
      return positionEntriesIn(entries, ['lanes', laneIndex, 'clips', clipIndex, 'entries']);
    });
  });

  const inLooks = Array.flatMap(looks, ({ fixtures = [] }, index) => {
    return positionEntriesIn(fixtures, ['looks', index, 'fixtures']);
  });

  return [...inLanes, ...inLooks];
};

/**
 * The entries that send heads to a stored position that the Score does not bring, or that has nothing for their group.
 */
export const positionRefusals = (score: Storing): readonly Refusal[] => {
  const standing = positionEntries(score);

  const names = Array.map(standing, ({ entry, path }) => {
    return {
      name: entry.position,
      path: [...path, 'position'],
    };
  });

  const groupsOf = foundByName(score.positions, ({ entries, name }) => {
    return {
      groups: HashSet.fromIterable(Array.map(entries, Struct.get('group'))),
      name,
    };
  });

  const groupless = refusalsOf(standing, ({ entry, path }) => {
    return Option.flatMap(groupsOf(entry.position), ({ groups, name }) => {
      return refusedUnless(
        HashSet.has(groups, entry.group),
        refusedBy('position-has-group', {
          issue: `the stored position ${name} has no entry for ${entry.group}`,
          path: [...path, 'position'],
        }),
      );
    });
  });

  return [...unknownRefusals(names, score.positions, 'stored position'), ...groupless];
};

/**
 * A Clip that plays a Look, and where it stands.
 */
interface StandingLook {
  readonly clip: LookClip;
  readonly path: DocumentPath;
}

/**
 * A Clip that plays a Look, as far as the Look and its reaction go.
 */
interface LookClip {
  readonly look: string;
  readonly reaction?: Reaction;
}

/**
 * Every Clip of some Lanes that plays a Look.
 */
const lookClips = (lanes: readonly Lane[]): readonly StandingLook[] => {
  return Array.flatMap(lanes, (lane, laneIndex) => {
    if (lane.kind !== 'looks') {
      return [];
    }

    return Array.map(lane.clips, (clip, index) => {
      return {
        clip,
        path: ['lanes', laneIndex, 'clips', index],
      };
    });
  });
};

/**
 * The Clips that play a Look the Score does not bring, or answer the music with one that has nothing to change.
 */
export const lookRefusals = ({ lanes, looks }: Storing): readonly Refusal[] => {
  const standing = lookClips(lanes);

  const names = Array.map(standing, ({ clip, path }) => {
    return {
      name: clip.look,
      path: [...path, 'look'],
    };
  });

  const changeableOf = foundByName(looks, (look) => {
    return changeableIn(answeringEntries(look));
  });

  const unanswered = refusalsOf(standing, ({ clip: { look, reaction }, path }) => {
    return Option.flatMap(Option.all([Option.fromUndefinedOr(reaction), changeableOf(look)]), ([{ kind }, changeable]) => {
      const found = kindRefusal(kind, changeable);

      if (Predicate.isBoolean(found)) {
        return Option.none();
      }

      return Option.some({
        issue: found.issue,
        path: [...path, ...found.path],
      });
    });
  });

  return [...unknownRefusals(names, looks, 'Look'), ...unanswered];
};

/**
 * The stored positions and the Looks that have the name of one before them,
 * the first of each list, and what they say in vain.
 */
export const storedRefusals = ({ looks, positions }: Storing): readonly Refusal[] => {
  const repeated = Array.getSomes([heldBy('one-name-once', repeatedNameRefusal('looks', looks)), heldBy('one-name-once', repeatedNameRefusal('positions', positions))]);

  return [...repeated, ...saidRefusals(looks, ['looks']), ...saidRefusals(positions, ['positions'])];
};
