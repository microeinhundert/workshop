import { Array, DateTime, HashSet, Option, pipe, String, Struct } from 'effect';

import type { BuiltEntry } from '#src/features/kinds/model/built-content.ts';

/**
 * When the newest file or link of an entry that needs proof was last written; none where nothing of it does.
 */
const newestUnproven = ({ places }: BuiltEntry, proven: HashSet.HashSet<string>) => {
  const unproven = Array.filter(places, ({ source }) => {
    return !HashSet.has(proven, pipe(source, String.normalize('NFC')));
  });

  const times = Array.getSomes(Array.map(unproven, Struct.get('written')));

  if (!Array.isReadonlyArrayNonEmpty(times)) {
    return Option.none<DateTime.Utc>();
  }

  return Option.some(Array.max<DateTime.Utc>(times, DateTime.Order));
};

/**
 * The first entry whose build is older than the released commit, with when it was last written. Each entry counts by
 * the newest of its files that need proof, those that git does not vouch for (`proven`): a build may copy a file with
 * the time it had, but writes something anew.
 */
export const staleEntry = (entries: readonly BuiltEntry[], proven: HashSet.HashSet<string>, committedAt: DateTime.Utc) => {
  return Array.findFirst(entries, (entry) => {
    return pipe(
      newestUnproven(entry, proven),
      Option.filter(DateTime.isLessThan(committedAt)),
      Option.map((written) => {
        return {
          shown: entry.shown,
          written,
        };
      }),
    );
  });
};
