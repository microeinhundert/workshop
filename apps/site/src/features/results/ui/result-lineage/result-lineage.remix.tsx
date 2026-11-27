import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { LINEAGE_LABELS } from '#src/features/results/model/lineage-labels.ts';
import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';

import styles from '#src/features/results/ui/result-lineage/result-lineage.module.css';

/**
 * Props of {@link ResultLineage}: the links to where the generation comes from and where it belongs.
 */
interface ResultLineageProps {
  readonly lineage: readonly (typeof LineageLinkSchema.Type)[];
}

/**
 * The links from a result to the image it was edited from, the image it repeats and its group, one row each with an
 * arrow; nothing when it has none.
 */
export const ResultLineage = (handle: Handle<ResultLineageProps>) => {
  return () => {
    const { lineage } = handle.props;

    if (!Array.isReadonlyArrayNonEmpty(lineage)) {
      return null;
    }

    return (
      <nav aria-label="Related images" class={styles.lineage}>
        <ul class={styles.list}>
          {Array.map(lineage, (link) => {
            return (
              <li key={link.relation}>
                <a class={styles.link} href={link.url} id={`lineage-${link.relation}`}>
                  <span class={styles.label}>{LINEAGE_LABELS[link.relation]}</span>
                  <span aria-hidden="true" class={styles.arrow}>
                    →
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  };
};
