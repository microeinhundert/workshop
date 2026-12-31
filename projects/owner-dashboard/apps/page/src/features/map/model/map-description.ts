import type { FlowMapDescription, MapAttachment, MapBlock, MapGroup, MapLink, MapStep } from '@microeinhundert/flow-map';
import type { GithubReference } from '@microeinhundert/owner-dashboard-documents';
import { Array, type DateTime, Function, Option, String } from 'effect';

import { gateBlock, sessionBlock, streamBlock } from '#src/features/map/model/connection.ts';
import type { Gate } from '#src/features/map/model/gate.ts';
import { paceWarning, paceWords } from '#src/features/map/model/pace.ts';
import { hasEngine, isWorking, type Session, sessionName } from '#src/features/map/model/session.ts';
import type { MapRow, StreamOnMap, WorkMap } from '#src/features/map/model/work-map.ts';
import { doneCount, progressOf, progressWords, streamName, type Ticket, ticketName, type WorkStream } from '#src/features/map/model/work-stream.ts';
import { momentWords } from '#src/shared/model/moment-words.ts';
import { spanWords } from '#src/shared/model/time-span.ts';
import { countOf } from '#src/shared/model/wording.ts';

/**
 * A ticket or a pull request as a link of the map.
 */
const linkTo = ({ label, number, url }: GithubReference): MapLink => {
  return {
    label,
    mark: `${number}`,
    url,
  };
};

/**
 * That a session is at work, and when it last did something.
 */
const activityWords = (session: Session, now: DateTime.Zoned) => {
  const lastActive = Option.match(session.activeAt, {
    onNone: Function.constant(''),
    onSome: (time) => {
      return `, last active ${momentWords(time, now)}`;
    },
  });

  return String.concat(hasEngine(session) ? 'Has the engine' : 'At work', lastActive);
};

/**
 * Says in words what the lines from a session show.
 */
const neededForWords = (followers: readonly Session[]) => {
  return Option.map(Option.liftPredicate(followers, Array.isReadonlyArrayNonEmpty), (waiting) => {
    return `Needed for: ${Array.join(Array.map(waiting, sessionName), ', ')}`;
  });
};

/**
 * A merge or a task of the owner behind a session.
 */
const attachmentFor = (gate: Gate, now: DateTime.Zoned): MapAttachment => {
  const { expected, holds, isDue, references, title, waits, why } = gate;

  const details = [
    Option.map(expected, (span) => {
      return `Expected ${spanWords(span, now)}.`;
    }),
    why,
    Option.map(holds, (work) => {
      return `Until you do it, this stands still: ${work}.`;
    }),
    Option.map(waits, (work) => {
      return `Waits for: ${work}.`;
    }),
  ];

  return {
    caption: isDue ? 'Your turn' : 'Your turn later',
    details: Array.getSomes(details),
    id: gateBlock(gate),
    isDue,
    links: Array.map(references, linkTo),
    title,
  };
};

/**
 * What a session says of its work: what comes then and how long it has been at it or, while it waits, its note.
 */
const detailsOf = (session: Session, now: DateTime.Zoned) => {
  if (!isWorking(session)) {
    return Array.fromOption(session.note);
  }

  return Array.getSomes([
    Option.map(session.then, (work) => {
      return `Then: ${work}`;
    }),
    paceWords(session, now),
  ]);
};

/**
 * A session with what waits for the owner behind it.
 */
const blockFor = ({ followers, gates, session }: MapRow, now: DateTime.Zoned): MapBlock => {
  const working = Option.liftPredicate(session, isWorking);

  return {
    attachments: Array.map(gates, (gate) => {
      return attachmentFor(gate, now);
    }),
    details: detailsOf(session, now),
    id: sessionBlock(session.id),
    isActive: Option.isSome(working),
    lead: Option.flatMap(working, ({ doing }) => {
      return doing;
    }),
    links: Array.map(session.links, linkTo),
    next: neededForWords(followers),
    status: Option.map(working, () => {
      return activityWords(session, now);
    }),
    title: sessionName(session),
    warning: Option.flatMap(working, () => {
      return paceWarning(session, now);
    }),
  };
};

/**
 * A ticket as a step of its stream.
 */
const stepFor = (ticket: Ticket): MapStep => {
  return {
    link: Option.map(ticket.issue, linkTo),
    progress: progressOf(ticket),
    status: progressWords(ticket),
    title: ticketName(ticket),
  };
};

/**
 * How far a stream is, where it has tickets.
 */
const progressIn = (stream: WorkStream) => {
  return Option.map(Option.liftPredicate(stream.tickets, Array.isReadonlyArrayNonEmpty), (tickets) => {
    return {
      label: `Show ${countOf(tickets.length, 'ticket', 'tickets')}`,
      steps: Array.map(tickets, stepFor),
      summary: `${doneCount(stream)} of ${tickets.length} done`,
    };
  });
};

/**
 * Sessions one after another.
 */
const blocksFor = (rows: readonly MapRow[], now: DateTime.Zoned) => {
  return Array.map(rows, (row) => {
    return blockFor(row, now);
  });
};

/**
 * A stream with its sessions.
 */
const groupFor = ({ beside, main, stream }: StreamOnMap, now: DateTime.Zoned): MapGroup => {
  return {
    beside: blocksFor(beside, now),
    id: streamBlock(stream),
    line: blocksFor(main, now),
    progress: progressIn(stream),
    text: stream.goal,
    title: streamName(stream),
  };
};

/**
 * All planned work in the words of the map.
 */
export const mapDescription = ({ connections, streams }: WorkMap, now: DateTime.Zoned): FlowMapDescription => {
  return {
    connections,
    groups: Array.map(streams, (stream) => {
      return groupFor(stream, now);
    }),
  };
};
