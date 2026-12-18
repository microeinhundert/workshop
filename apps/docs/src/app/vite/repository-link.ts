import { parseRepositoryField, type RepositorySlug } from '@microeinhundert/git';
import { decodeManifest } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Option, Path } from 'effect';

/**
 * The web page of a repository on its host (`https://github.com/owner/name`).
 */
const repositoryWebUrl = ({ host, name, owner }: RepositorySlug) => {
  return `https://${host}/${owner}/${name}`;
};

/**
 * The web page of the repository that the root manifest (`package.json` in the given folder) names in its
 * `repository` field, in any form npm takes, which the docs link on every page; none where it names none. The URL is
 * written there alone, so the shell's source names no repository.
 */
export const repositoryLink = Effect.fn('repositoryLink')(function* (repositoryRoot: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(repositoryRoot, 'package.json'));
  const manifest = yield* decodeManifest(text);

  return Option.map(parseRepositoryField(manifest.repository), repositoryWebUrl);
});
