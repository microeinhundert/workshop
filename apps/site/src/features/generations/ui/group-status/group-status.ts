import type { Html } from '@effect/ui/html';
import { Spinner } from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.ts';
import { Function, Option } from 'effect';

import { groupNotice, isGenerating } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

import styles from '#src/features/generations/ui/group-status/group-status.module.css';

/**
 * Options of {@link GroupStatus} and its bar: the group, as their `props`.
 */
export interface GroupStatusOptions {
  readonly props: typeof GroupStateSchema.Type;
}

/**
 * The bar of a generating group: how many of its images are ready, out of all of them; nothing once it settled.
 */
const GroupStatusBar = <Msg>(h: Html.H<Msg>, options: GroupStatusOptions) => {
  const group = options.props;

  if (!isGenerating(group)) {
    return [];
  }

  return [
    h.progress
      .attrs({
        'aria-label': 'Images ready',
        max: `${group.count}`,
        value: `${group.counts.ready}`,
      })
      .class(styles.bar),
  ];
};

/**
 * A group's progress (`section` named "Group progress"): a spinner while it generates beside its notice (`#notice`), a
 * live region that announces how many images are ready, what went wrong or that it has no images, and the bar of the
 * images ready under them while it generates. A presentational view of the group it is given.
 */
export const GroupStatus = <Msg>(h: Html.H<Msg>, options: GroupStatusOptions) => {
  const group = options.props;
  const spinner = isGenerating(group) ? [Spinner(h)] : [];

  return h.section
    .attr('aria-label', 'Group progress')
    .class(styles.status)
    .children(
      h.div.class(styles.line).children(
        ...spinner,
        h.output
          .id('notice')
          .class(styles.notice)
          .children(Option.getOrElse(groupNotice(group), Function.constant(''))),
      ),
      ...GroupStatusBar(h, options),
    );
};
