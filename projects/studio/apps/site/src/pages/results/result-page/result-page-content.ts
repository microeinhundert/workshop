import type { Html } from '@effect/ui/html';
import { Placeholder, type Shown } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Data, type DateTime, Function, type Option, Result } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { infoImageIn, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { ResultPageMessage } from '#src/pages/results/result-page/result-page-messages.ts';
import { STAND_IN_IMAGE } from '#src/pages/results/result-page/result-page-stand-in.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { PageFailure, type PageFailureProps } from '#src/shared/ui/page-failure/page-failure.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { requireShownResult } from '#src/shared/ui/shown-result.ts';

/**
 * What the result's page shows: the failure's copy when its query failed before it held the result, and otherwise
 * the result's image, or its stand-in while it loads, with whether it is fetched again.
 */
export type ResultPageContentProps = Data.TaggedEnum<{
  readonly Failed: {
    readonly message: string;
  };
  readonly Shown: {
    readonly isWaiting: boolean;
    readonly shown: Shown<ViewerImage>;
  };
}>;

/**
 * The constructors and matcher of {@link ResultPageContentProps}.
 */
const RESULT_PAGE_CONTENT = Data.taggedEnum<ResultPageContentProps>();

/**
 * The page's props for its query of the result, its image named in the viewer's zone, or in UTC while that is not
 * known. A refetch that fails keeps the result held, so only a query that never held one shows its failure.
 */
export const resultPageContentProps = (info: AsyncResult.AsyncResult<typeof ResultInfoSchema.Type, CallFailure>, zone: Option.Option<DateTime.TimeZone>): ResultPageContentProps => {
  return Result.match(requireShownResult(AsyncResult.map(info, infoImageIn(zone)), STAND_IN_IMAGE), {
    onFailure: (message) => {
      return RESULT_PAGE_CONTENT.Failed({
        message,
      });
    },
    onSuccess: (shown) => {
      return RESULT_PAGE_CONTENT.Shown({
        isWaiting: info.waiting,
        shown,
      });
    },
  });
};

/**
 * Options of {@link ResultPageContent}.
 */
export interface ResultPageContentOptions {
  /**
   * The props of {@link ResultPageContent}.
   */
  readonly props: ResultPageContentProps;
}

/**
 * Options of {@link ResultPageContentFailed}.
 */
interface ResultPageContentFailedOptions {
  /**
   * The props of {@link ResultPageContentFailed}.
   */
  readonly props: PageFailureProps;
}

/**
 * The content of a result's page whose query failed: the failure state in the page's inset, whose "Try again" asks the
 * page to load the result again.
 */
const ResultPageContentFailed = (h: Html.H<typeof ResultPageMessage.Type>, options: ResultPageContentFailedOptions) => {
  return PageInset(h, PAGE_INSET.full).children(
    PageFailure(h, {
      onRetry: ResultPageMessage.ClickedRetry(),
      props: options.props,
    }),
  );
};

/**
 * The content of a result's page: a presentational view of {@link ResultPageContentProps}, which holds no query of
 * its own. The image fills the page in the viewer's stage, led by the way back to the library, with its favorite
 * star, details and deletion, whose saves the viewer owns; the stand-in draws the stage loading, and a failure shows
 * its copy as an alert.
 */
export const ResultPageContent = (h: Html.H<typeof ResultPageMessage.Type>, options: ResultPageContentOptions) => {
  return RESULT_PAGE_CONTENT.$match(options.props, {
    Failed: (failed) => {
      return ResultPageContentFailed(h, {
        props: failed,
      });
    },
    Shown: ({ isWaiting, shown }) => {
      return LibraryViewer(h, {
        onEmit: {
          Closed: Function.constUndefined,
          DeletedImage: () => {
            return ResultPageMessage.DeletedImageViewer();
          },
          RequestedClose: Function.constUndefined,
          Showed: Function.constUndefined,
        },
        props: {
          back: StudioRoute.print(StudioRoute.Library()),
          images: [shown.value],
          isPlaceholder: Placeholder.isPlaceholder(shown),
          isWaiting,
          open: true,
          shown: 0,
        },
      });
    },
  });
};
