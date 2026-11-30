import type { Html } from '@effect/ui/html';
import { LookupTable } from '@studio/effect-kit';
import { Array } from 'effect';

import { LINEAGE_LABELS } from '#src/features/results/model/lineage-labels.ts';
import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';

import styles from '#src/features/results/ui/result-lineage/result-lineage.module.css';

/**
 * Options of {@link ResultLineage}: its `props`.
 */
export interface ResultLineageOptions {
  readonly props: readonly (typeof LineageLinkSchema.Type)[];
}

/**
 * The links from a result to the image it was edited from, the image it repeats and its group, one row each with an
 * arrow; nothing when it has none.
 */
export const ResultLineage = <Msg>(h: Html.H<Msg>, options: ResultLineageOptions) => {
  const lineage = options.props;

  if (!Array.isReadonlyArrayNonEmpty(lineage)) {
    return [];
  }

  return [
    h.nav
      .attr('aria-label', 'Related images')
      .class(styles.lineage)
      .children(
        h.ul.class(styles.list).children(
          Array.map(lineage, (link) => {
            return h.li.key(link.relation).children(
              h.a
                .attrs({
                  href: link.url,
                  id: `lineage-${link.relation}`,
                })
                .class(styles.link)
                .children(h.span.class(styles.label).children(LookupTable.get(LINEAGE_LABELS, link.relation)), h.span.attr('aria-hidden', 'true').class(styles.arrow).children('→')),
            );
          }),
        ),
      ),
  ];
};
