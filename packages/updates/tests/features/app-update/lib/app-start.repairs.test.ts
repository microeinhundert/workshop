import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, Function, Match, Path } from 'effect';

import { AppStart } from '#src/features/app-update/model/app-start.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { CHANGED, ON_TRIAL, ONLY_OLD, placed, PLAIN, READY, setAsideFor } from '#tests/helpers/known-starts.ts';
import { buildsOf, recordsOf, type StandInPlaces } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, type LeftRecord, type PlacedBuilds, startedStandIn } from '#tests/helpers/stand-in-starts.ts';

/**
 * An age at which no script can be at work on a change.
 */
const LONG_AGO = Duration.hours(1);

/**
 * The builds as they lie where a change was cut short between its two moves: one aside and none in the place.
 */
const BETWEEN: PlacedBuilds = {
  aside: '1.4.0',
  staged: '1.5.0',
};

/**
 * The builds as they lie where a person has put another app into the place meanwhile.
 */
const INTRUDED: PlacedBuilds = {
  ...CHANGED,
  staged: '1.5.0',
};

/**
 * Where an app of the table is opened from: where the old one waits, where it belongs, or a copy somewhere else.
 */
type OpenedFrom = 'aside' | 'bundle' | 'elsewhere';

/**
 * The path an app of the table is opened from.
 */
const pathOf = Effect.fnUntraced(function* (from: OpenedFrom, { aside, bundle, root }: StandInPlaces) {
  const path = yield* Path.Path;

  return Match.value(from).pipe(Match.when('aside', Function.constant(aside)), Match.when('bundle', Function.constant(bundle)), Match.when('elsewhere', Function.constant(path.join(root, 'Editor.app'))), Match.exhaustive);
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('The start of an app that finds a change which has begun', (it) => {
  it.effect.each<{
    readonly after: PlacedBuilds;
    readonly builds: PlacedBuilds;
    readonly from: OpenedFrom;
    readonly record: LeftRecord;
    readonly records: readonly string[];
    readonly start: AppStart;
    readonly version: string;
    readonly what: string;
  }>([
    {
      after: READY,
      builds: READY,
      from: 'bundle',
      record: {
        stage: 'awaited',
      },
      records: [],
      start: PLAIN,
      version: '1.4.0',
      what: 'takes a change back that has not begun to move anything, and opens',
    },
    {
      after: READY,
      builds: BETWEEN,
      from: 'aside',
      record: {
        stage: 'changing',
      },
      records: [],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'puts the old app back where one is aside and none in place, and has it opened there',
    },
    {
      after: READY,
      builds: BETWEEN,
      from: 'elsewhere',
      record: {
        stage: 'changing',
      },
      records: [],
      start: PLAIN,
      version: '1.4.0',
      what: 'puts the old app back where one is aside and none in place, and opens as the copy it is',
    },
    {
      after: CHANGED,
      builds: CHANGED,
      from: 'bundle',
      record: {
        stage: 'changing',
      },
      records: ['trial.json'],
      start: ON_TRIAL,
      version: '1.5.0',
      what: 'goes on with the new app that was moved in before the script was ended, which has yet to confirm',
    },
    {
      after: READY,
      builds: CHANGED,
      from: 'aside',
      record: {
        stage: 'changing',
      },
      records: [],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'takes the new app out again where the old one was opened where it waits, and has that one opened in its place',
    },
    {
      after: READY,
      builds: BETWEEN,
      from: 'aside',
      record: {
        stage: 'returning',
      },
      records: ['refused.json'],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'finishes going back that was cut short between its two moves',
    },
    {
      after: CHANGED,
      builds: CHANGED,
      from: 'bundle',
      record: {
        stage: 'returning',
      },
      records: ['trial.json'],
      start: ON_TRIAL,
      version: '1.5.0',
      what: 'tries the new app once more where going back was cut short before its first move',
    },
    {
      after: CHANGED,
      builds: CHANGED,
      from: 'bundle',
      record: {
        stage: 'trial',
      },
      records: ['trial.json'],
      start: ON_TRIAL,
      version: '1.5.0',
      what: 'tells the new app that it has yet to confirm',
    },
    {
      after: CHANGED,
      builds: CHANGED,
      from: 'bundle',
      record: {
        stage: 'trial',
      },
      records: ['trial.json'],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'gives way to the new app where the old one was opened just before it was moved',
    },
    {
      after: CHANGED,
      builds: CHANGED,
      from: 'aside',
      record: {
        stage: 'trial',
      },
      records: ['trial.json'],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'gives way to the new app while that one is on trial',
    },
    {
      after: READY,
      builds: CHANGED,
      from: 'aside',
      record: {
        age: LONG_AGO,
        stage: 'trial',
      },
      records: [],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'takes the new app out again that never confirmed and that nobody watches any more',
    },
    {
      after: {
        bundle: '1.5.0',
      },
      builds: CHANGED,
      from: 'bundle',
      record: {
        stage: 'confirmed',
      },
      records: [],
      start: PLAIN,
      version: '1.5.0',
      what: 'removes the old app where the new one has confirmed and was closed before it could',
    },
    {
      after: ONLY_OLD,
      builds: READY,
      from: 'bundle',
      record: {
        stage: 'refused',
      },
      records: [],
      start: setAsideFor('failed'),
      version: '1.4.0',
      what: 'says that the new app was set aside, and removes it',
    },
    {
      after: ONLY_OLD,
      builds: READY,
      from: 'bundle',
      record: {
        stage: 'unmoved',
      },
      records: [],
      start: setAsideFor('unmoved'),
      version: '1.4.0',
      what: 'says that the new app could not be put into the place, and removes it',
    },
    {
      after: READY,
      builds: BETWEEN,
      from: 'aside',
      record: {
        stage: 'unmoved',
      },
      records: ['unmoved.json'],
      start: AppStart.Leave(),
      version: '1.4.0',
      what: 'puts the old app back that could not be put back before, and has it opened there, which then says so',
    },
    {
      after: INTRUDED,
      builds: INTRUDED,
      from: 'bundle',
      record: {
        stage: 'changing',
      },
      records: [],
      start: PLAIN,
      version: '1.5.0',
      what: 'leaves an app alone that a person has put into the place meanwhile',
    },
  ])('$what', ({ after, builds, from, record, records, start, version }) => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds,
        record,
      });

      const given = yield* startedStandIn({
        from: yield* pathOf(from, places),
        places,
        version,
      });

      const left = yield* buildsOf(places);
      const leftRecords = yield* recordsOf(places);

      deepStrictEqual(given, start);
      deepStrictEqual(left, placed(after));
      deepStrictEqual(leftRecords, records);
    });
  });
});
