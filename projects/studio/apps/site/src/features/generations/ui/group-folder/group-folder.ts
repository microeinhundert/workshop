import { Component, Mount } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { AmbientBackdrop, type Enter, LoadingText, Motion, PreviewImage, Spinner, ThinkingAura } from '@microeinhundert/studio-ui';
import { type DateTime, Option } from 'effect';

import { groupTitle } from '#src/features/generations/model/group-display.ts';
import { folderKey, folderName, folderSummary, isFolderGenerating, stackDepth } from '#src/features/generations/model/group-folder.ts';
import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/generations/ui/group-folder/group-folder.module.css';

/**
 * A group of the groups listing.
 */
type GroupCard = typeof GroupCardSchema.Type;

/**
 * Props of {@link GroupFolder}: the group it opens, how it enters, its place in the listing, whether it stands in
 * for a group while the listing loads, and the viewer's zone its day is told in (UTC while that is not known).
 */
export interface GroupFolderProps {
  readonly card: GroupCard;
  readonly enter: Enter;
  readonly index: number;
  readonly isPlaceholder: boolean;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * Options of {@link GroupFolder}.
 */
export interface GroupFolderOptions {
  /**
   * The props of the folder.
   */
  readonly props: GroupFolderProps;
}

/**
 * A card of the pile, from the back to the front.
 */
type GroupFolderLayer = 'back' | 'front' | 'middle';

/**
 * Options of {@link GroupFolderCard}.
 */
interface GroupFolderCardOptions {
  /**
   * The group and the card of its pile.
   */
  readonly props: {
    readonly card: GroupCard;
    readonly layer: GroupFolderLayer;
  };
}

/**
 * Options of {@link GroupFolderStack}.
 */
interface GroupFolderStackOptions {
  /**
   * The group.
   */
  readonly props: GroupCard;
}

/**
 * Options of {@link GroupFolderPicture}.
 */
interface GroupFolderPictureOptions {
  /**
   * The group, the card of its pile and the address of its cover.
   */
  readonly props: GroupFolderCardOptions['props'] & {
    readonly src: string;
  };
}

/**
 * The cover of a card, shown whole over a blurred copy of itself.
 */
const GroupFolderPicture = <Msg>(h: Html.H<Msg>, options: GroupFolderPictureOptions) => {
  const { card, layer, src } = options.props;
  const srcset = previewSourceSet(src, 'tile');

  return [
    AmbientBackdrop(h, {
      key: `folder-ambient-${folderKey(card)}-${layer}`,
      props: {
        sizes: TILE_GRID_SIZES.get('folders'),
        src,
        srcset,
      },
    }),
    PreviewImage(h, {
      key: `folder-${folderKey(card)}-${layer}`,
      props: {
        alt: '',
        class: styles.cover,
        fallback: 'icon',
        sizes: TILE_GRID_SIZES.get('folders'),
        src,
        srcset,
      },
    }),
  ];
};

/**
 * One card of the pile: the group's cover, shown whole over a blurred copy of itself, or, on the front card of a group
 * still generating without one, the thinking aura.
 */
const GroupFolderCard = <Msg>(h: Html.H<Msg>, options: GroupFolderCardOptions) => {
  const { card, layer } = options.props;

  const content = Option.match(Option.fromUndefinedOr(card.imageUrl), {
    onNone: () => {
      if (layer !== 'front' || !isFolderGenerating(card)) {
        return [];
      }

      return [ThinkingAura(h)];
    },
    onSome: (src) => {
      return GroupFolderPicture(h, {
        props: {
          card,
          layer,
          src,
        },
      });
    },
  });

  return h.div.key(layer).class(styles[layer]).children(content);
};

/**
 * The options of the card of `card`'s pile at `layer`.
 */
const cardOf = (card: GroupCard, layer: GroupFolderLayer): GroupFolderCardOptions => {
  return {
    props: {
      card,
      layer,
    },
  };
};

/**
 * The pile of the group's images, one card deep for a single image and up to three for more, hidden from assistive
 * technology since the folder's name says what it holds.
 */
const GroupFolderStack = <Msg>(h: Html.H<Msg>, options: GroupFolderStackOptions) => {
  const card = options.props;
  const depth = stackDepth(card);

  return h.span
    .attr('aria-hidden', 'true')
    .class(styles.stack)
    .children(depth > 2 ? [GroupFolderCard(h, cardOf(card, 'back'))] : [], depth > 1 ? [GroupFolderCard(h, cardOf(card, 'middle'))] : [], GroupFolderCard(h, cardOf(card, 'front')));
};

/**
 * The caption under the pile: the group's title, then its day, or its progress beside a spinner while it generates,
 * drawn as shimmering bars on a stand-in. A space parts the two, which the caption's grid does not draw, so they read
 * as the separate words the folder's name holds (WCAG 2.5.3, Label in Name).
 */
const GroupFolderLabel = <Msg>(h: Html.H<Msg>, options: GroupFolderOptions) => {
  const { card, isPlaceholder, zone } = options.props;

  const leaf = {
    props: {
      isPlaceholder,
    },
  };

  return h.span
    .class(styles.label)
    .children(h.strong.children(LoadingText(h, leaf).children(groupTitle(card))), ' ', h.span.class(styles.summary).children(isFolderGenerating(card) ? [Spinner(h)] : [], LoadingText(h, leaf).children(folderSummary(card, zone))));
};

/**
 * One group of the groups listing as a folder: a pile of its images and a caption, linking to the group's page. It
 * enters as `enter` says and glides to its new place when the listing reflows; a stand-in links nowhere and carries no
 * name.
 */
export const GroupFolder = <Msg>(h: Html.H<Msg>, options: GroupFolderOptions) => {
  const { card, enter, index, isPlaceholder, zone } = options.props;

  return h.a
    .key(folderKey(card))
    .attrs({
      'aria-label': isPlaceholder ? undefined : folderName(card, zone),
      href: isPlaceholder ? undefined : card.viewUrl,
    })
    .class(styles.folder)
    .style({
      viewTransitionName: `group-${folderKey(card)}`,
    })
    .onMount(
      Motion.Animate({
        enter,
        isLeaving: false,
        layout: String(index),
      }).pipe(
        Mount.map(() => {
          return Component.noop;
        }),
      ),
    )
    .children(
      GroupFolderStack(h, {
        props: card,
      }),
      GroupFolderLabel(h, options),
    );
};
