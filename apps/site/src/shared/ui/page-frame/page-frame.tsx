import { PrivacyDot } from '@studio/ui/components/privacy-dot/privacy-dot.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { Data, Function, Match, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import { queryNotice, type StreamFailure } from '#src/shared/model/call-failure.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/shared/ui/page-frame/page-frame.module.css';

/**
 * How wide a page's content column grows: the full library width, or the narrower connection and detail columns.
 */
type PageWidth = 'connection' | 'detail' | 'library';

/**
 * The line above a page's content: the Studio section the page belongs to, or the link back to the generations a
 * detail page was opened from, and who can see the page.
 */
export type PageTopline = Data.TaggedEnum<{
  readonly Back: {
    readonly privacy: string;
  };
  readonly Section: {
    readonly privacy: string;
    readonly section: string;
  };
}>;

/**
 * Constructors and matchers of the {@link PageTopline} variants.
 */
export const PAGE_TOPLINE = Data.taggedEnum<PageTopline>();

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
 * the heading of a page whose heading does not depend on the value, the query's result, the page's top line and its
 * width.
 */
interface PageFrameProps<Value> {
  readonly content: (value: Value) => RemixNode;
  readonly empty?: PageEmptyState<Value>;
  readonly heading?: RemixNode;
  readonly result: AsyncResult.AsyncResult<Value, StreamFailure>;
  readonly topline: PageTopline;
  readonly width: PageWidth;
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
 * The class that narrows a page's column to its width; the library's full width needs none.
 */
const widthClass = (width: PageWidth) => {
  return Match.value(width).pipe(
    Match.when('library', Function.constUndefined),
    Match.orElse((narrow) => {
      return styles[narrow];
    }),
  );
};

/**
 * Props of {@link PageFrameTopline}: the line's variant, and whether it sits closer to the content, as on detail
 * pages.
 */
interface PageFrameToplineProps {
  readonly compact: boolean;
  readonly topline: PageTopline;
}

/**
 * The line above a page's content: where the page sits on the left, its privacy on the right.
 */
export const PageFrameTopline = (handle: Handle<PageFrameToplineProps>) => {
  return () => {
    const { compact, topline } = handle.props;

    return (
      <div
        class={classNames(styles.topline, {
          [styles.compact]: compact,
        })}
      >
        {Match.valueTags(topline, {
          Back: () => {
            return (
              <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
                <span aria-hidden="true">←</span> Back to generations
              </a>
            );
          },
          Section: ({ section }) => {
            return <span>Studio / {section}</span>;
          },
        })}
        <span class={styles.privacy}>
          <PrivacyDot />
          {topline.privacy}
        </span>
      </div>
    );
  };
};

/**
 * The live notice about a page's query, empty while there is nothing to report. The status region stays rendered
 * while empty, so screen readers announce the text that later appears in it.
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
 * The footer linking back to the generations collection.
 */
export const PageFrameFooter = () => {
  return () => {
    return (
      <footer class={styles.footer}>
        <span>FLUX Person Compose Studio</span>
        <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Back to your collection ↑
        </a>
      </footer>
    );
  };
};

/**
 * Props of {@link PageFrameLayout}: the page's content, its fixed heading, the notice about its query, its top line
 * and its width.
 */
interface PageFrameLayoutProps {
  readonly children?: RemixNode;
  readonly heading?: RemixNode;
  readonly notice: Option.Option<PageNotice>;
  readonly topline: PageTopline;
  readonly width: PageWidth;
}

/**
 * Every Studio page: the main landmark beside the sidebar with the page's column, its top line, the notice about
 * its query, its fixed heading, its content and the footer. A page without a query renders it directly with no
 * notice.
 */
export const PageFrameLayout = (handle: Handle<PageFrameLayoutProps>) => {
  return () => {
    const { props } = handle;

    return (
      <main class={styles.workspace} id="main">
        <div class={classNames(styles.page, widthClass(props.width))}>
          <PageFrameTopline compact={props.width === 'detail'} topline={props.topline} />
          <PageFrameNotice notice={props.notice} />
          {props.heading}
          {props.children}
          <PageFrameFooter />
        </div>
      </main>
    );
  };
};

/**
 * A Studio page that shows a query: the {@link PageFrameLayout} with the notice about the query (why it failed, or
 * that it is loading), its fixed heading in every state, and its content once the query has a value. A failure is
 * reported the same way on every page, above the last known content if there is one.
 */
export const PageFrame = <Value,>(handle: Handle<PageFrameProps<Value>>) => {
  return () => {
    const { props } = handle;

    return (
      <PageFrameLayout heading={props.heading} notice={queryNotice(props.result)} topline={props.topline} width={props.width}>
        {contentFor(props)}
      </PageFrameLayout>
    );
  };
};
