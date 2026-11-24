import { classNames } from '@studio/ui/lib/class-names.ts';
import { Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import { queryNotice, type StreamFailure } from '#src/shared/model/call-failure.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';

import styles from '#src/shared/ui/page-frame/page-frame.module.css';

/**
 * What a page shows after its content while its result holds nothing to show: the placeholder, and when the result
 * is empty.
 */
interface PageEmptyState<Value> {
  readonly placeholder: RemixNode;
  readonly when: (value: Value) => boolean;
}

/**
 * Props of {@link PageFrame}: the page's content for its query's value, what it shows while that value is empty,
 * the head of a page whose head does not depend on the value, and the query's result.
 */
interface PageFrameProps<Value> {
  readonly content: (value: Value) => RemixNode;
  readonly empty?: PageEmptyState<Value>;
  readonly heading?: RemixNode;
  readonly result: AsyncResult.AsyncResult<Value, StreamFailure>;
}

/**
 * The placeholder a page shows after its content when the value is empty, or nothing.
 */
const placeholderFor = <Value,>(empty: PageEmptyState<Value> | undefined, value: Value) => {
  return Option.fromUndefinedOr(empty).pipe(
    Option.filter((state) => {
      return state.when(value);
    }),
    Option.map(Struct.get('placeholder')),
    Option.getOrNull,
  );
};

/**
 * The page's content for its query's value, followed by the empty placeholder when the value is empty; nothing
 * while the query has no value.
 */
const contentFor = <Value,>(props: PageFrameProps<Value>) => {
  return Option.match(AsyncResult.value(props.result), {
    onNone: Function.constNull,
    onSome: (value) => {
      return [props.content(value), placeholderFor(props.empty, value)];
    },
  });
};

/**
 * The live notice about a page's query, floating as a glass pill under the page's head and hidden while there is
 * nothing to report. The status region stays rendered while empty, so screen readers announce the text that later
 * appears in it.
 */
export const PageFrameNotice = (
  handle: Handle<{
    readonly notice: Option.Option<PageNotice>;
  }>,
) => {
  return () => {
    const { notice } = handle.props;
    const isFailure = Option.exists(notice, Struct.get('failed'));

    return (
      <output
        class={classNames(styles.notice, {
          [styles.failed]: isFailure,
        })}
        id="page-notice"
      >
        {Option.match(notice, {
          onNone: Function.constNull,
          onSome: Struct.get('message'),
        })}
      </output>
    );
  };
};

/**
 * Props of {@link PageFrameLayout}: the page's content, its head and the notice about its query.
 */
interface PageFrameLayoutProps {
  readonly children?: RemixNode;
  readonly heading?: RemixNode;
  readonly notice: Option.Option<PageNotice>;
}

/**
 * Every Studio page: the main landmark with the page's floating head, the notice about its query and its content,
 * which runs edge to edge beneath the head and the dock. A page without a query renders it directly with no notice.
 */
export const PageFrameLayout = (handle: Handle<PageFrameLayoutProps>) => {
  return () => {
    const { props } = handle;

    return (
      <main class={styles.page} id="main">
        {props.heading}
        <PageFrameNotice notice={props.notice} />
        {props.children}
      </main>
    );
  };
};

/**
 * A Studio page that shows a query: the {@link PageFrameLayout} with the notice about the query (why it failed, or
 * that it is loading), its fixed head in every state, and its content once the query has a value. A failure is
 * reported the same way on every page, above the last known content if there is one.
 */
export const PageFrame = <Value,>(handle: Handle<PageFrameProps<Value>>) => {
  return () => {
    const { props } = handle;

    return (
      <PageFrameLayout heading={props.heading} notice={queryNotice(props.result)}>
        {contentFor(props)}
      </PageFrameLayout>
    );
  };
};
