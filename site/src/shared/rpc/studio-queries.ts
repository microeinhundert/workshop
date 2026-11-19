import { Function, Option, Stream } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Rpc } from 'effect/rpc';

import type { GenerationAddressSchema } from '@/shared/model/identity';
import { pageQuery } from '@/shared/rpc/page-query';
import { GENERATION_KEYS, StudioClient } from '@/shared/rpc/studio-client';
import { GroupStatus, ListGenerations, ResultInfo } from '@/shared/rpc/studio-rpcs';

/**
 * The generation or group a query addresses.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * Where the gallery starts: after the cursor it names, or at the newest generation when it names none.
 */
export type GalleryPosition = Rpc.Payload<typeof ListGenerations>;

/**
 * The gallery position a requested cursor names; no cursor is the newest page.
 */
export const galleryPosition = (cursor: Option.Option<string>): GalleryPosition => {
  return Option.match(cursor, {
    onNone: Function.constant({}),
    onSome: (start) => {
      return { cursor: start };
    },
  });
};

/**
 * The gallery page at a position; deletions refresh it.
 */
export const galleryQuery = pageQuery(ListGenerations, (position) => {
  return StudioClient.query(ListGenerations._tag, position, { reactivityKeys: GENERATION_KEYS });
});

/**
 * A group's saved state; deletions refresh it.
 */
export const groupStatusQuery = pageQuery(GroupStatus, (address) => {
  return StudioClient.query(GroupStatus._tag, address, { reactivityKeys: GENERATION_KEYS });
});

/**
 * The details of one finished generation.
 */
export const resultInfoQuery = pageQuery(ResultInfo, (address) => {
  return StudioClient.query(ResultInfo._tag, address);
});

/**
 * The live progress of a group while its members generate: the latest state of each poll the Worker streams until
 * the group settles. Deletions and refreshes restart it from a fresh poll.
 */
export const groupProgressQuery = Atom.family((address: GenerationAddress) => {
  const progress = Stream.unwrap(
    StudioClient.useSync((client) => {
      return client('GroupProgress', address);
    }),
  );

  return StudioClient.runtime.atom(progress).pipe(Atom.withReactivity(GENERATION_KEYS));
});
