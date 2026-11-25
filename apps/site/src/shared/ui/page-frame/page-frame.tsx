import { syncedToast, type ToastMessage } from '@studio/ui/lib/toasts.ts';
import { Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import { queryNotice, type StreamFailure } from '#src/shared/model/call-failure.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { StudioToasts } from '#src/shared/ui/studio-toasts/studio-toasts.tsx';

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
 * the head of a page whose head does not depend on the value, the query's result, and the skeleton it shows while
 * the query loads.
 */
interface PageFrameProps<Value> {
  readonly content: (value: Value) => RemixNode;
  readonly empty?: PageEmptyState<Value>;
  readonly heading?: RemixNode;
  readonly result: AsyncResult.AsyncResult<Value, StreamFailure>;
  readonly skeleton?: RemixNode;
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
 * Whether the page shows its skeleton: it has one and its query is loading, with no value and no failure yet.
 */
const showsSkeleton = <Value,>(props: PageFrameProps<Value>) => {
  return props.skeleton !== undefined && Option.isNone(AsyncResult.value(props.result)) && !AsyncResult.isFailure(props.result);
};

/**
 * The skeleton the page shows while its query loads, or nothing.
 */
const skeletonFor = <Value,>(props: PageFrameProps<Value>) => {
  if (!showsSkeleton(props)) {
    return null;
  }

  return props.skeleton;
};

/**
 * The page's content for its query's value, followed by the empty placeholder when the value is empty; its skeleton,
 * if any, while the query loads, and nothing once it failed without a value.
 */
const contentFor = <Value,>(props: PageFrameProps<Value>) => {
  return Option.match(AsyncResult.value(props.result), {
    onNone: () => {
      return skeletonFor(props);
    },
    onSome: (value) => {
      return [props.content(value), placeholderFor(props.empty, value)];
    },
  });
};

/**
 * The toast of a page's notice: a failure, or work under way.
 */
const noticeToast = (notice: PageNotice): ToastMessage => {
  return {
    message: notice.message,
    tone: notice.failed ? 'failure' : 'progress',
  };
};

/**
 * The notice about a page's query, shown as a toast at the top of the screen while there is something to report. A
 * quiet notice is read by screen readers only, from a status region, while a skeleton shows the state to everyone
 * else.
 */
const PageFrameNotice = (
  handle: Handle<{
    readonly notice: Option.Option<PageNotice>;
    readonly quiet?: boolean;
  }>,
) => {
  const showToast = syncedToast(handle);

  return () => {
    const { notice, quiet } = handle.props;

    if (quiet === true) {
      showToast(Option.none());

      return (
        <output class={styles.quiet} id="page-notice">
          {Option.match(notice, {
            onNone: Function.constNull,
            onSome: Struct.get('message'),
          })}
        </output>
      );
    }

    showToast(Option.map(notice, noticeToast));

    return null;
  };
};

/**
 * Props of {@link PageFrameLayout}: the page's content, its head, the notice about its query and whether that notice
 * is for screen readers only.
 */
interface PageFrameLayoutProps {
  readonly children?: RemixNode;
  readonly heading?: RemixNode;
  readonly notice: Option.Option<PageNotice>;
  readonly quiet?: boolean;
}

/**
 * Every Studio page: the main landmark with the page's floating head, the notice about its query and its content,
 * which runs edge to edge beneath the head and the dock, and the page's toasts at the top of the screen. A page
 * without a query renders it directly with no notice.
 */
export const PageFrameLayout = (handle: Handle<PageFrameLayoutProps>) => {
  return () => {
    const { props } = handle;

    return (
      <main class={styles.page} id="main">
        {props.heading}
        <PageFrameNotice notice={props.notice} {...Struct.pick(props, ['quiet'])} />
        {props.children}
        <StudioToasts />
      </main>
    );
  };
};

/**
 * A Studio page that shows a query: the {@link PageFrameLayout} with the notice about the query (why it failed, or
 * that it is loading), its fixed head in every state, its skeleton while the query loads, if it has one, and its
 * content once the query has a value. A failure is
 * reported the same way on every page, above the last known content if there is one.
 */
export const PageFrame = <Value,>(handle: Handle<PageFrameProps<Value>>) => {
  return () => {
    const { props } = handle;

    return (
      <PageFrameLayout heading={props.heading} notice={queryNotice(props.result)} quiet={showsSkeleton(props)}>
        {contentFor(props)}
      </PageFrameLayout>
    );
  };
};
