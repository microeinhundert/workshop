import { type MapConnection, type PlaceId, placeId } from '@microeinhundert/flow-map';
import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { isInLine, type Session } from '#src/features/map/model/session.ts';
import type { WorkStream } from '#src/features/map/model/work-stream.ts';

/**
 * What tells the block of a session from the others on the map.
 */
export const sessionBlock = (id: DocumentId): PlaceId => {
  return placeId(`session ${id}`);
};

/**
 * What tells the block of a gate from the others on the map: a merge and a task can have one ID.
 */
export const gateBlock = ({ id, kind }: Gate): PlaceId => {
  return placeId(`${kind} ${id}`);
};

/**
 * What tells a stream from everything else on the map.
 */
export const streamBlock = ({ id }: WorkStream): PlaceId => {
  return placeId(`stream ${id}`);
};

/**
 * The sessions that wait for one.
 */
export const followersOf = ({ id }: Session, sessions: readonly Session[]): readonly Session[] => {
  return Array.filter(sessions, (session) => {
    return session.id !== id && Array.contains(session.after, id);
  });
};

/**
 * What follows on what: the lines between the sessions that are on the map.
 */
export const connectionsOf = (sessions: readonly Session[]): readonly MapConnection[] => {
  return Array.flatMap(sessions, (session) => {
    return Array.map(followersOf(session, sessions), (follower) => {
      return {
        from: sessionBlock(session.id),
        isInSequence: isInLine(session) && isInLine(follower),
        to: sessionBlock(follower.id),
      };
    });
  });
};
