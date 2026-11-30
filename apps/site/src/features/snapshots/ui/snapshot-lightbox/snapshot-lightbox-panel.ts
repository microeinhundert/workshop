import type { Html } from '@effect/ui/html';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { type DetailSection, detailSections, UNKNOWN } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { sourceLinksOf } from '#src/features/snapshots/model/snapshot-facts.ts';
import { SNAPSHOT_SHORTCUTS } from '#src/features/snapshots/model/snapshot-shortcuts.ts';
import { SnapshotLightboxDownload, type SnapshotLightboxDownloadProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-download.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxPanel}: the gallery's own record of the snapshot shown, if it holds it, the licence
 * mode the gallery searches under, which a download's rights are checked against, and the snapshot's detail as its
 * query holds it.
 */
export interface SnapshotLightboxPanelProps {
  readonly card: Option.Option<Snapshot>;
  readonly licenceMode: LicenceMode;
  readonly result: AsyncResult.AsyncResult<SnapshotDetail, CallFailure>;
}

/**
 * Options of {@link SnapshotLightboxPanel}: its `props`.
 */
export interface SnapshotLightboxPanelOptions {
  readonly props: SnapshotLightboxPanelProps;
}

/**
 * Options of {@link SnapshotLightboxPanelDetail}: the detail and the licence mode, as its `props`.
 */
interface SnapshotLightboxPanelDetailOptions {
  readonly props: SnapshotLightboxDownloadProps;
}

/**
 * Options of {@link SnapshotLightboxPanelSection}: the section, as its `props`.
 */
interface SnapshotLightboxPanelSectionOptions {
  readonly props: DetailSection;
}

/**
 * What a link to another site carries: it opens in a new tab and sends no referrer or opener.
 */
const EXTERNAL = {
  rel: 'noopener noreferrer',
  target: '_blank',
};

/**
 * The attributes of a link to another site.
 */
const externalLink = (href: string) => {
  return {
    ...EXTERNAL,
    href,
  };
};

/**
 * One group of facts as a titled definition list: each fact's name beside how it reads.
 */
const SnapshotLightboxPanelSection = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelSectionOptions) => {
  const { rows, title } = options.props;

  return h.section.class(styles.section).children(
    h.h3.class(styles.sectionTitle).children(title),
    h.dl.class(styles.facts).children(
      ...Array.flatMap(rows, (row, index) => {
        return [h.dt.key(`label-${index}`).children(row.label), h.dd.key(`value-${index}`).children(row.value)];
      }),
    ),
  );
};

/**
 * The links of the detail: the photograph's page at its provider and the licence's terms when it names them.
 */
const SnapshotLightboxPanelLinks = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelDetailOptions) => {
  const { detail } = options.props;

  const terms = Option.match(Option.fromUndefinedOr(detail.licence.url), {
    onNone: Function.constant([]),
    onSome: (href) => {
      return [h.a.attrs(externalLink(href)).children('Licence terms')];
    },
  });

  const sources = Array.map(sourceLinksOf(detail), (link) => {
    return h.a.key(link.id).attrs(externalLink(link.href)).children(link.label);
  });

  return h.div.class(styles.links).children(...sources, ...terms);
};

/**
 * What the loaded detail says: the title and the description as plain text, the facts in their sections, the download and the links.
 */
const SnapshotLightboxPanelDetail = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelDetailOptions) => {
  const { detail } = options.props;

  return [
    h.h2.class(styles.title).children(detail.title),
    h.p.class(styles.description).children(Option.getOrElse(Option.fromUndefinedOr(detail.description), Function.constant(`Description ${UNKNOWN}`))),
    ...Array.map(detailSections(detail), (section) => {
      return SnapshotLightboxPanelSection(h, {
        props: section,
      });
    }),
    SnapshotLightboxDownload(h, options),
    SnapshotLightboxPanelLinks(h, options),
  ];
};

/**
 * What the panel shows before the detail has loaded: the title the gallery knows, if any, and that it loads, or why it
 * could not load.
 */
const SnapshotLightboxPanelPending = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions) => {
  const { card, result } = options.props;

  const title = Option.match(card, {
    onNone: Function.constant([]),
    onSome: (snapshot) => {
      return [h.h2.class(styles.title).children(snapshot.title)];
    },
  });

  if (AsyncResult.isFailure(result)) {
    return [...title, h.p.attr('role', 'alert').children(causeFailureMessage(result.cause))];
  }

  return [...title, h.p.attr('role', 'status').children('Loading details…')];
};

/**
 * The keyboard shortcuts the lightbox listens for, listed with their keys.
 */
const SnapshotLightboxPanelShortcuts = <Msg>(h: Html.H<Msg>) => {
  return h.section.class(styles.section).children(
    h.h3.class(styles.sectionTitle).children('Keyboard shortcuts'),
    h.ul.class(styles.shortcuts).children(
      ...Array.map(SNAPSHOT_SHORTCUTS, (shortcut) => {
        return h.li.key(shortcut.keys).children(h.kbd.children(shortcut.keys), ` ${shortcut.action}`);
      }),
    ),
  );
};

/**
 * The details panel of the lightbox: the loaded detail (every fact reading unknown where the provider states none),
 * or the title with a notice while it loads or once it failed, and always the keyboard shortcuts.
 */
export const SnapshotLightboxPanel = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions) => {
  const shown = Option.match(AsyncResult.value(options.props.result), {
    onNone: () => {
      return SnapshotLightboxPanelPending(h, options);
    },
    onSome: (detail) => {
      return SnapshotLightboxPanelDetail(h, {
        props: {
          detail,
          licenceMode: options.props.licenceMode,
        },
      });
    },
  });

  return h.div.class(styles.panel).children(...shown, SnapshotLightboxPanelShortcuts(h));
};
