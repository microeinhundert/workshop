import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { ResultPageContent, resultPageContentProps } from '#src/features/results/ui/result-page/result-page-content.ts';
import { ResultPageEvents, ResultPageMessage, ResultPageModel, ResultPageProps } from '#src/features/results/ui/result-page/result-page-messages.ts';
import { studioFailureTag } from '#src/shared/model/lookup-failure.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * The page of one finished generation without its query layer: the image full screen in the viewer's stage, with its
 * favorite star, its details with the references and lineage, its repeat and its deletion, and the way back to the
 * library. It reads the result's details and derives what it shows from the query on every render, so its Model holds
 * no copy of fetched data. Deleting the image leaves for the library (`RequestedLibrary`); a result it cannot load
 * reports its failure (`FailedLookupResult`), which the server answers with.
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
  head: () => {
    return [Head.title('Image')];
  },
  init: () => {
    return {};
  },
  update: {
    ChangedResult: ($) => {
      const { info } = $.queries;

      if (!AsyncResult.isFailure(info) || !Predicate.isTagged(resultPageContentProps(info), 'Failed')) {
        return $.model;
      }

      return $.emit(
        ResultPageEvents.FailedLookupResult({
          failure: studioFailureTag(info.cause),
        }),
      );
    },
    DeletedImage: ($) => {
      return $.emit(ResultPageEvents.RequestedLibrary());
    },
  },
  view: (h) => {
    return PageShell(h, {
      content: [ResultPageContent(h, resultPageContentProps(h.queries.info))],
    });
  },
});

/**
 * The result's page, answering its query through the Studio RPC client the entry provides: over HTTP in the browser
 * and in process on the server.
 */
export const ResultPage = ResultPageNoDeps.pipe(Component.provide([ResultInfo.layer]));
