import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { RepeatIcon } from '@microeinhundert/studio-icons/shared/ui/repeat.ts';
import { isBusy, type MutationProgress, progressFailure } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import type { AlertModalProps } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Option } from 'effect';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import { generationDeletion } from '#src/features/generations/model/deletion-target.ts';
import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { REPEAT_CONFIRMATION, repeatChoices, repeatNotice } from '#src/features/results/model/repeat-display.ts';
import { imageGeneration, imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesMessage, type LibraryViewerImagesModel, type LibraryViewerImagesProps } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { actionsOf } from '#src/features/results/ui/library-viewer-images/library-viewer-images-state.ts';
import { repeatOf } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { ResultDetails } from '#src/features/results/ui/result-details/result-details.ts';
import { ViewerActions } from '#src/features/results/ui/viewer-actions/viewer-actions.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * What the actions of the image on screen read of the viewer's Model: the action state of that image, and the delete
 * dialog's.
 */
export interface LibraryViewerImagesActionState {
  readonly choice: Option.Option<boolean>;
  readonly deletion: Option.Option<GenerationRef>;
  readonly deletionProgress: MutationProgress;
  readonly favoriteFailure: Option.Option<string>;
  readonly isDeleting: boolean;
  readonly isDetailsOpen: boolean;
  readonly isRepeating: boolean;
  readonly repeated: Option.Option<GenerationRef>;
  readonly submission: MutationProgress;
}

/**
 * Props of {@link LibraryViewerImagesActions}: the image on screen and its action state.
 */
export interface LibraryViewerImagesActionsProps extends LibraryViewerImagesActionState {
  readonly image: ViewerImage;
}

/**
 * Options of {@link LibraryViewerImagesActions} and of its details.
 */
export interface LibraryViewerImagesActionsOptions {
  /**
   * The props of the actions and of their details.
   */
  readonly props: LibraryViewerImagesActionsProps;
}

/**
 * Whether the star of an image shows a favorite: the state last chosen while its save is not yet issued, else the
 * state the image carries, which the save's optimistic patch holds at the choice until the save settles.
 */
export const shownFavorite = (image: ViewerImage, model: Pick<LibraryViewerImagesActionState, 'choice'>) => {
  return Option.getOrElse(model.choice, () => {
    return isFavorite(image.favorite);
  });
};

/**
 * The props of the delete dialog of the image on screen: the copy of the generation it would delete, the one it was
 * opened on while it stays open or closes, its open state and how the deletion goes.
 */
const deletionProps = (image: ViewerImage, model: LibraryViewerImagesActionState): AlertModalProps => {
  const target = generationDeletion(
    Option.getOrElse(model.deletion, () => {
      return imageGeneration(image);
    }),
  );

  const choices = deletionChoices(target);

  return {
    choiceIds: {
      confirm: 'confirm',
      keep: 'cancel',
    },
    confirmLabel: choices.confirm,
    description: deletionDescription(target),
    failure: progressFailure(model.deletionProgress),
    id: ModalIdSchema.make('delete-dialog'),
    isBusy: isBusy(model.deletionProgress),
    keepLabel: choices.keep,
    open: model.isDeleting,
    title: deletionTitle(target),
  };
};

/**
 * The props of the repeat dialog: what repeating the image on screen spends, which its confirm choice says in the words
 * of an addition of one image, and the failure of the last submission of its repeat.
 */
const repeatProps = (model: LibraryViewerImagesActionState): AlertModalProps => {
  const choices = repeatChoices(isBusy(model.submission));

  return {
    choiceIds: {
      confirm: 'repeat-confirm',
      keep: 'repeat-cancel',
    },
    confirmLabel: choices.confirm,
    description: REPEAT_CONFIRMATION.description,
    failure: progressFailure(model.submission),
    id: ModalIdSchema.make('repeat-dialog'),
    isBusy: isBusy(model.submission),
    keepLabel: choices.keep,
    open: model.isRepeating,
    title: REPEAT_CONFIRMATION.title,
    tone: 'primary',
  };
};

/**
 * The details of the image on screen in its Details sheet, which ask the viewer to repeat the image, since the repeat
 * must outlive the sheet.
 */
const LibraryViewerImagesDetails = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: LibraryViewerImagesActionsOptions) => {
  const { image, ...model } = options.props;

  return ResultDetails(h, {
    onEmit: {
      RequestedRepeat: () => {
        return LibraryViewerImagesMessage.RequestedRepeatDetails();
      },
    },
    props: {
      address: imageGeneration(image),
      repeat: {
        repeated: model.repeated,
        submission: model.submission,
      },
    },
  });
};

/**
 * The actions of the image on screen, from the action state of `model`, which is about that image: its star, its
 * Details sheet and its delete dialog.
 */
export const LibraryViewerImagesActions = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: LibraryViewerImagesActionsOptions) => {
  const { image, ...model } = options.props;

  return ViewerActions(h, {
    details: [LibraryViewerImagesDetails(h, options)],
    onCloseDetails: LibraryViewerImagesMessage.RequestedCloseDetails(),
    onConfirmDelete: LibraryViewerImagesMessage.ClickedConfirmDelete(),
    onConfirmRepeat: LibraryViewerImagesMessage.ClickedConfirmRepeat(),
    onDelete: LibraryViewerImagesMessage.ClickedDelete(),
    onEscape: LibraryViewerImagesMessage.RequestedCloseViewer(),
    onKeepDelete: LibraryViewerImagesMessage.KeptImage(),
    onKeepRepeat: LibraryViewerImagesMessage.KeptRepeat(),
    onOpenDetails: LibraryViewerImagesMessage.RequestedOpenDetails(),
    onToggleFavorite: LibraryViewerImagesMessage.ClickedFavorite(),
    props: {
      deletion: deletionProps(image, model),
      favoriteFailure: model.favoriteFailure,
      image,
      isDetailsOpen: model.isDetailsOpen,
      isFavorite: shownFavorite(image, model),
      repeat: repeatProps(model),
    },
  });
};

/**
 * What a failed image on screen offers: Try again, a repeat of its saved input that asks first, and the notice of the
 * repeat's submission under it.
 */
export const LibraryViewerImagesRetry = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: LibraryViewerImagesActionsOptions): readonly View.Content<typeof LibraryViewerImagesMessage.Type>[] => {
  const { submission } = options.props;

  return [
    ButtonControl(h, {
      onPress: LibraryViewerImagesMessage.RequestedRepeatDetails(),
      props: {
        disabled: isBusy(submission),
        type: 'button',
        variant: 'secondary',
      },
    })
      .attr('id', 'retry')
      .children(RepeatIcon(h), 'Try again'),
    h.output.attr('id', 'retry-notice').children(repeatNotice(submission, Option.none())),
  ];
};

/**
 * Options of {@link imageActions} and of the images' view.
 */
export interface ImageActionsOptions {
  /**
   * The images' Model and props.
   */
  readonly props: {
    readonly model: LibraryViewerImagesModel;
    readonly viewer: typeof LibraryViewerImagesProps.Type;
  };
}

/**
 * The actions of an image on screen: its star and Details sheet, which the images own, its repeat and the delete
 * dialog, which the viewer owns.
 */
export const imageActions = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: ImageActionsOptions) => {
  const { model, viewer: props } = options.props;

  return (image: ViewerImage) => {
    return LibraryViewerImagesActions(h, {
      props: {
        ...actionsOf(model, imageKey(image)),
        ...repeatOf(props.repeats, imageKey(image)),
        deletion: props.deletion,
        deletionProgress: props.deletionProgress,
        image,
        isDeleting: props.isDeleting,
      },
    });
  };
};

/**
 * The actions of an image once it loaded, and none for its stand-in, which has nothing to save or delete.
 */
export const loadedActions = <Actions>(isPlaceholder: boolean, actions: (image: ViewerImage) => Actions) => {
  return (image: ViewerImage) => {
    if (isPlaceholder) {
      return [];
    }

    return actions(image);
  };
};

/**
 * What a failed image offers, as the strip's slide of the image on screen takes it: the Try again of
 * {@link LibraryViewerImagesRetry} from the action state of that image.
 */
export const imageRetry = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: ImageActionsOptions) => {
  const { model, viewer: props } = options.props;

  return (image: ViewerImage) => {
    return LibraryViewerImagesRetry(h, {
      props: {
        ...actionsOf(model, imageKey(image)),
        ...repeatOf(props.repeats, imageKey(image)),
        deletion: props.deletion,
        deletionProgress: props.deletionProgress,
        image,
        isDeleting: props.isDeleting,
      },
    });
  };
};
