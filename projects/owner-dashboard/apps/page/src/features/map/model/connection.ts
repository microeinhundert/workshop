import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { isInLine, type Session } from '#src/features/map/model/session.ts';

/**
 * A line from one block of the map to another: along the line of sessions, from or to one beside it, or to the owner.
 */
export interface Connection {
  readonly from: string;
  readonly kind: 'along' | 'aside' | 'gate';
  readonly to: string;
}

/**
 * What tells the block of a session from the others on the map.
 */
export const sessionBlock = (id: DocumentId): string => {
  return `session ${id}`;
};

/**
 * What tells the block of a gate from the others on the map: a merge and a task can have one ID.
 */
export const gateBlock = ({ id, kind }: Gate): string => {
  return `${kind} ${id}`;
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
 * What follows on what. The sessions and the gates are those that are on the map.
 */
export const connectionsOf = (sessions: readonly Session[], gates: readonly Gate[]): readonly Connection[] => {
  const betweenSessions = Array.flatMap(sessions, (session) => {
    return Array.map(followersOf(session, sessions), (follower): Connection => {
      return {
        from: sessionBlock(session.id),
        kind: isInLine(session) && isInLine(follower) ? 'along' : 'aside',
        to: sessionBlock(follower.id),
      };
    });
  });

  const toTheOwner = Array.map(gates, (gate): Connection => {
    return {
      from: sessionBlock(gate.after),
      kind: 'gate',
      to: gateBlock(gate),
    };
  });

  return [...betweenSessions, ...toTheOwner];
};
