import type { Html } from '@effect/ui/html';
import { Array, Option } from 'effect';

import { constraintsOf, relaxationsOf } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { captureDateNotes, issueLabel } from '#src/features/snapshots/model/snapshot-provider-notes.ts';
import type { SnapshotCoverage as Coverage } from '#src/features/snapshots/model/snapshot-scan.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-coverage/snapshot-coverage.module.css';

/**
 * Options of {@link SnapshotCoverage}: what the search scanned, whether nothing passed, and the query it ran, as its
 * `props`.
 */
export interface SnapshotCoverageOptions {
  readonly props: {
    readonly coverage: Coverage;
    readonly isEmpty: boolean;
    readonly query: SnapshotQuery;
  };
}

/**
 * The warning that the request budget, not the provider, ended the scan, so more snapshots may match further on.
 */
const SnapshotCoverageBudget = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  const { coverage } = options.props;

  return Option.toArray(
    Option.liftPredicate(h.p.children(`Filters may limit coverage: ${coverage.candidates} candidates checked in ${coverage.requests} requests, and more may match further on.`), () => {
      return coverage.isBudgetSpent;
    }),
  );
};

/**
 * The providers of the last page that could not answer, each by its own message, so the other providers' snapshots stay
 * on the page.
 */
const SnapshotCoverageIssues = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  const { issues } = options.props.coverage;

  return Option.toArray(
    Option.liftPredicate(
      h.ul
        .attr('aria-label', 'Providers that could not answer')
        .class(styles.drops)
        .children(
          ...Array.map(issues, (issue) => {
            return h.li.key(issue.provider).children(issueLabel(issue));
          }),
        ),
      () => {
        return Array.isReadonlyArrayNonEmpty(issues);
      },
    ),
  );
};

/**
 * A note for each provider of the last page that states no capture date.
 */
const SnapshotCoverageNotes = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  return Array.map(captureDateNotes(options.props.coverage.providers), (note) => {
    return h.p.key(note).children(note);
  });
};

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
 * What the gallery's search scanned: how each provider answered, a warning when its request budget may have left matches unchecked and, when no
 * snapshot passed, every constraint it applied, their drop counts and the explicit relaxations it offers.
 */
export const SnapshotCoverage = <Msg>(h: Html.H<Msg>, options: SnapshotCoverageOptions) => {
  const empty = options.props.isEmpty ? [h.p.attr('role', 'status').children('No snapshot passed the filters yet.'), SnapshotCoverageConstraints(h, options), SnapshotCoverageDrops(h, options), SnapshotCoverageRelaxations(h, options)] : [];

  return h.div.class(styles.coverage).children(...SnapshotCoverageIssues(h, options), ...SnapshotCoverageNotes(h, options), ...empty, ...SnapshotCoverageBudget(h, options));
};
