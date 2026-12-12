import type { Html } from '@effect/ui/html';
import { Array } from 'effect';

import { constraintsOf, relaxationsOf } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import type { SnapshotScanCoverage } from '#src/features/snapshots/model/snapshot-scan.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-coverage/snapshot-coverage.module.css';

/**
 * Options of {@link SnapshotCoverage}.
 */
export interface SnapshotCoverageOptions {
  /**
   * What the search scanned and the query it ran.
   */
  readonly props: {
    readonly coverage: SnapshotScanCoverage;
    readonly query: SnapshotQuery;
  };
}

/**
 * Every constraint the search applied, so an empty gallery says what it looked for.
 */
const SnapshotCoverageConstraints = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  return h.ul
    .attr('aria-label', 'What the search looked for')
    .class(styles.drops)
    .children(
      ...Array.map(constraintsOf(options.props.query), (constraint) => {
        return h.li.key(constraint).children(constraint);
      }),
    );
};

/**
 * Why the candidates scanned so far did not pass: each rule that dropped any, with how many it dropped.
 */
const SnapshotCoverageDrops = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  return h.ul
    .attr('aria-label', 'Why candidates were left out')
    .class(styles.drops)
    .children(
      ...Array.map(options.props.coverage.drops, (drop) => {
        return h.li.key(drop.reason).children(`${drop.count} left out: ${drop.reason}`);
      }),
    );
};

/**
 * The relaxations of the query, each a link to the search without that constraint; nothing is relaxed silently.
 */
const SnapshotCoverageRelaxations = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  return h.ul
    .attr('aria-label', 'Widen the search')
    .class(styles.relaxations)
    .children(
      ...Array.map(relaxationsOf(options.props.query), (relaxation) => {
        return h.li.key(relaxation.label).children(
          h.a
            .attr(
              'href',
              StudioRoute.print(
                StudioRoute.Snapshots({
                  search: relaxation.relaxed,
                }),
              ),
            )
            .class(styles.relaxation)
            .children(relaxation.label),
        );
      }),
    );
};

/**
 * What an empty gallery says of its search: that no snapshot passed the filters, every constraint it applied, their
 * drop counts and the explicit relaxations it offers.
 */
export const SnapshotCoverage = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  return h.div.class(styles.coverage).children(h.p.attr('role', 'status').children('No snapshot passed the filters yet.'), SnapshotCoverageConstraints(h, options), SnapshotCoverageDrops(h, options), SnapshotCoverageRelaxations(h, options));
};
