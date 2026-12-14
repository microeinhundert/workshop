import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@microeinhundert/studio-ui';
import { Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { PageFailureCause } from '#src/shared/ui/page-failure/page-failure-cause.ts';

/**
 * Options of {@link ResultRegion}.
 */
export interface ResultRegionOptions<Msg, Value, Content extends View.Children<Msg>> {
  /**
   * The message a press on "Try again" sends when the query failed before it held a value.
   */
  readonly onRetry: Msg;
  /**
   * The label the region announces while it loads, and the query's result.
   */
  readonly props: {
    readonly label: string;
    readonly result: AsyncResult.AsyncResult<Value, StreamFailure>;
  };
  /**
   * The content drawn from the value the query holds.
   */
  readonly view: (value: Value) => Content;
}

/**
 * A listing without stand-ins, drawn from its query's result: the page's failure when the query failed before it held
 * a value; otherwise a loading region that is empty and announces its label until the query holds a value, and then
 * shows the content of that value, live, also while a refetch waits and after a refetch failed.
 */
export const ResultRegion = <Msg, Value, Content extends View.Children<Msg>>(h: Html.H<Msg>, options: ResultRegionOptions<Msg, Value, Content>) => {
  const { label, result } = options.props;
  const held = AsyncResult.value(result);

  if (AsyncResult.isFailure(result) && Option.isNone(held)) {
    return PageFailureCause(h, {
      onRetry: options.onRetry,
      props: result,
    });
  }

  return LoadingRegion(h, {
    props: {
      isLoading: Option.isNone(held),
      isWaiting: result.waiting,
      label,
    },
    view: Option.match(held, {
      onNone: Function.constant([]),
      onSome: options.view,
    }),
  });
};
