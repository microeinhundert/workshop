import { parseRepositorySlug, repositorySlugText } from '@microeinhundert/git';
import { Array, Match, Option, pipe, Record, String } from 'effect';

/**
 * What a shell expands before `gh` sees it: a name holding one is not the repository the command names.
 */
const SHELL_EXPANSION = /[$`]/u;

/**
 * The value an option word carries itself: `--repo=x`, `-R=x` and `-Rx`.
 */
const attachedValue = (word: string) => {
  if (pipe(word, String.startsWith('--repo='))) {
    return Option.some(pipe(word, String.slice('--repo='.length)));
  }

  if (pipe(word, String.startsWith('-R')) && word.length > '-R'.length) {
    return Option.some(pipe(word, String.slice('-R'.length), String.replace(/^=/u, '')));
  }

  return Option.none<string>();
};

/**
 * The repository the options of a `gh` command line name: the value of the last `--repo`/`-R`; none when it names none.
 */
const optionRepository = (words: readonly string[]): Option.Option<string> => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return Option.none();
  }

  const word = Array.headNonEmpty(words);
  const rest = Array.tailNonEmpty(words);

  return Match.value(word).pipe(
    Match.whenOr('--repo', '-R', () => {
      return Option.orElse(optionRepository(rest), () => {
        return Array.head(rest);
      });
    }),
    Match.orElse(() => {
      return Option.orElse(optionRepository(rest), () => {
        return attachedValue(word);
      });
    }),
  );
};

/**
 * The repository a `gh` command acts on by its own words: `--repo` or `-R`, else `GH_REPO` of the command's
 * environment (`GH_REPO=o/r gh pr merge`); none when it names none, or one a shell expansion gives.
 */
export const ghNamedRepository = (words: readonly string[], environment: { readonly [name in string]: string }): Option.Option<string> => {
  return pipe(
    optionRepository(words),
    Option.orElse(() => {
      return Record.get(environment, 'GH_REPO');
    }),
    Option.filter((repository) => {
      return !SHELL_EXPANSION.test(repository);
    }),
    Option.flatMap(parseRepositorySlug),
    Option.map(repositorySlugText),
  );
};
