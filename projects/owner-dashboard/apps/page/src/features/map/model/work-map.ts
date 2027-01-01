import { type DocumentId, DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Filter, Option, Struct } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { isInLine, isPlanned, type Session } from '#src/features/map/model/session.ts';
import type { WorkStream } from '#src/features/map/model/work-stream.ts';
import { inOrder } from '#src/shared/model/in-order.ts';

/**
 * A session with what waits for the owner behind it.
 */
export interface MapRow {
  /**
   * The sessions that wait for it.
   */
  readonly followers: readonly Session[];
  readonly gates: readonly Gate[];
  readonly session: Session;
}

/**
 * A stream with its sessions.
 */
export interface StreamOnMap {
  /**
   * Those that need no engine, where others of the stream do.
   */
  readonly beside: readonly MapRow[];
  readonly main: readonly MapRow[];
  readonly stream: WorkStream;
}

/**
 * All planned work.
 */
export interface WorkMap {
  readonly gates: readonly Gate[];
  readonly streams: readonly StreamOnMap[];
}

/**
 * What the map is made of.
 */
interface PlannedWork {
  readonly gates: readonly Gate[];
  readonly sessions: readonly Session[];
  readonly streams: readonly WorkStream[];
}

/**
 * Stands for the sessions that belong to no stream. No document can have its ID.
 */
const NO_STREAM: WorkStream = {
  goal: Option.some('These belong to none of the streams.'),
  id: DocumentIdSchema.make(''),
  order: Option.none(),
  tickets: [],
  title: Option.some('Everything else'),
};

/**
 * A stream with its sessions. Where none needs the engine, all of them take the place of the line.
 */
const withRows = (stream: WorkStream, rows: readonly MapRow[]): StreamOnMap => {
  const [line, beside] = Array.partition(
    rows,
    Filter.fromPredicate(({ session }: MapRow) => {
      return isInLine(session);
    }),
  );

  if (Array.isReadonlyArrayEmpty(line)) {
    return {
      beside: [],
      main: beside,
      stream,
    };
  }

  return {
    beside,
    main: line,
    stream,
  };
};

/**
 * Sorts the sessions into their streams. One whose stream is not known
 * stands apart, before the others, so that it is never lost from sight.
 */
const inStreams = (rows: readonly MapRow[], streams: readonly WorkStream[]): readonly StreamOnMap[] => {
  const known = Array.map(inOrder(streams), (stream) => {
    const own = Array.filter(rows, ({ session }) => {
      return Option.contains(session.stream, stream.id);
    });

    return withRows(stream, own);
  });

  const astray = Array.filter(rows, ({ session }) => {
    return !Array.some(streams, ({ id }) => {
      return Option.contains(session.stream, id);
    });
  });

  if (Array.isReadonlyArrayEmpty(astray)) {
    return known;
  }

  return [withRows(NO_STREAM, astray), ...known];
};

/**
 * The sessions that wait for one.
 */
const followersOf = ({ id }: Session, sessions: readonly Session[]): readonly Session[] => {
  return Array.filter(sessions, (session) => {
    return session.id !== id && Array.contains(session.after, id);
  });
};

/**
 * Puts the planned sessions on the map, each with what stands behind it. What
 * stands behind a session that is done or not known has no place there.
 */
export const workMap = ({ gates: allGates, sessions: allSessions, streams }: PlannedWork): WorkMap => {
  const sessions = Array.filter(inOrder(allSessions), isPlanned);
  const sessionIds = Array.map(sessions, Struct.get('id'));

  const gates = Array.filter(allGates, ({ after }) => {
    return Array.contains(sessionIds, after);
  });

  const rows = Array.map(sessions, (session): MapRow => {
    return {
      followers: followersOf(session, sessions),
      gates: Array.filter(gates, ({ after }) => {
        return after === session.id;
      }),
      session,
    };
  });

  return {
    gates,
    streams: inStreams(rows, streams),
  };
};

/**
 * The tasks of the owner that stand on the map.
 */
export const tasksOnMap = ({ gates }: WorkMap): readonly DocumentId[] => {
  const tasks = Array.filter(gates, ({ kind }) => {
    return kind === 'task';
  });

  return Array.map(tasks, Struct.get('id'));
};
