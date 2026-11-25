import { Array, Stream } from 'effect';
import { Atom } from 'effect/reactivity';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { pageQuery } from '#src/shared/rpc/page-query.ts';
import { FAVORITE_KEYS, GENERATION_KEYS, StudioClient } from '#src/shared/rpc/studio-client.ts';
import { GroupStatus, ListFavorites, ListGroups, ListImages, ResultInfo } from '#src/shared/rpc/studio-rpcs.ts';

/**
 * Reactivity keys of the saved queries that show generations with their favorite state.
 */
const SAVED_GENERATION_KEYS = Array.appendAll(GENERATION_KEYS, FAVORITE_KEYS);

/**
 * The favorites page from where it starts; favorite changes and deletions refresh it.
 */
export const favoritesQuery = pageQuery(ListFavorites, (start) => {
  return StudioClient.query(ListFavorites._tag, start, {
    reactivityKeys: SAVED_GENERATION_KEYS,
  });
});

/**
 * The page of every image from where it starts; favorite changes and deletions refresh it.
 */
export const imagesQuery = pageQuery(ListImages, (start) => {
  return StudioClient.query(ListImages._tag, start, {
    reactivityKeys: SAVED_GENERATION_KEYS,
  });
});

/**
 * The page of the groups from where it starts; deletions refresh it. A group card shows no favorite, so favorite changes
 * leave it alone.
 */
export const groupsQuery = pageQuery(ListGroups, (start) => {
  return StudioClient.query(ListGroups._tag, start, {
    reactivityKeys: GENERATION_KEYS,
  });
});

/**
 * A group's saved state; favorite changes and deletions refresh it.
 */
export const groupStatusQuery = pageQuery(GroupStatus, (address) => {
  return StudioClient.query(GroupStatus._tag, address, {
    reactivityKeys: SAVED_GENERATION_KEYS,
  });
});

/**
 * The details of one finished generation.
 */
export const resultInfoQuery = pageQuery(ResultInfo, (address) => {
  return StudioClient.query(ResultInfo._tag, address);
});

/**
 * The live progress of a group while its members generate: the latest state of each poll the Worker streams until
 * the group settles. Deletions and refreshes restart it from a fresh poll; favorite changes leave it running.
 */
export const groupProgressQuery = Atom.family((address: GenerationRef) => {
  const progress = Stream.unwrap(
    StudioClient.useSync((client) => {
      return client('GroupProgress', address);
    }),
  );

  return StudioClient.runtime.atom(progress).pipe(Atom.withReactivity(GENERATION_KEYS));
});

/**
 * The live progress of one generation while it generates: the outcome of each poll the Worker streams until the
 * generation settles.
 */
export const generationProgressQuery = Atom.family((address: GenerationRef) => {
  const progress = Stream.unwrap(
    StudioClient.useSync((client) => {
      return client('GenerationProgress', address);
    }),
  );

  return StudioClient.runtime.atom(progress);
});
