import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { RepeatIcon } from '@microeinhundert/studio-icons/shared/ui/repeat.ts';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { IconButton } from '@microeinhundert/studio-ui/shared/ui/icon-button/icon-button.ts';
import { LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Array, type DateTime, type Option } from 'effect';

import { groupDay, groupSummary } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupStatus } from '#src/features/generations/ui/group-status/group-status.ts';
import { groupCoverImages } from '#src/features/results/model/group-cover.ts';
import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.ts';
import { groupsPageHref } from '#src/shared/ui/listing-pages.ts';
import { PageHeaderBack } from '#src/shared/ui/page-header/page-header.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * Props of {@link GroupHero}: the group, whether it is the page's stand-in, and whether its status is followed, during
 * which "Refresh status" is off, and the viewer's zone the day it was made is told in (UTC while that is not known).
 */
export interface GroupHeroProps {
  readonly group: typeof GroupStateSchema.Type;
  readonly isPlaceholder: boolean;
  readonly isRefreshing: boolean;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * Options of {@link GroupHero}: the addition its page mounts among its controls, if the group takes one, and the
 * messages of "Delete group" and "Refresh status".
 */
export interface GroupHeroOptions<Msg, Addition extends View.Children<Msg>> {
  readonly addition: Addition;
  readonly onDelete: Msg;
  readonly onRefresh: Msg;
  readonly props: GroupHeroProps;
}

/**
 * The "Refresh status" button (`#refresh`), none while the group's status is followed by itself.
 */
const GroupHeroRefresh = <Msg, Addition extends View.Children<Msg>>(h: Html.H<Msg>, options: GroupHeroOptions<Msg, Addition>) => {
  if (options.props.isRefreshing) {
    return [];
  }

  return [
    IconButton(h, {
      onPress: options.onRefresh,
      props: {
        label: 'Refresh status',
        type: 'button',
      },
    })
      .id('refresh')
      .children(RepeatIcon(h)),
  ];
};

/**
 * The controls of the hero: the addition, "Delete group" (`#delete-group`) and "Refresh status" (`#refresh`).
 */
const GroupHeroControls = <Msg, Addition extends View.Children<Msg>>(h: Html.H<Msg>, options: GroupHeroOptions<Msg, Addition>) => {
  return h.div.class(styles.controls).children(
    options.addition,
    IconButton(h, {
      onPress: options.onDelete,
      props: {
        label: 'Delete group',
        tone: 'danger',
        type: 'button',
      },
    })
      .id('delete-group')
      .children(TrashIcon(h)),
    ...GroupHeroRefresh(h, options),
  );
};

/**
 * The bar over the hero: back to the groups, then its controls.
 */
const GroupHeroBar = <Msg, Addition extends View.Children<Msg>>(h: Html.H<Msg>, options: GroupHeroOptions<Msg, Addition>) => {
  return h.div.class(styles.bar).children(
    PageHeaderBack(h, {
      props: {
        href: groupsPageHref(),
      },
    }),
    GroupHeroControls(h, options),
  );
};

/**
 * Options of {@link GroupHeroHeading}.
 */
interface GroupHeroHeadingOptions {
  /**
   * The props of the hero.
   */
  readonly props: GroupHeroProps;
}

/**
 * The group's title, the day it was made, its summary (`#group-summary`) and its status, shimmering while the group is
 * the page's stand-in.
 */
const GroupHeroHeading = <Msg>(h: Html.H<Msg>, options: GroupHeroHeadingOptions) => {
  const { group, isPlaceholder, zone } = options.props;

  const leaf = {
    props: {
      isPlaceholder,
    },
  };

  return h.div.class(styles.heading).children(
    h.h1.children(LoadingText(h, leaf).children(groupDay(group, zone))),
    h.p
      .id('group-summary')
      .class(styles.summary)
      .children(LoadingText(h, leaf).children(groupSummary(group))),
    GroupStatus(h, {
      props: group,
    }),
  );
};

/**
 * The head of a group's page: up to four of its images laid behind it, the bar of its controls and its heading. Its
 * stage takes the cover's height (`data-covered`) once an image is ready, and while the group is the page's stand-in,
 * so the cover of a loaded group moves nothing. A presentational view: its page holds the group and runs what its
 * controls ask for.
 */
export const GroupHero = <Msg, Addition extends View.Children<Msg>>(h: Html.H<Msg>, options: GroupHeroOptions<Msg, Addition>) => {
  const images = groupCoverImages(options.props.group);
  const isCovered = options.props.isPlaceholder || Array.isReadonlyArrayNonEmpty(images);

  return h.header.class(styles.hero).children(
    h.div
      .class(styles.stage)
      .attr('data-covered', isCovered ? 'true' : undefined)
      .children(
        h.div.class(styles.backdrop).children(
          GroupCover(h, {
            props: {
              images,
            },
          }),
        ),
        PageInset(h, PAGE_INSET.column).children(
          h.div.class(styles.frame).children(
            GroupHeroBar(h, options),
            GroupHeroHeading(h, {
              props: options.props,
            }),
          ),
        ),
      ),
  );
};
