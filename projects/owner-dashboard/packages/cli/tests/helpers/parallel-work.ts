import { Array, Function, HashMap, Match, Number, Option, Struct } from 'effect';

import { correctionsOf } from '#src/features/comparing/model/corrections.ts';
import type { GithubRecord, GithubState } from '#src/features/comparing/model/github-record.ts';
import type { SavedDashboard } from '#src/features/comparing/model/saved-documents.ts';
import { afterCall, savedFrom, type SharedPage } from '#tests/helpers/shared-page.ts';

/**
 * One step of one session, or of the world beside them: the work goes on, or somebody gives the stream another title.
 */
export interface Step {
  readonly does: 'ask' | 'progress' | 'read' | 'rename' | 'store';
  readonly session: 'baker' | 'miller' | 'seller';
}

/**
 * What a session knows between its steps.
 */
interface Knowledge {
  readonly github: Option.Option<GithubState>;
  readonly saved: Option.Option<SavedDashboard>;
}

/**
 * The page, the sessions that write it, and how far the work is: 0 to 3.
 */
export interface World {
  readonly names: number;
  readonly page: SharedPage;
  readonly progress: number;
  readonly sessions: HashMap.HashMap<string, Knowledge>;
}

/**
 * A session that has read nothing.
 */
const UNKNOWING: Knowledge = {
  github: Option.none(),
  saved: Option.none(),
};

/**
 * The page before anybody works.
 */
export const START: World = {
  names: 0,
  page: HashMap.make(
    [
      'merges/oven',
      {
        data: {
          pullRequest: 12,
          title: 'The oven',
        },
        version: 1,
      },
    ],
    [
      'streams/bread',
      {
        data: {
          tickets: [
            {
              issue: 7,
              state: 'waiting',
              title: 'Bake',
            },
          ],
          title: '0',
        },
        version: 1,
      },
    ],
  ),
  progress: 0,
  sessions: HashMap.empty(),
};

/**
 * The ticket when the work is so far: it waits, is taken, and is closed.
 */
const ticketAt = (progress: number): GithubRecord => {
  const taken = {
    name: 'in-progress',
  };

  return {
    __typename: 'Issue',
    labels: {
      nodes: progress === 1 ? [taken] : [],
    },
    state: progress > 1 ? 'CLOSED' : 'OPEN',
  };
};

/**
 * The pull request when the work is so far: it is merged last.
 */
const pullRequestAt = (progress: number): GithubRecord => {
  const isMerged = progress > 2;

  return {
    __typename: 'PullRequest',
    mergedAt: isMerged ? Option.some('2026-04-15T12:00:00Z') : Option.none(),
    state: isMerged ? 'MERGED' : 'OPEN',
  };
};

/**
 * What GitHub says when the work is so far.
 */
const githubAt = (progress: number): GithubState => {
  return {
    open: [],
    records: HashMap.make([7, ticketAt(progress)], [12, pullRequestAt(progress)]),
  };
};

/**
 * The page after a session has stored what it found; as it was where the session has not read and asked before.
 */
const stored = (page: SharedPage, { github, saved }: Knowledge) => {
  const found = Option.zipWith(saved, github, (documents, state) => {
    return correctionsOf(documents, state);
  });

  return Option.match(found, {
    onNone: Function.constant(page),
    onSome: (corrections) => {
      const writes = Array.flatMap(corrections, (correction) => {
        return correction.writes;
      });

      return afterCall(page, writes);
    },
  });
};

/**
 * The page after somebody gave the stream another title.
 */
const renamed = (page: SharedPage, title: string) => {
  const version = Option.map(HashMap.get(page, 'streams/bread'), (stream) => {
    return stream.version;
  });

  return afterCall(page, [
    {
      data: {
        title,
      },
      ifVersion: Option.getOrElse(version, Function.constant(0)),
      op: 'update',
      path: 'streams/bread',
    },
  ]);
};

/**
 * The world with what a session knows now.
 */
const knowing = (world: World, session: string, knowledge: Knowledge): World => {
  return Struct.assign(world, {
    sessions: HashMap.set(world.sessions, session, knowledge),
  });
};

/**
 * The world after a session has asked GitHub, which it does only once it has read the page.
 */
const afterAsking = (world: World, session: string, { saved }: Knowledge): World => {
  return knowing(world, session, {
    github: Option.as(saved, githubAt(world.progress)),
    saved,
  });
};

/**
 * The world after a session has read the page.
 */
const afterReading = (world: World, session: string): World => {
  return knowing(world, session, {
    github: Option.none(),
    saved: Option.some(savedFrom(world.page)),
  });
};

/**
 * The world after a step.
 */
export const afterStep = (world: World, { does, session }: Step): World => {
  const { names, page, progress, sessions } = world;
  const known = Option.getOrElse(HashMap.get(sessions, session), Function.constant(UNKNOWING));

  return Match.value(does).pipe(
    Match.when('ask', () => {
      return afterAsking(world, session, known);
    }),
    Match.when('progress', () => {
      return Struct.assign(world, {
        progress: Number.min(3, progress + 1),
      });
    }),
    Match.when('read', () => {
      return afterReading(world, session);
    }),
    Match.when('rename', () => {
      return Struct.assign(world, {
        names: names + 1,
        page: renamed(page, `${names + 1}`),
      });
    }),
    Match.when('store', () => {
      return Struct.assign(knowing(world, session, UNKNOWING), {
        page: stored(page, known),
      });
    }),
    Match.exhaustive,
  );
};
