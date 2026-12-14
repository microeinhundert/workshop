import type { CommonsDetailResponseSchema, CommonsSearchResponseSchema } from '#src/features/commons/model/commons-responses.ts';

/**
 * A file search's answer as the Commons API writes it, as far as the finder reads it.
 */
export type CommonsSearchAnswer = typeof CommonsSearchResponseSchema.Encoded;

/**
 * A file detail's answer as the Commons API writes it, as far as the finder reads it.
 */
export type CommonsDetailAnswer = typeof CommonsDetailResponseSchema.Encoded;

/**
 * A file page of a search's answer.
 */
export type CommonsSearchAnswerPage = NonNullable<CommonsSearchAnswer['query']>['pages'][number];

/**
 * The file page of a detail's answer.
 */
export type CommonsDetailAnswerPage = NonNullable<CommonsDetailAnswer['query']>['pages'][number];

/**
 * The Commons API's answer to a file search that found the pages and does not continue: a stand-in for Commons builds
 * its answers with it, so a field the finder's schema does not know, or knows otherwise, does not compile.
 */
export const commonsSearchAnswer = (pages: readonly CommonsSearchAnswerPage[]): CommonsSearchAnswer => {
  return {
    query: {
      pages,
    },
  };
};

/**
 * The Commons API's answer to the detail request of one file page.
 */
export const commonsDetailAnswer = (page: CommonsDetailAnswerPage): CommonsDetailAnswer => {
  return {
    query: {
      pages: [page],
    },
  };
};
