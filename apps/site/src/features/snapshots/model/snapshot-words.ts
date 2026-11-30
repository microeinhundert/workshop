import { type Scene, SCENE_PRESETS } from '@studio/image-search/shared/model/scene.ts';
import { Array, Function, Option, pipe, Struct } from 'effect';

import type { SnapshotRelaxation } from '#src/features/snapshots/model/snapshot-relaxation.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * How a scene chip reads.
 */
export const sceneLabel = (scene: Scene) => {
  return pipe(
    Array.findFirst(SCENE_PRESETS, (preset) => {
      return preset.scene === scene;
    }),
    Option.map((preset) => {
      return preset.label;
    }),
    Option.getOrElse(Function.constant<string>(scene)),
  );
};

/**
 * The words of a search as the empty gallery names them: its scene and its free text, as far as the query holds them.
 */
export const wordConstraintsOf = (query: SnapshotQuery): readonly string[] => {
  const scene = pipe(
    Option.fromUndefinedOr(query.scene),
    Option.map((chosen) => {
      return `Scene: ${sceneLabel(chosen)}`;
    }),
  );

  const text = pipe(
    Option.fromUndefinedOr(query.text),
    Option.map((typed) => {
      return `Search words: ${typed}`;
    }),
  );

  return [...Option.toArray(scene), ...Option.toArray(text)];
};

/**
 * The relaxations of the words of a search: the scene dropped, and the free text dropped, each leaving the other, so
 * that clearing either restores the other's results.
 */
export const wordRelaxationsOf = (query: SnapshotQuery): readonly SnapshotRelaxation[] => {
  const scene = pipe(
    Option.fromUndefinedOr(query.scene),
    Option.map((chosen): SnapshotRelaxation => {
      return {
        label: `Drop the scene “${sceneLabel(chosen)}”`,
        relaxed: Struct.omit(query, ['scene']),
      };
    }),
  );

  const text = pipe(
    Option.fromUndefinedOr(query.text),
    Option.map((typed): SnapshotRelaxation => {
      return {
        label: `Drop the search words “${typed}”`,
        relaxed: Struct.omit(query, ['text']),
      };
    }),
  );

  return [...Option.toArray(scene), ...Option.toArray(text)];
};
