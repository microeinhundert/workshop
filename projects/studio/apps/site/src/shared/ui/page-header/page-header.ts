import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { ChevronLeftIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-left.ts';
import { IconButtonLink } from '@microeinhundert/studio-ui/shared/ui/icon-button/icon-button.ts';
import { Predicate } from 'effect';

import styles from '#src/shared/ui/page-header/page-header.module.css';

/**
 * Props of {@link PageHeader}: the page's title and the short line under it that says what the page is for, on a page
 * opened from another one where its back button leads, and whether the head sticks in the page's flow.
 */
export interface PageHeaderProps {
  readonly back?: string;
  readonly sticky?: boolean;
  readonly subline?: string;
  readonly title: string;
}

/**
 * Props of {@link PageHeaderBack}: the page it leads back to.
 */
export interface PageHeaderBackProps {
  readonly href: string;
}

/**
 * Options of {@link PageHeaderBack}.
 */
export interface PageHeaderBackOptions {
  /**
   * The props of {@link PageHeaderBack}.
   */
  readonly props: PageHeaderBackProps;
}

/**
 * The round glass button that leads back to the page this one was opened from, `href`.
 */
export const PageHeaderBack = <Msg>(h: Html.H<Msg>, options: PageHeaderBackOptions) => {
  return IconButtonLink(h, {
    props: {
      href: options.props.href,
      label: 'Back',
    },
  })
    .class(styles.back)
    .children(ChevronLeftIcon(h));
};

/**
 * Options of {@link backOf}: the props of the head it leads back from.
 */
interface BackOfOptions {
  readonly props: PageHeaderProps;
}

/**
 * The back button of a head whose props name where it leads, or nothing.
 */
const backOf = <Msg>(h: Html.H<Msg>, options: BackOfOptions) => {
  const { back } = options.props;

  if (Predicate.isUndefined(back)) {
    return [];
  }

  return [
    PageHeaderBack(h, {
      props: {
        href: back,
      },
    }),
  ];
};

/**
 * Options of {@link sublineOf}: the props of the head it states the subline of.
 */
interface SublineOfOptions {
  readonly props: PageHeaderProps;
}

/**
 * The line under the title of a head whose props give one, or nothing.
 */
const sublineOf = <Msg>(h: Html.H<Msg>, options: SublineOfOptions) => {
  const { subline } = options.props;

  if (Predicate.isUndefined(subline)) {
    return [];
  }

  return [h.p.class(styles.subline).children(subline)];
};

/**
 * Options of {@link PageHeader}: its controls, facts and props.
 */
export interface PageHeaderOptions<Msg, Facts extends View.Children<Msg> = readonly [], Controls extends View.Children<Msg> = readonly []> {
  readonly controls?: Controls;
  readonly facts?: Facts;
  readonly props: PageHeaderProps;
}

/**
 * The head of a page, floating above its content: the title, its subline and the line of `facts` under it on the left,
 * the page's `controls` on the right. It lies on a scrim that darkens what scrolls beneath it, without blurring it, and
 * fades out towards its bottom edge; a sticky head, for a page of text, takes its own room in the page so the text
 * starts below it.
 */
export const PageHeader = <Msg, const Facts extends View.Children<Msg> = readonly [], const Controls extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: PageHeaderOptions<Msg, Facts, Controls>) => {
  const { sticky, title } = options.props;

  return h.header
    .class(styles.topbar, sticky === true && styles.sticky)
    .children(...backOf(h, options), h.div.class(styles.heading).children(h.h1.children(title), ...sublineOf(h, options), h.p.class(styles.facts).children(options.facts ?? [])), h.div.class(styles.controls).children(options.controls ?? []));
};
