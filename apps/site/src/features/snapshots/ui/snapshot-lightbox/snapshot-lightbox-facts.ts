import type { Html } from '@effect/ui/html';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { SectionTitle } from '@microeinhundert/studio-ui/shared/ui/section-title/section-title.ts';
import { Array, Function, Option } from 'effect';

import { type DetailSection, detailSections } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { sourceLinksOf } from '#src/features/snapshots/model/snapshot-facts.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxFacts}: the detail they state, as its `props`; the description and the links of the
 * detail take the same.
 */
export interface SnapshotLightboxFactsOptions {
  readonly props: SnapshotDetail;
}

/**
 * Options of {@link SnapshotLightboxFactsSection}: the section, as its `props`.
 */
interface SnapshotLightboxFactsSectionOptions {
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
 * One group of facts as a titled definition list: each fact's name beside how it reads, keyed by its place in the
 * group, since a name repeats (the authenticity section has one `Reason` row per reason).
 */
const SnapshotLightboxFactsSection = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxFactsSectionOptions) => {
  const { rows, title } = options.props;

  return h.section.class(styles.facts).children(
    SectionTitle(h).children(title),
    h.dl.class(styles.rows).children(
      ...Array.flatMap(rows, (row, index) => {
        return [h.dt.key(`${index}-label`).children(row.label), h.dd.key(`${index}-value`).children(row.value)];
      }),
    ),
  );
};

/**
 * The description as plain text; nothing where the provider states none.
 */
export const SnapshotLightboxDescription = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxFactsOptions) => {
  return Option.match(Option.fromUndefinedOr(options.props.description), {
    onNone: Function.constant([]),
    onSome: (description) => {
      return [h.p.class(styles.description).children(description)];
    },
  });
};

/**
 * The links of the detail: the photograph's page at its provider and the licence's terms when it names them.
 */
export const SnapshotLightboxLinks = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxFactsOptions) => {
  const detail = options.props;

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
 * Every fact of the detail beyond its key facts, in titled sections, each missing fact reading unknown.
 */
export const SnapshotLightboxFacts = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxFactsOptions) => {
  return Array.map(detailSections(options.props), (section) => {
    return SnapshotLightboxFactsSection(h, {
      props: section,
    }).key(section.title);
  });
};
