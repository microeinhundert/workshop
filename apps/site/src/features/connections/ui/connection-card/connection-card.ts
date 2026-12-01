import type { Html } from '@effect/ui/html';
import { Chip, ChipDot } from '@studio/ui/shared/ui/chip/chip.ts';
import type { Option, Redacted } from 'effect';

import { connectionLabel, connectionTone, type ConnectionView, noticeTone } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { DisconnectRow } from '#src/features/connections/ui/disconnect-row/disconnect-row.ts';

import styles from '#src/features/connections/ui/connection-card/connection-card.module.css';

/**
 * Options of {@link disconnectRowOf}: the message its row sends and the page whose state it shows, as its `props`.
 */
interface DisconnectRowOfOptions<Msg> {
  readonly onDisconnect: Msg;
  readonly props: ConnectionView;
}

/**
 * The row that removes the saved key, shown only while a key is saved.
 */
const disconnectRowOf = <Msg>(h: Html.H<Msg>, options: DisconnectRowOfOptions<Msg>) => {
  const view = options.props;

  if (!view.connected) {
    return [];
  }

  return [
    DisconnectRow(h, {
      onSubmit: options.onDisconnect,
      props: {
        isBusy: view.busy,
      },
    }),
  ];
};

/**
 * Options of {@link connectionDot}: the page whose state it shows, as its `props`.
 */
interface ConnectionDotOptions {
  readonly props: ConnectionView;
}

/**
 * The status dot of the connection chip, shown only while a key is saved.
 */
const connectionDot = <Msg>(h: Html.H<Msg>, options: ConnectionDotOptions) => {
  if (!options.props.connected) {
    return [];
  }

  return [
    ChipDot(h, {
      props: {
        tone: 'success',
      },
    }),
  ];
};

/**
 * Options of {@link ConnectionCardTop}: the page whose state it shows, as its `props`.
 */
interface ConnectionCardTopOptions {
  readonly props: ConnectionView;
}

/**
 * The top of the card: the BFL monogram and the connection state pill.
 */
const ConnectionCardTop = <Msg>(h: Html.H<Msg>, options: ConnectionCardTopOptions) => {
  const view = options.props;

  return h.div.class(styles.top).children(
    h.span.attr('aria-hidden', 'true').class(styles.monogram).children('BFL'),
    Chip(h, {
      element: h.span.attr('data-state', connectionTone(view)).id('connection-state'),
      leading: connectionDot(h, {
        props: view,
      }),
      props: {
        label: connectionLabel(view),
        size: 'compact',
        tone: 'glass',
      },
    }),
  );
};

/**
 * Props of {@link ConnectionCard}: the server's rejection of the last key it was sent, which the key form shows, and
 * the page it shows.
 */
export interface ConnectionCardProps {
  readonly rejection: Option.Option<string>;
  readonly view: ConnectionView;
}

/**
 * Options of {@link ConnectionCard}: the messages it sends and its props.
 */
export interface ConnectionCardOptions<Msg> {
  readonly onConnect: (key: Redacted.Redacted) => Msg;
  readonly onDisconnect: Msg;
  readonly props: ConnectionCardProps;
}

/**
 * The card showing the BFL connection state, the key form, the latest notice in a polite status region and, once
 * connected, the option to remove the saved key: a presentational view of {@link ConnectionView}, whose forms send
 * `onConnect` with the submitted key, redacted, and `onDisconnect`.
 */
export const ConnectionCard = <Msg>(h: Html.H<Msg>, options: ConnectionCardOptions<Msg>) => {
  const { view } = options.props;

  return h.section
    .attr('aria-labelledby', 'connection-title')
    .class(styles.card)
    .children(
      ConnectionCardTop(h, {
        props: view,
      }),
      h.h2.id('connection-title').children('Black Forest Labs'),
      h.p.class(styles.description).children('Your API key connects Studio to FLUX 3 Image.'),
      ConnectionKeyForm(h, {
        onEmit: {
          Submitted: ({ key }) => {
            return options.onConnect(key);
          },
        },
        props: {
          busy: view.busy,
          connected: view.connected,
          rejection: options.props.rejection,
        },
      }),
      h.output.attr('data-state', noticeTone(view)).id('status').class(styles.notice).children(view.message),
      ...disconnectRowOf(h, {
        onDisconnect: options.onDisconnect,
        props: view,
      }),
    );
};
