import type { Html } from '@effect/ui/html';

import { openerOf, type ViewerPlace } from '#src/features/results/model/viewer-place.ts';
import { imageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { GroupPageContent, type GroupPageContentProps } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageDeletion } from '#src/pages/groups/group-page/group-page-deletion.ts';
import { GroupPageMessage, type GroupPageModel, openedAt } from '#src/pages/groups/group-page/group-page-messages.ts';
import { contentOf, type GroupPageQueries } from '#src/pages/groups/group-page/group-page-queries.ts';
import { GroupPageViewer } from '#src/pages/groups/group-page/group-page-viewer.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Props of {@link GroupPageBody}: the page's Model, the place of its viewer and the results of its queries.
 */
export interface GroupPageBodyProps {
  readonly model: typeof GroupPageModel.Type;
  readonly place: ViewerPlace;
  readonly queries: GroupPageQueries;
}

/**
 * Options of {@link GroupPageBody}: its `props`.
 */
export interface GroupPageBodyOptions {
  readonly props: GroupPageBodyProps;
}

/**
 * Props of {@link GroupPageBodyContent}: the content of the page and the place of its viewer, with the Model, whose
 * opener the content's grid keeps drawn.
 */
interface GroupPageBodyContentProps {
  readonly content: GroupPageContentProps;
  readonly model: typeof GroupPageModel.Type;
  readonly place: ViewerPlace;
}

/**
 * Options of {@link GroupPageBodyContent}: its `props`.
 */
interface GroupPageBodyContentOptions {
  readonly props: GroupPageBodyContentProps;
}

/**
 * The content of the group's page, whose grid keeps the tile of the viewer's opener drawn.
 */
const GroupPageBodyContent = (h: Html.H<typeof GroupPageMessage.Type>, options: GroupPageBodyContentOptions) => {
  const { content, model, place } = options.props;

  return GroupPageContent(h, {
    onAdded: GroupPageMessage.AddedImages(),
    onDelete: GroupPageMessage.ClickedDeleteGroup(),
    onOpen: openedAt,
    onRefresh: GroupPageMessage.ClickedRefresh(),
    props: {
      content,
      state: imageGridState('none', openerOf(model, place)),
    },
  });
};

/**
 * The group's page in its shell: the content, the viewer over it and the delete dialog.
 */
export const GroupPageBody = (h: Html.H<typeof GroupPageMessage.Type>, options: GroupPageBodyOptions) => {
  const { model, place, queries } = options.props;
  const content = contentOf(queries);

  return PageShell(h, {
    content: [
      GroupPageBodyContent(h, {
        props: {
          content,
          model,
          place,
        },
      }),
      GroupPageViewer(h, {
        props: {
          content,
          place,
        },
      }),
      ...GroupPageDeletion(h, {
        props: {
          content,
          deletion: {
            isDeleting: model.isDeleting,
            progress: model.deletionProgress,
          },
        },
      }),
    ],
  });
};
