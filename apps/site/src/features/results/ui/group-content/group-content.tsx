import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupToolbar } from '#src/features/generations/ui/group-toolbar/group-toolbar.tsx';
import { groupImages } from '#src/features/results/model/group-images.ts';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.tsx';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.tsx';
import { PromptCard } from '#src/shared/ui/prompt-card/prompt-card.tsx';

import styles from '#src/features/results/ui/group-content/group-content.module.css';

/**
 * Props of {@link GroupContent}: the group it shows, whether its status is being refreshed, and what refreshing it
 * does.
 */
interface GroupContentProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * A loaded group: its hero, its progress with adding more images, its shared prompt, and its images in a grid that
 * opens the viewer.
 */
export const GroupContent = (handle: Handle<GroupContentProps>) => {
  return () => {
    const { busy, group, onRefresh } = handle.props;

    return (
      <>
        <GroupHero group={group} />
        <ImageGrid byDay={false} images={groupImages(group)} />
        <div class={styles.panels}>
          <GroupToolbar busy={busy} group={group} onRefresh={onRefresh} />
          <PromptCard label="Shared prompt" note="Every image of this group uses this prompt, its references and its resolution." text={group.promptDetails.text} textId="group-prompt" />
        </div>
      </>
    );
  };
};
