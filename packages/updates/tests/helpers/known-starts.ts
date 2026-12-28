import { Option } from 'effect';

import { AppStart } from '#src/features/app-update/model/app-start.ts';
import type { PlacedBuilds } from '#tests/helpers/stand-in-starts.ts';

/**
 * The old build in its place and a newer one ready beside it.
 */
export const READY: PlacedBuilds = {
  bundle: '1.4.0',
  staged: '1.5.0',
};

/**
 * The newer build in the place, and the old one where it waits.
 */
export const CHANGED: PlacedBuilds = {
  aside: '1.4.0',
  bundle: '1.5.0',
};

/**
 * What an app is to do where nothing of a change concerns it.
 */
export const PLAIN = AppStart.Open({
  failure: Option.none(),
  hasToConfirm: false,
  setAside: Option.none(),
});

/**
 * What the newer app is to do until it has confirmed.
 */
export const ON_TRIAL = AppStart.Open({
  failure: Option.none(),
  hasToConfirm: true,
  setAside: Option.none(),
});

/**
 * The builds at the places, with none where a table leaves one out.
 */
export const placed = ({ aside, bundle, staged }: PlacedBuilds) => {
  return {
    aside: Option.fromUndefinedOr(aside),
    bundle: Option.fromUndefinedOr(bundle),
    staged: Option.fromUndefinedOr(staged),
  };
};
