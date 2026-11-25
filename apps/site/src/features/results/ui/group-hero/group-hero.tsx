import { Button } from '@studio/ui/components/button/button.tsx';
import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { groupSummary } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { captionOf } from '#src/features/generations/model/prompt-caption.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { IMAGE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PageTopbarBack } from '#src/shared/ui/page-topbar/page-topbar.tsx';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * Props of {@link GroupHero}: the group it introduces.
 */
interface GroupHeroProps {
  readonly group: typeof GroupStateSchema.Type;
}

/**
 * The head of a group's page, lit by a blurred copy of the group's cover that fades into the page: the way back to
 * the groups, the group's caption and summary, and deleting the whole group.
 */
export const GroupHero = (handle: Handle<GroupHeroProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return groupDeletion(handle.props.group);
  });

  return () => {
    const { group } = handle.props;

    return (
      <header class={styles.hero}>
        {Option.match(Option.fromUndefinedOr(group.imageUrl), {
          onNone: Function.constNull,
          onSome: (url) => {
            return <PreviewImage alt="" class={styles.backdrop} fallback="blank" sizes={IMAGE_TILE_SIZES} src={url} view="tile" />;
          },
        })}
        <div class={styles.bar}>
          <PageTopbarBack href={studioRoutes.pages.groups.href()} />
          <Button id="delete-group" mix={requestDeletion} type="button" variant="secondary">
            Delete group
          </Button>
        </div>
        <Eyebrow text="Group" />
        <h1>{captionOf(group.promptDetails.text)}</h1>
        <p class={styles.summary} id="group-summary">
          {groupSummary(group)}
        </p>
      </header>
    );
  };
};
