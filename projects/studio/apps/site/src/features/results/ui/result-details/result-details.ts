import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { AlertIcon } from '@microeinhundert/studio-icons/shared/ui/alert.ts';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { isBusy } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { ButtonControl, ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { LoadingRegion, LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { SheetActions } from '@microeinhundert/studio-ui/shared/ui/sheet-actions/sheet-actions.ts';
import { SheetDetails } from '@microeinhundert/studio-ui/shared/ui/sheet-details/sheet-details.ts';
import { SheetHead } from '@microeinhundert/studio-ui/shared/ui/sheet-head/sheet-head.ts';
import { Effect, Function, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { GenerationProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultCredit } from '#src/features/results/ui/result-credit/result-credit.ts';
import { ResultDetailsEvents, ResultDetailsMessage, ResultDetailsProps } from '#src/features/results/ui/result-details/result-details-messages.ts';
import { ResultDetailsPendingActions } from '#src/features/results/ui/result-details/result-details-pending-actions.ts';
import { STAND_IN_DETAILS } from '#src/features/results/ui/result-details/result-details-stand-in.ts';
import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.ts';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.ts';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.ts';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.ts';
import { ResultReferences } from '#src/features/results/ui/result-references/result-references.ts';
import { ResultRepeat, type ResultRepeatProps } from '#src/features/results/ui/result-repeat/result-repeat.ts';
import { causeFailureMessage, LOADING_MESSAGE, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * Loads the details again: it does nothing itself, and its run marks the details' entry stale, which refetches it.
 */
export class RefetchResultInfo extends Command.Service<RefetchResultInfo>()('@microeinhundert/studio-site/features/results/ui/result-details/result-details/RefetchResultInfo', {
  args: GenerationRefSchema,
  invalidates: (address) => {
    return [ResultInfo.entry(address)];
  },
  mode: 'queue',
}) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * Props of {@link ResultDetailsContent}: the details of the image, whether they are the stand-in while they load, and
 * its repeat.
 */
interface ResultDetailsContentProps {
  readonly info: typeof ResultInfoSchema.Type;
  readonly isPlaceholder: boolean;
  readonly repeat: ResultRepeatProps;
}

/**
 * Options of {@link ResultDetailsContent} that {@link ResultDetailsHead} and {@link ResultDetailsSections} take on
 * their own.
 */
interface ResultDetailsContentOptions {
  /**
   * The props of the content.
   */
  readonly props: ResultDetailsContentProps;
}

/**
 * Options of {@link ResultDetailsActions} and {@link ResultDetailsContent}: the press that asks for a repeat, and
 * their `props`.
 */
interface ResultDetailsActionsOptions<Msg> extends ResultDetailsContentOptions {
  readonly onRepeat: Msg;
}

/**
 * Options of {@link ResultDetailsFailure}.
 */
interface ResultDetailsFailureOptions<Msg> {
  /**
   * The press that loads the details again.
   */
  readonly onRetry: Msg;
  /**
   * The failed result.
   */
  readonly props: AsyncResult.Failure<unknown, StreamFailure>;
}

/**
 * Download and repeat side by side; while the details load, a shimmering pill of each action's size.
 */
const ResultDetailsActions = <Msg>(h: Html.H<Msg>, options: ResultDetailsActionsOptions<Msg>) => {
  const { info, isPlaceholder, repeat } = options.props;
  const format = formatName(info.mime);

  if (isPlaceholder) {
    return ResultDetailsPendingActions(h, {
      props: format,
    });
  }

  return SheetActions(h, {
    primary: ButtonLink(h, {
      props: {
        href: info.downloadUrl,
        variant: 'primary',
      },
    })
      .attrs({
        download: '',
        id: 'download',
      })
      .children(DownloadIcon(h), `Download ${format}`),
    secondary: ResultRepeat(h, {
      onRepeat: options.onRepeat,
      props: repeat,
    }),
  });
};

/**
 * The head of the details: their title over the image's format and dimensions at a glance.
 */
const ResultDetailsHead = <Msg>(h: Html.H<Msg>, options: ResultDetailsContentOptions) => {
  const { info, isPlaceholder } = options.props;

  return SheetHead(h, {
    props: 'Details',
    view: [
      LoadingText(h, {
        props: {
          isPlaceholder,
        },
      }).children(`${formatName(info.mime)} · ${formatDimensions(info)}`),
    ],
  });
};

/**
 * The image's prompt with its citations as reference chips, the reference images and the layout boxes.
 */
const ResultDetailsCitations = <Msg>(h: Html.H<Msg>, options: ResultDetailsContentOptions) => {
  const { info, isPlaceholder } = options.props;

  return [
    ResultPrompt(h, {
      props: {
        details: info,
        isPlaceholder,
        label: 'Prompt',
        notes: PROMPT_NOTES,
        scope: undefined,
      },
    }),
    ...ResultReferences(h, {
      props: {
        isPlaceholder,
        references: info.references,
        scope: undefined,
      },
    }),
    ...ResultLayout(h, {
      props: {
        details: info,
        image: info.previewUrl,
        scope: undefined,
      },
    }),
  ];
};

/**
 * The sections below the actions: the image's facts as tiles, the related images, then its prompt and what it cites.
 */
const ResultDetailsSections = <Msg>(h: Html.H<Msg>, options: ResultDetailsContentOptions) => {
  const { info, isPlaceholder } = options.props;

  return [
    ResultFacts(h, {
      props: {
        dimensions: formatDimensions(info),
        format: formatName(info.mime),
        isPlaceholder,
        size: formatSize(info.size),
      },
    }),
    ...ResultLineage(h, {
      props: info.lineage,
    }),
    ...ResultCredit(h, {
      props: info.sceneCredit,
    }),
    ...ResultDetailsCitations(h, options),
  ];
};

/**
 * The details of an image in the column of a sheet's details: its format and size at a glance under their title,
 * download and repeat side by side, then the sections about the image.
 */
const ResultDetailsContent = <Msg>(h: Html.H<Msg>, options: ResultDetailsActionsOptions<Msg>) => {
  return [SheetDetails(h).children(ResultDetailsHead(h, options), ResultDetailsActions(h, options), ...ResultDetailsSections(h, options))];
};

/**
 * Why the details could not load, under an alert icon in a danger-tinted lens, with the button that loads them again.
 * While they load again the failure stays, busy, and a press of the button asks nothing more: every press would restart
 * the fetch in flight.
 */
const ResultDetailsFailure = <Msg>(h: Html.H<Msg>, options: ResultDetailsFailureOptions<Msg>) => {
  const { onRetry, props: info } = options;

  return LoadingRegion(h, {
    props: {
      isLoading: false,
      isWaiting: info.waiting,
      label: LOADING_MESSAGE,
    },
    view: [
      h.div.class(styles.failure).children(
        h.span.class(styles.alert).children(AlertIcon(h)),
        h.p.class(styles.failureTitle).children('Details unavailable'),
        h.output.class(styles.message).children(causeFailureMessage(info.cause)),
        ButtonControl(h, {
          onPress: onRetry,
          props: {
            type: 'button',
            variant: 'secondary',
          },
        })
          .attr('id', 'details-retry')
          .children('Try again'),
      ),
    ],
  });
};

/**
 * The details of one finished image, loaded on demand: drawn from a stand-in while they load, inert and announced as
 * loading, why they could not load with a way to try again, or their content. The details follow the progress of the
 * repeat their owner submitted, and ask their owner to repeat the image.
 */
export const ResultDetailsNoDeps = Html.component({
  events: ResultDetailsEvents,
  message: ResultDetailsMessage,
  model: Schema.Struct({}),
  name: 'ResultDetails',
  props: ResultDetailsProps,
  queries: {
    info: {
      args: ({ props }) => {
        return props.address;
      },
      query: ResultInfo,
    },
    progress: {
      args: ({ props }) => {
        return Option.getOrUndefined(props.repeat.repeated);
      },
      query: GenerationProgress,
    },
  },
}).make({
  init: Function.constant({}),
  update: {
    ClickedRepeat: ($) => {
      if (isBusy($.props.repeat.submission)) {
        return $.model;
      }

      return $.emit(ResultDetailsEvents.RequestedRepeat());
    },
    ClickedRetry: ($) => {
      if ($.queries.info.waiting) {
        return $.model;
      }

      return $.run(RefetchResultInfo.make($.props.address));
    },
  },
  view: (h) => {
    const { info, progress } = h.queries;
    const shown = Placeholder.of(info, STAND_IN_DETAILS);
    const isPlaceholder = Placeholder.isPlaceholder(shown);

    if (AsyncResult.isFailure(info) && isPlaceholder) {
      return ResultDetailsFailure(h, {
        onRetry: ResultDetailsMessage.ClickedRetry(),
        props: info,
      });
    }

    return LoadingRegion(h, {
      props: {
        isLoading: isPlaceholder,
        isWaiting: info.waiting,
        label: LOADING_MESSAGE,
      },
      view: ResultDetailsContent(h, {
        onRepeat: ResultDetailsMessage.ClickedRepeat(),
        props: {
          info: shown.value,
          isPlaceholder,
          repeat: {
            progress: Option.as(h.props.repeat.repeated, progress),
            submission: h.props.repeat.submission,
          },
        },
      }),
    });
  },
});

/**
 * {@link ResultDetailsNoDeps} with the queries and the command it needs.
 */
export const ResultDetails = ResultDetailsNoDeps.pipe(Component.provide([GenerationProgress.layer, RefetchResultInfo.layer, ResultInfo.layer]));
