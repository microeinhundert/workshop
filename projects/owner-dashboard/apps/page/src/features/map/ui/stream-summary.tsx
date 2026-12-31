import { Array, Option } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import { doneCount, progressOf, progressWords, streamName, type Ticket, ticketName, type WorkStream } from '#src/features/map/model/work-stream.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { countOf } from '#src/shared/model/wording.ts';
import { Detail } from '#src/shared/ui/detail.tsx';
import { Folded } from '#src/shared/ui/folded.tsx';

import '#src/features/map/ui/stream-summary.css';
import '#src/shared/ui/reference-list.css';

/**
 * Props of the parts of a stream.
 */
interface StreamProps {
  readonly stream: WorkStream;
}

/**
 * A ticket with its state in words, which the bar shows in colour alone.
 */
const TicketItem = ({ ticket }: { readonly ticket: Ticket }) => {
  const { issue } = ticket;
  const name = ticketName(ticket);

  return (
    <li>
      {progressWords(ticket)}:{' '}
      {Option.isSome(issue) ? (
        <Link className="reference-link" href={issue.value.url}>
          {name}
        </Link>
      ) : (
        name
      )}
    </li>
  );
};

/**
 * How far a stream is: as a number, and as a bar with one piece for each ticket.
 */
const StreamProgress = ({ stream }: StreamProps) => {
  const { tickets } = stream;

  return (
    <>
      <p className="stream-count">
        {doneCount(stream)} of {tickets.length} done
      </p>
      <div aria-hidden="true" className="stream-bar">
        {Array.map(keyed(tickets, ticketName), ({ item, key }) => {
          return <span className="stream-bar-piece" data-progress={progressOf(item)} key={key} />;
        })}
      </div>
    </>
  );
};

/**
 * What a stream is for and how far it is and, at a press, ticket by ticket.
 */
export const StreamSummary = ({ stream }: StreamProps): ReactElement => {
  const { goal, id, tickets } = stream;
  const hasTickets = Array.isReadonlyArrayNonEmpty(tickets);

  return (
    <div className="stream-summary" data-block={`stream ${id}`}>
      <h3 className="stream-name">{streamName(stream)}</h3>
      {hasTickets && <StreamProgress stream={stream} />}
      {Option.isSome(goal) && <Detail>{goal.value}</Detail>}
      {hasTickets && (
        <Folded label={`Show ${countOf(tickets.length, 'ticket', 'tickets')}`}>
          <ul className="stream-tickets">
            {Array.map(keyed(tickets, ticketName), ({ item, key }) => {
              return <TicketItem key={key} ticket={item} />;
            })}
          </ul>
        </Folded>
      )}
    </div>
  );
};
