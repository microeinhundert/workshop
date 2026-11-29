import { FileSystem } from 'effect';

/**
 * The folder of the trimmed answers captured from the Commons API.
 */
const FIXTURES = 'tests/features/commons/fixtures';

/**
 * The text of a trimmed answer the Commons API gave, by its name.
 */
export const commonsFixture = (name: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.readFileString(`${FIXTURES}/${name}.json`);
  });
};

/**
 * A `fetch` answer with a body and a status, as a promise for a scripted `fetch`.
 */
export const answer = (body: string, status: number) => {
  return () => {
    return Promise.resolve(
      new Response(body, {
        headers: {
          'content-type': 'application/json',
        },
        status,
      }),
    );
  };
};
