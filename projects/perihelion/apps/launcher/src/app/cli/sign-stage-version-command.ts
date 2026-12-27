import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Console, Effect, type Option } from 'effect';
import { Command, Flag } from 'effect/cli';

import { signVersion } from '#src/features/install/lib/version-signing.ts';
import { SourceAddress } from '#src/features/install/model/version-source.ts';
import { Platform, Version, VersionNumber } from '#src/features/install/model/version.ts';

/**
 * The flags of `sign-stage-version`.
 */
interface SignStageVersionFlags {
  readonly apiVersion: number;
  readonly archive: string;
  readonly archiveAddress: Option.Option<URL>;
  readonly executable: Version['executable'];
  readonly list: string;
  readonly platform: Platform;
  readonly privateKey: string;
  readonly stageVersion: VersionNumber;
}

/**
 * Signs a list that names one packaged Stage, and writes it into a file.
 */
const signStageVersion = Effect.fn('signStageVersion')(function* ({ apiVersion, archive, archiveAddress, executable, list, platform, privateKey, stageVersion }: SignStageVersionFlags) {
  const signed = yield* signVersion(privateKey, {
    address: archiveAddress,
    apiVersion,
    executable,
    file: archive,
    platform,
    version: stageVersion,
  });

  yield* writeFileAtomic(list, signed);
  yield* Console.log(`signed ${list}`);
});

/**
 * `sign-stage-version`: writes the signed Version list for one packaged Stage.
 */
export const signStageVersionCommand = Command.make(
  'sign-stage-version',
  {
    apiVersion: Flag.Int('api-version').pipe(Flag.withDescription('The version of the Remote Control API the Stage speaks')),
    archive: Flag.File('archive', {
      mustExist: true,
    }).pipe(Flag.withDescription('The .tar.gz of the packaged Stage, to be published as it is')),
    archiveAddress: Flag.String('archive-address').pipe(
      Flag.withSchema(SourceAddress),
      Flag.withDescription('The full address the archive is published at, which is not asked for anything here (default: beside the list, under the name of its file)'),
      Flag.optional,
    ),
    executable: Flag.String('executable').pipe(Flag.withSchema(Version.fields.executable), Flag.withDescription('The path of the program inside the archive that starts the Stage')),
    list: Flag.Path('list').pipe(Flag.withDescription('The file the signed list is written into')),
    platform: Flag.String('platform').pipe(Flag.withSchema(Platform), Flag.withDescription('The kind of machine the Stage runs on, as Node names its platform and processor: darwin-arm64')),
    privateKey: Flag.File('private-key', {
      mustExist: true,
    }).pipe(Flag.withDescription('The file of the private key, as create-key writes it')),
    stageVersion: Flag.String('stage-version').pipe(Flag.withSchema(VersionNumber), Flag.withDescription('The version of the packaged Stage, such as 1.4.0')),
  },
  signStageVersion,
).pipe(Command.withDescription('Write the signed Version list for one packaged Stage. Its size, unpacked size and hash are read off the archive, which is unpacked once to prove that the Launcher can'));
