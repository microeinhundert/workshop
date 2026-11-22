import { useState } from '@studio/ui/binding/component-atoms.ts';
import { onEvent } from '@studio/ui/binding/component-programs.ts';
import { progressFailure } from '@studio/ui/binding/mutation-progress.ts';
import { Effect, Function, Option, Struct } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { favoriteLabel, isFavorite, shownFavorite } from '#src/features/generations/model/favorite-display.ts';
import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GENERATION_REF_KEYS } from '#src/shared/model/identifiers.ts';
import { GENERATION_KEYS, StudioClient } from '#src/shared/rpc/studio-client.ts';
import { StarIcon } from '#src/shared/ui/star-icon.tsx';
import { useStudioMutation } from '#src/shared/ui/studio-mutation.ts';

import styles from '#src/features/generations/ui/favorite-toggle/favorite-toggle.module.css';

/**
 * Props of {@link FavoriteToggle}: the generation it stars, with its saved favorite time when it is a favorite.
 */
interface FavoriteToggleProps {
  readonly generation: typeof FavoriteStateSchema.Type;
}

/**
 * The Studio RPC that saves the chosen favorite state.
 */
const favoriteRpc = (isChosenFavorite: boolean) => {
  if (isChosenFavorite) {
    return 'Favorite' as const;
  }

  return 'Unfavorite' as const;
};

/**
 * The star that marks a generation a favorite or unmarks it. It shows the chosen state at once and saves it through
 * its Studio RPC, refreshing every query that shows generations; when the save fails, it shows the saved state again
 * and names the failure in its title. Presses while a save is in flight are ignored.
 */
export const FavoriteToggle = (handle: Handle<FavoriteToggleProps>) => {
  const choice = useState(handle, Option.none<boolean>());
  const saving = useStudioMutation(handle);

  /**
   * Whether the star shows a favorite.
   */
  const shown = () => {
    return shownFavorite(isFavorite(handle.props.generation), choice.read(), Option.isSome(progressFailure(saving.read())));
  };

  /**
   * Chooses the opposite of the shown state and saves it.
   */
  const toggle = Effect.suspend(() => {
    const isChosenFavorite = !shown();

    const input = {
      payload: Struct.pick(handle.props.generation, GENERATION_REF_KEYS),
      reactivityKeys: GENERATION_KEYS,
    };

    return Effect.andThen(Atom.set(choice.atom, Option.some(isChosenFavorite)), saving.run(StudioClient.mutation(favoriteRpc(isChosenFavorite)), input, Function.constant(Effect.void)));
  });

  const press = onEvent(handle, 'click', () => {
    return saving.unlessBusy(toggle).pipe(Effect.asVoid);
  });

  return () => {
    const isShownFavorite = shown();
    const label = favoriteLabel(isShownFavorite);

    return (
      <button aria-label={label} aria-pressed={isShownFavorite} class={styles.toggle} mix={press} title={Option.getOrElse(progressFailure(saving.read()), Function.constant(label))} type="button">
        <StarIcon />
      </button>
    );
  };
};
