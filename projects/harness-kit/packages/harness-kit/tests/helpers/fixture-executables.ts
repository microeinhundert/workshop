import { decodeJson, type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path } from 'effect';

import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * The name of the fixture executable in its folder.
 */
const EXECUTABLE = 'external';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
export const EXECUTABLE_MODE = 0o755;

/**
 * A script that answers a tracker's `capabilities` with two tracker operations.
 */
export const CAPABLE_TRACKER = `printf '{"protocol":1,"output":{"operations":["count","search"],"key_pattern":"T-[0-9]+","issue_url_template":"https://t.example/{key}","mcp_write_tools":[],"cli_write_patterns":[],"create_patterns":[]}}'`;

/**
 * How long a fixture call may take unless a case says otherwise.
 */
const FIXTURE_TIMEOUT = Duration.seconds(5);

/**
 * A small POSIX shell executable with the given script body, in a temporary folder removed when the test's scope
 * closes, beside the given files (JSON values are written as JSON), as an external Policy or adapter of the protocol
 * called with the given timeout. The script finds its folder as `"$(dirname "$0")"`, where it reads its responses (`cat
 * "$(dirname "$0")/<file>"`) and may write what it received for the test to read back.
 */
export const fixtureExecutable = Effect.fnUntraced(function* (script: string, files: FileTree = {}, timeout: Duration.Duration = FIXTURE_TIMEOUT) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    ...files,
    [EXECUTABLE]: `#!/bin/sh\n${script}\n`,
  });

  const executable = path.join(root, EXECUTABLE);

  yield* fileSystem.chmod(executable, EXECUTABLE_MODE);

  const fixture: ExternalExecutable = {
    executable,
    timeout,
  };

  return fixture;
});

/**
 * Reads a file the fixture executable wrote in its folder.
 */
export const fixtureRecord = Effect.fnUntraced(function* (fixture: ExternalExecutable, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(path.dirname(fixture.executable), name));
});

/**
 * Reads, as JSON, a file the fixture executable wrote in its folder.
 */
export const fixtureJsonRecord = Effect.fnUntraced(function* (fixture: ExternalExecutable, name: string) {
  const text = yield* fixtureRecord(fixture, name);

  return yield* decodeJson(text);
});

/**
 * A script line that records the arguments of the call in the file `argv` of the fixture's folder, one per line, and
 * its standard input in the file `stdin`.
 */
export const RECORD_CALL = `printf '%s\\n' "$@" > "$(dirname "$0")/argv"; cat > "$(dirname "$0")/stdin"`;
