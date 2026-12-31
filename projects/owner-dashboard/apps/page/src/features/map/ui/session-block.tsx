import type { GithubReference } from '@microeinhundert/owner-dashboard-documents';
import { Array, type DateTime, Function, Option, Struct } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import { sessionBlock } from '#src/features/map/model/connection.ts';
import { paceWarning, paceWords } from '#src/features/map/model/pace.ts';
import { hasEngine, isInLine, isWorking, type Session, sessionName } from '#src/features/map/model/session.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { momentWords } from '#src/shared/model/moment-words.ts';
import { Detail } from '#src/shared/ui/detail.tsx';

import '#src/features/map/ui/map-block.css';
import '#src/features/map/ui/session-block.css';

/**
 * Props of the parts of a session.
 */
interface SessionProps {
  readonly now: DateTime.Zoned;
  readonly session: Session;
}

/**
 * Props of {@link SessionBlock}.
 */
interface SessionBlockProps extends SessionProps {
  /**
   * The sessions that wait for it.
   */
  readonly followers: readonly Session[];
}

/**
 * That the session is at work, and when it last did something.
 */
const Activity = ({ now, session }: SessionProps) => {
  const lastActive = Option.match(session.activeAt, {
    onNone: Function.constant(''),
    onSome: (time) => {
      return `, last active ${momentWords(time, now)}`;
    },
  });

  return (
    <p className="session-activity">
      {hasEngine(session) ? 'Has the engine' : 'At work'}
      {lastActive}
    </p>
  );
};

/**
 * What a session at work is doing, and how long it has been at it.
 */
const WorkInProgress = ({ now, session }: SessionProps) => {
  const pace = paceWords(session, now);
  const warning = paceWarning(session, now);

  return (
    <>
      {Option.isSome(session.doing) && <p className="session-doing">{session.doing.value}</p>}
      {Option.isSome(session.then) && <Detail>Then: {session.then.value}</Detail>}
      {Option.isSome(pace) && <Detail>{pace.value}</Detail>}
      {Option.isSome(warning) && <p className="session-warning">{warning.value}</p>}
    </>
  );
};

/**
 * Says in words what the lines show, which not everybody sees. In one column
 * it is shown to all, unless every line is there.
 */
const NeededFor = ({ followers, session }: Pick<SessionBlockProps, 'followers' | 'session'>) => {
  if (Array.isReadonlyArrayEmpty(followers)) {
    return null;
  }

  return (
    <p className="session-needed-for" data-drawn={isInLine(session) && Array.every(followers, isInLine)}>
      Needed for: {Array.join(Array.map(followers, sessionName), ', ')}
    </p>
  );
};

/**
 * Links to the tickets of a session, each as its number.
 */
const Numbers = ({ references }: { readonly references: readonly GithubReference[] }) => {
  if (Array.isReadonlyArrayEmpty(references)) {
    return null;
  }

  return (
    <p className="session-numbers">
      {Array.map(keyed(references, Struct.get('url')), ({ item: { label, number, url }, key }) => {
        return (
          <Link aria-label={label} className="session-number" href={url} key={key}>
            {number}
          </Link>
        );
      })}
    </p>
  );
};

/**
 * A session on the map.
 */
export const SessionBlock = ({ followers, now, session }: SessionBlockProps): ReactElement => {
  const isAtWork = isWorking(session);

  return (
    <div className="map-block session-block" data-block={sessionBlock(session.id)} data-working={isAtWork}>
      {isAtWork && <Activity now={now} session={session} />}
      <h4 className="map-block-name">{sessionName(session)}</h4>
      {isAtWork && <WorkInProgress now={now} session={session} />}
      {!isAtWork && Option.isSome(session.note) && <Detail>{session.note.value}</Detail>}
      <NeededFor followers={followers} session={session} />
      <Numbers references={session.links} />
    </div>
  );
};
