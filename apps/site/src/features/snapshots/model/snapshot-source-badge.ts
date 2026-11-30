import { LookupTable } from '@studio/effect-kit';
import type { SnapshotProviderName } from '@studio/image-search/shared/model/snapshot-id.ts';
import { originsOf } from '@studio/image-search/shared/model/snapshot-origins.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, pipe } from 'effect';

/**
 * What the source badge of a tile shows: the provider that listed the snapshot first, whose glyph leads, and the badge's
 * words.
 */
export interface SnapshotSourceBadge {
  readonly label: string;
  readonly provider: SnapshotProviderName;
}

/**
 * The short name each provider is badged under.
 */
const BADGE_NAMES = LookupTable.make<SnapshotProviderName, string>({
  commons: 'Commons',
  flickr: 'Flickr',
  openverse: 'Openverse',
});

/**
 * The badge of a snapshot's tile: the short name of the provider that listed it first, followed by `+n` while `n` other
 * providers list it too, so a Commons file that Openverse lists as well reads `Commons +1`.
 */
export const sourceBadgeOf = (snapshot: Snapshot): SnapshotSourceBadge => {
  const others = pipe(
    originsOf(snapshot),
    Array.map((origin) => {
      return origin.provider;
    }),
    Array.dedupe,
    Array.filter((provider) => {
      return provider !== snapshot.provider;
    }),
  );

  const name = BADGE_NAMES.get(snapshot.provider);

  if (Array.isReadonlyArrayEmpty(others)) {
    return {
      label: name,
      provider: snapshot.provider,
    };
  }

  return {
    label: `${name} +${others.length}`,
    provider: snapshot.provider,
  };
};
