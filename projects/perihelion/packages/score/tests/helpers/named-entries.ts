import { isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Record, type Schema, Struct } from 'effect';

/**
 * An entry that names a group, in place of what it named.
 */
export const namingGroup = (entry: Schema.Json, group: Schema.JsonObject, dropped: readonly string[]) => {
  if (!isJsonObject(entry)) {
    return entry;
  }

  const kept = Record.filter(entry, (_, field) => {
    return !Array.contains(dropped, field);
  });

  return Struct.assign(kept, group);
};

/**
 * A Clip with entries.
 */
interface Holding {
  readonly entries: Schema.JsonArray;
}

/**
 * Clips whose entries name the group of their Lane, in place of what each named.
 */
export const naming = <Clip extends Holding>(clips: readonly Clip[], group: Schema.JsonObject, dropped: readonly string[]) => {
  return Array.map(clips, (clip) => {
    return {
      ...clip,
      entries: Array.map(clip.entries, (entry) => {
        return namingGroup(entry, group, dropped);
      }),
    };
  });
};
