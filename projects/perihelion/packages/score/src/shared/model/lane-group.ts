import { type FixtureEntry, type FixtureGroup, type GapColumn, LASER_COUNT, type LaserBank, type LaserEntry, type LaserIndex, type ScreenSurfaces, type ScreenUse } from '@microeinhundert/perihelion-remote-control';
import { Array, Function, Match, Option, Predicate } from 'effect';

import { type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';

/**
 * A Clip, as far as what it plays goes.
 */
interface Playing<Entry> {
  readonly entries: readonly Entry[];
}

/**
 * The entries of a Lane's Clips that reach out of the group the Lane plays, each by what `refusalOf` finds in it.
 */
const entryRefusals = <Entry>(clips: readonly Playing<Entry>[], refusalOf: (entry: Entry) => Option.Option<Refusal>): readonly Refusal[] => {
  return Array.flatMap(clips, ({ entries }, clip) => {
    return refusalsOf(entries, (entry, index) => {
      return Option.map(refusalOf(entry), ({ issue, path }) => {
        return refusedBy('lane-group', {
          issue,
          path: ['clips', clip, 'entries', index, ...path],
        });
      });
    });
  });
};

/**
 * The entries of a Lane of heads that name others than its group's. An id counts through the
 * whole Rig and wins over the group, so an exception names its head by its index in the group.
 */
export const fixtureRefusals = (group: FixtureGroup, clips: readonly Playing<FixtureEntry>[]) => {
  return entryRefusals(clips, (entry) => {
    if (Predicate.isNotUndefined(entry.id)) {
      return Option.some({
        issue: `the Lane plays ${group}, so a single head is named by its index in that group, not by an id`,
        path: ['id'],
      });
    }

    return refusedUnless(entry.group === group, {
      issue: `the Lane plays ${group}, and so do the entries of its Clips`,
      path: ['group'],
    });
  });
};

/**
 * How a Lane or an entry names laser projectors.
 */
interface LaserNaming {
  readonly bank?: LaserBank;
  readonly gap?: GapColumn;
  readonly index?: LaserIndex;
}

/**
 * The first projector of the gap columns, which stand after the three pairs.
 */
const FIRST_GAP_PROJECTOR = 6;

/**
 * The projectors of a bank, in the order of the client's `LaserIndex`.
 */
const projectorsOfBank = Match.type<LaserBank>().pipe(
  Match.when('low', Function.constant(Array.range(0, 1))),
  Match.when('wing', Function.constant(Array.range(2, 3))),
  Match.when('upper', Function.constant(Array.range(4, 5))),
  Match.when('gaps', Function.constant(Array.range(FIRST_GAP_PROJECTOR, LASER_COUNT - 1))),
  Match.exhaustive,
);

/**
 * The projectors a Lane or an entry names, and the field that names them.
 * A gap column is narrower than the bank it may be named with.
 */
const namedProjectors = ({ bank, gap, index }: LaserNaming) => {
  if (Predicate.isNotUndefined(index)) {
    return {
      field: 'index',
      projectors: [index],
    };
  }

  if (Predicate.isNotUndefined(gap)) {
    const lower = FIRST_GAP_PROJECTOR + gap * 2;

    return {
      field: 'gap',
      projectors: [lower, lower + 1],
    };
  }

  return {
    field: 'bank',
    projectors: Option.match(Option.fromUndefinedOr(bank), {
      onNone: Function.constant<readonly number[]>([]),
      onSome: projectorsOfBank,
    }),
  };
};

/**
 * The entries of a Lane of lasers that name projectors out of its bank or its gap column.
 */
export const laserRefusals = (lane: LaserNaming, clips: readonly Playing<LaserEntry>[]) => {
  const { projectors: played } = namedProjectors(lane);

  return entryRefusals(clips, (entry) => {
    const { field, projectors } = namedProjectors(entry);

    const isPlayed = Array.every(projectors, (projector) => {
      return Array.contains(played, projector);
    });

    return refusedUnless(isPlayed, {
      issue: `the Lane plays the projectors ${Array.join(Array.map(played, String), ', ')}, and so do the entries of its Clips`,
      path: [field],
    });
  });
};

/**
 * The entries of a Lane of the Screens that cover other panels
 * than its group's. One that names no group covers them all.
 */
export const screensRefusals = (surfaces: ScreenSurfaces, clips: readonly Playing<ScreenUse>[]) => {
  return entryRefusals(clips, (entry) => {
    return refusedUnless(surfaces === 'all' || entry.surfaces === surfaces, {
      issue: `the Lane plays the panels ${surfaces}, and so do the entries of its Clips`,
      path: ['surfaces'],
    });
  });
};
