import { Option } from 'effect';

import { comparableName } from '#src/features/config/model/release-files.ts';

/**
 * A name taken in a release already, and whose it is, in words.
 */
interface TakenName {
  readonly taken: string;
  readonly whose: string;
}

/**
 * What a release file's name is beside a taken one, as it reads after the path of its key, and why both cannot be; none
 * where they are two names on GitHub and on every disk. Names that differ only in upper and lower case are one file on
 * the disk of a macOS builder, and of whoever downloads both.
 */
export const nameClash = (name: string, { taken, whose }: TakenName) => {
  if (name === taken) {
    return Option.some(`is \`${name}\`, ${whose}: a release holds one asset of a name`);
  }

  if (comparableName(name) === comparableName(taken)) {
    return Option.some(`is \`${name}\`, which differs only in upper and lower case from \`${taken}\`, ${whose}: macOS and Windows take the two for one file`);
  }

  return Option.none();
};
