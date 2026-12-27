import { Array, HashMap, HashSet, Option, Result, String, Struct, Tuple } from 'effect';

/**
 * How many links a path may lead through before it is taken as going round in circles, as the systems count them.
 */
const MAX_HOPS = 40;

/**
 * A symbolic link in an archive: the names that lead to it from the archive's top, whether it leads anywhere where it
 * is packed, and what it holds.
 */
export interface ArchiveLink {
  readonly at: readonly string[];
  readonly leads: boolean;
  readonly target: string;
}

/**
 * What an archive holds: its links, everything in it by the names that lead there, and the folder each entry at its top
 * is packed from, by the entry's name.
 */
interface ArchiveTree {
  readonly folders: HashMap.HashMap<string, string>;
  readonly links: readonly ArchiveLink[];
  readonly places: readonly (readonly string[])[];
}

/**
 * What keeps a link from leading on another machine to what it leads to where it is packed: it is `absolute`, it leads
 * `outside` the archive, it leads `elsewhere` in it, to an entry that is not what lies beside the link on disk, or it
 * is `misspelled`: it leads somewhere only since this disk takes two spellings for one name.
 */
export type LinkFault = 'absolute' | 'elsewhere' | 'misspelled' | 'outside';

/**
 * A link that would lead on another machine to something else than where it is packed, and why.
 */
interface BrokenLink {
  readonly fault: LinkFault;
  readonly link: ArchiveLink;
}

/**
 * An archive with its links and places by the names that lead to them, joined with slashes.
 */
interface LinkedArchive {
  readonly folders: ArchiveTree['folders'];
  readonly links: HashMap.HashMap<string, string>;
  readonly places: HashSet.HashSet<string>;
}

/**
 * A path being followed through an archive: the names from the top to where it has come, the folder on disk the top
 * stands for there, the names it has yet to go through, how many links it led through so far, and whether the system
 * finds something at its end.
 */
interface Walk {
  readonly at: readonly string[];
  readonly folder: string;
  readonly hops: number;
  readonly leads: boolean;
  readonly names: readonly string[];
}

/**
 * A step of a walk: where it goes on, or, as the failure, that it is over, with the fault it found if any.
 */
type Step = Result.Result<Walk, Option.Option<LinkFault>>;

/**
 * The key of a place among the archive's links.
 */
const keyOf = (at: readonly string[]) => {
  return Array.join(at, '/');
};

/**
 * The names a link's target walks through, without the empty ones and `.`, which lead nowhere.
 */
const namesOf = (target: string) => {
  return Array.filter(String.split(target, '/'), (name) => {
    return String.isNonEmpty(name) && name !== '.';
  });
};

/**
 * Whether a link holds an absolute path.
 */
const isAbsolute = String.startsWith('/');

/**
 * A step to the folder above, which the archive's top has none of.
 */
const requireFolderAbove = (walk: Walk): Step => {
  if (Array.isReadonlyArrayEmpty(walk.at)) {
    return Result.fail(Option.some('outside'));
  }

  return Result.succeed(
    Struct.assign(walk, {
      at: Array.dropRight(walk.at, 1),
    }),
  );
};

/**
 * What is wrong with entering a name from the archive's top: only an entry is there, and one packed from another folder
 * is not what lies beside the link on disk.
 */
const entryFault = (archive: LinkedArchive, folder: string, name: string): Option.Option<LinkFault> => {
  return Option.match(HashMap.get(archive.folders, name), {
    onNone: () => {
      return Option.some('outside');
    },
    onSome: (packedFrom) => {
      return Option.liftPredicate<LinkFault>('elsewhere', () => {
        return packedFrom !== folder;
      });
    },
  });
};

/**
 * A walk that comes to a link and goes on through what it holds. An absolute link on the way is refused for itself, and
 * a circle leads nowhere, so not outside either: both end the walk without a fault.
 */
const requireLinkedPlace = (walk: Walk, target: string): Step => {
  if (isAbsolute(target) || walk.hops === MAX_HOPS) {
    return Result.fail(Option.none());
  }

  return Result.succeed(
    Struct.assign(walk, {
      hops: walk.hops + 1,
      names: Array.appendAll(namesOf(target), walk.names),
    }),
  );
};

/**
 * A step to a place that is no link. A name that is not there is entered all the same where the link dangles on disk
 * too; where the system finds something at its end, it took the name for another spelling of one that is there.
 */
const requirePlainPlace = (archive: LinkedArchive, walk: Walk): Step => {
  if (walk.leads && !HashSet.has(archive.places, keyOf(walk.at))) {
    return Result.fail(Option.some('misspelled'));
  }

  return Result.succeed(walk);
};

/**
 * A step to a name in the place a walk has come to.
 */
const requireNextPlace = (archive: LinkedArchive, walk: Walk, name: string): Step => {
  if (Array.isReadonlyArrayEmpty(walk.at)) {
    const fault = entryFault(archive, walk.folder, name);

    if (Option.isSome(fault)) {
      return Result.fail(fault);
    }
  }

  const at = Array.append(walk.at, name);

  return Option.match(HashMap.get(archive.links, keyOf(at)), {
    onNone: () => {
      return requirePlainPlace(
        archive,
        Struct.assign(walk, {
          at,
        }),
      );
    },
    onSome: (target) => {
      return requireLinkedPlace(walk, target);
    },
  });
};

/**
 * One step of a walk. A path that ends at the archive's top is at fault: the top is the folder a person unpacks into,
 * which holds more than the archive.
 */
const requireStep = (archive: LinkedArchive, walk: Walk): Step => {
  return Array.match(walk.names, {
    onEmpty: () => {
      return Result.fail(
        Option.liftPredicate<LinkFault>('outside', () => {
          return Array.isReadonlyArrayEmpty(walk.at);
        }),
      );
    },
    onNonEmpty: (names) => {
      const rest = Struct.assign(walk, {
        names: Array.tailNonEmpty(names),
      });

      const name = Array.headNonEmpty(names);

      if (name !== '..') {
        return requireNextPlace(archive, rest, name);
      }

      return requireFolderAbove(rest);
    },
  });
};

/**
 * Follows a path name by name through the archive, through the links on its way as a system does, to the first fault.
 * The steps are unfolded, not nested, since links that go round in circles can take thousands.
 */
const followed = (archive: LinkedArchive, walk: Walk): Option.Option<LinkFault> => {
  const faults = Array.unfold(
    Option.some(walk),
    Option.map((current) => {
      return Result.match(requireStep(archive, current), {
        onFailure: (fault) => {
          return Tuple.make(fault, Option.none<Walk>());
        },
        onSuccess: (next) => {
          return Tuple.make(Option.none<LinkFault>(), Option.some(next));
        },
      });
    }),
  );

  return Option.flatten(Array.last(faults));
};

/**
 * What is wrong with a link of an archive.
 */
const linkFault = (archive: LinkedArchive, link: ArchiveLink): Option.Option<LinkFault> => {
  if (isAbsolute(link.target)) {
    return Option.some('absolute');
  }

  const packedFrom = Option.flatMap(Array.head(link.at), (entry) => {
    return HashMap.get(archive.folders, entry);
  });

  return Option.flatMap(packedFrom, (folder) => {
    return followed(archive, {
      at: Array.dropRight(link.at, 1),
      folder,
      hops: 0,
      leads: link.leads,
      names: namesOf(link.target),
    });
  });
};

/**
 * The links of an archive that would not lead on another machine to what they lead to where they are packed, each with
 * what is wrong with it: an absolute one, one that leaves the archive on its way, one to an entry packed from another
 * folder, and one spelled otherwise than what it leads to. A link to an entry packed from the same folder keeps its
 * meaning, and so does a dangling one inside.
 */
export const brokenLinks = ({ folders, links, places }: ArchiveTree) => {
  const archive: LinkedArchive = {
    folders,
    links: HashMap.fromIterable(
      Array.map(links, (link) => {
        return Tuple.make(keyOf(link.at), link.target);
      }),
    ),
    places: HashSet.fromIterable(Array.map(places, keyOf)),
  };

  return Array.getSomes(
    Array.map(links, (link) => {
      return Option.map(linkFault(archive, link), (fault): BrokenLink => {
        return {
          fault,
          link,
        };
      });
    }),
  );
};
