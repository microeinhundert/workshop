import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { resultTitle } from '#src/features/results/model/viewer-image.ts';
import { ResultPageContent, resultPageContentProps } from '#src/pages/results/result-page/result-page-content.ts';
import { resolvedZone, ResultPageEvents, ResultPageMessage, ResultPageModel, ResultPageProps } from '#src/pages/results/result-page/result-page-messages.ts';
import { isRetryable, retryOptions } from '#src/shared/client/retry-options.ts';
import { knownZone, viewerZone } from '#src/shared/client/viewer-zone.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { lookupFailure } from '#src/shared/model/lookup-failure.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Loads the result's details again after its page failed to load them: it does nothing itself, and its run marks the
 * entry of the result's details stale, which refetches it.
 */
export class RetryResult extends Command.Service<RetryResult>()(
  '@microeinhundert/studio-site/pages/results/result-page/result-page/RetryResult',
  retryOptions(GenerationRefSchema, (address) => {
    return [ResultInfo.entry(address)];
  }),
) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * The page of one finished generation without its query layer: the image full screen in the viewer's stage, with its
 * favorite star, its details with the references and lineage, its repeat and its deletion, and the way back to the
 * library. It reads the result's details and derives what it shows from the query on every render, so its Model holds
 * no copy of fetched data. Deleting the image leaves for the library (`RequestedLibrary`); a result it cannot load
 * reports its failure (`FailedLookup`), which the server answers with.
 */
export const ResultPageNoDeps = Html.component({
  events: ResultPageEvents,
  message: ResultPageMessage,
  model: ResultPageModel,
  name: 'ResultPage',
  props: ResultPageProps,
  queries: {
    info: {
      args: ({ props }) => {
        return props.address;
      },
      onChange: () => {
        return ResultPageMessage.ChangedResult();
      },
      query: ResultInfo,
    },
  },
}).make({
  head: ($) => {
    return [
      Head.title(
        $.queries.info.pipe(
          AsyncResult.value,
          Option.match({
            onNone: Function.constant('Image'),
            onSome: (info) => {
              return resultTitle(info, $.model.zone);
            },
          }),
        ),
      ),
    ];
  },
  init: Function.constant({
    zone: Option.none(),
  }),
  subscriptions: () => {
    return [viewerZone(resolvedZone)];
  },
  update: {
    ChangedResult: ($) => {
      return Option.match(lookupFailure($.queries.info), {
        onNone: () => {
          return $.model;
        },
        onSome: (failure) => {
          return $.emit(
            ResultPageEvents.FailedLookup({
              failure,
            }),
          );
        },
      });
    },
    ClickedRetry: ($) => {
      if (!isRetryable($.queries.info)) {
        return $.model;
      }

      return $.run(RetryResult.make($.props.address));
    },
    DeletedImageViewer: ($) => {
      return $.emit(ResultPageEvents.RequestedLibrary());
    },
    ResolvedZone: ($, { zone }) => {
      return $.evolve(knownZone(zone));
    },
  },
  view: (h, model) => {
    return PageShell(h, {
      content: [
        ResultPageContent(h, {
          props: resultPageContentProps(h.queries.info, model.zone),
        }),
      ],
    });
  },
});

/**
 * The result's page, answering its query through the Studio RPC client the entry provides: over HTTP in the browser
 * and in process on the server.
 */
export const ResultPage = ResultPageNoDeps.pipe(Component.provide([ResultInfo.layer, RetryResult.layer]));
