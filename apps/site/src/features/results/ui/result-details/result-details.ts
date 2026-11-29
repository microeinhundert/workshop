import { Command, Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { AlertIcon } from '@studio/icons/views/alert.ts';
import { DownloadIcon } from '@studio/icons/views/download.ts';
import { isBusy, MutationProgressSchema } from '@studio/ui/lib/mutation-progress.ts';
import { Button, ButtonLink } from '@studio/ui/primitives/button/button.ts';
import { LoadingRegion, LoadingText } from '@studio/ui/primitives/loading/loading.ts';
import { Placeholder } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Array, Effect, Function, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { GenerationProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import { ResultReferenceSchema } from '#src/features/results/model/result-references.ts';
import { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.ts';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.ts';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.ts';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.ts';
import { ResultReferences } from '#src/features/results/ui/result-references/result-references.ts';
import { ResultRepeat, type ResultRepeatProps } from '#src/features/results/ui/result-repeat/result-repeat.ts';
import { causeFailureMessage, LOADING_MESSAGE, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * What the details' owner knows of the image's repeat: whether its submission runs or why it failed, and the
 * submitted repeat, if any, whose progress the details follow.
 */
export const ResultDetailsRepeatSchema = Schema.Struct({
  repeated: Schema.Option(GenerationRefSchema),
  submission: MutationProgressSchema,
});

/**
 * Props of {@link ResultDetails}: the generation they describe and what their owner knows of its repeat, which the
 * owner submits, since a repeat must outlive the panel the details stand in.
 */
export const ResultDetailsProps = Schema.Struct({
  address: GenerationRefSchema,
  repeat: ResultDetailsRepeatSchema,
});

/**
 * What happens in the details: the repeat button or the button that loads the details again was pressed.
 */
export const ResultDetailsMessage = UiSchema.TaggedEnum({
  ClickedRepeat: {},
  ClickedRetry: {},
});

/**
 * What the details tell their owner: the user asked to repeat the image.
 */
export const ResultDetailsEvents = UiSchema.TaggedEnum({
  RequestedRepeat: {},
});

/**
 * Loads the details again: it does nothing itself, and its run marks the details' entry stale, which refetches it.
 */
export class RefetchResultInfo extends Command.Service<RefetchResultInfo>()('@studio/site/features/results/ui/result-details/result-details/RefetchResultInfo', {
  args: GenerationRefSchema,
  invalidates: (address) => {
    return [ResultInfo.entry(address)];
  },
  mode: 'queue',
}) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(() => {
    return Effect.void;
  });
}

/**
 * The stand-in for each reference while the details load: one row of the grid of tiles, the scene, the person and
 * one further reference.
 */
const STAND_IN_REFERENCES = Array.map(ResultReferenceSchema.fields.role.literals, (role, index) => {
  return {
    downloadUrl: '',
    imageNumber: index + 1,
    key: role,
    previewUrl: '',
    role,
    tag: `stand-in-${role}`,
  };
});

/**
 * The details the panel draws while they load: a square PNG with a prompt of typical length and a row of references,
 * held by the type checker to the schema the query answers with.
 */
const STAND_IN_DETAILS = Placeholder.make(ResultInfoSchema, {
  downloadUrl: '',
  draftId: DraftIdSchema.make('stand-in'),
  height: 1024,
  layout: [],
  lineage: [],
  mime: 'image/png',
  previewUrl: '',
  prompt: {
    source: 'submitted',
    text: 'A stand-in prompt of the length a prompt usually has, which keeps the place of the text while it loads.',
  },
  references: STAND_IN_REFERENCES,
  requestId: RequestIdSchema.make('stand-in'),
  size: 2_097_152,
  width: 1024,
});

/**
 * The details of an image as they are drawn: its details, whether they are the stand-in while they load, and its
 * repeat.
 */
interface ResultDetailsContentProps {
  readonly info: typeof ResultInfoSchema.Type;
  readonly isPlaceholder: boolean;
  readonly repeat: ResultRepeatProps;
}

/**
 * Download and repeat side by side; while the details load, a shimmering pill of each action's size.
 */
const ResultDetailsActions = <Msg>(h: Html.H<Msg>, { info, isPlaceholder, repeat }: ResultDetailsContentProps, onRepeat: Msg) => {
  const format = formatName(info.mime);

  if (isPlaceholder) {
    return h.div.class(styles.actions).children(
      Array.map([`Download ${format}`, 'Repeat'], (label) => {
        return LoadingText(h, {
          props: {
            isPlaceholder,
          },
        })
          .class(styles.pendingAction)
          .children(label);
      }),
    );
  }

  return h.div.class(styles.actions).children(
    ButtonLink(h, {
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
    ResultRepeat(h, repeat, onRepeat),
  );
};

/**
 * The head of the details: their title over the image's format and dimensions at a glance.
 */
const ResultDetailsHead = <Msg>(h: Html.H<Msg>, { info, isPlaceholder }: ResultDetailsContentProps) => {
  return h.header.class(styles.head).children(
    h.h2.class(styles.title).children('Details'),
    h.p.class(styles.subtitle).children(
      LoadingText(h, {
        props: {
          isPlaceholder,
        },
      }).children(`${formatName(info.mime)} · ${formatDimensions(info)}`),
    ),
  );
};

/**
 * The sections below the actions: the image's facts as tiles, the related images, its prompt with its citations as
 * reference chips, the reference images and the layout boxes.
 */
const ResultDetailsSections = <Msg>(h: Html.H<Msg>, { info, isPlaceholder }: ResultDetailsContentProps) => {
  return [
    ResultFacts(h, {
      dimensions: formatDimensions(info),
      format: formatName(info.mime),
      isPlaceholder,
      size: formatSize(info.size),
    }),
    ...ResultLineage(h, info.lineage),
    ResultPrompt(h, {
      details: info,
      isPlaceholder,
      label: 'Prompt',
      notes: PROMPT_NOTES,
      scope: undefined,
    }),
    ...ResultReferences(h, {
      isPlaceholder,
      references: info.references,
      scope: undefined,
    }),
    ...ResultLayout(h, {
      details: info,
      image: info.previewUrl,
      scope: undefined,
    }),
  ];
};

/**
 * The details of an image: its format and size at a glance under their title, download and repeat side by side, then
 * the sections about the image.
 */
const ResultDetailsContent = <Msg>(h: Html.H<Msg>, props: ResultDetailsContentProps, onRepeat: Msg) => {
  return [ResultDetailsHead(h, props), ResultDetailsActions(h, props, onRepeat), ...ResultDetailsSections(h, props)];
};

/**
 * Why the details could not load, under an alert icon in a danger-tinted lens, with the button that loads them again.
 * While they load again the failure stays, busy, and a press of the button asks nothing more: every press would restart
 * the fetch in flight.
 */
const ResultDetailsFailure = <Msg>(h: Html.H<Msg>, info: AsyncResult.Failure<unknown, StreamFailure>, onRetry: Msg) => {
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
        Button(h, {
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
      return ResultDetailsFailure(h, info, ResultDetailsMessage.ClickedRetry());
    }

    return LoadingRegion(h, {
      props: {
        isLoading: isPlaceholder,
        isWaiting: info.waiting,
        label: LOADING_MESSAGE,
      },
      view: ResultDetailsContent(
        h,
        {
          info: shown.value,
          isPlaceholder,
          repeat: {
            progress: Option.as(h.props.repeat.repeated, progress),
            submission: h.props.repeat.submission,
          },
        },
        ResultDetailsMessage.ClickedRepeat(),
      ),
    }).class(styles.content);
  },
});

/**
 * {@link ResultDetailsNoDeps} with the queries and the command it needs.
 */
export const ResultDetails = ResultDetailsNoDeps.pipe(Component.provide([GenerationProgress.layer, RefetchResultInfo.layer, ResultInfo.layer]));
