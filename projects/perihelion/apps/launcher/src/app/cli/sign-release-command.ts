import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Console, Effect, type Option } from 'effect';
import { Command, Flag } from 'effect/cli';

import { signRelease } from '#src/features/install/lib/release-signing.ts';
import { StagePlatform, StageRelease, StageVersion } from '#src/features/install/model/stage-release.ts';
import { SourceAddress } from '#src/features/install/model/stage-source.ts';

/**
 * The flags of `sign-release`.
 */
interface SignReleaseFlags {
  readonly apiVersion: number;
  readonly archive: string;
  readonly archiveAddress: Option.Option<URL>;
  readonly executable: StageRelease['executable'];
  readonly list: string;
  readonly platform: StagePlatform;
  readonly privateKey: string;
  readonly stageVersion: StageVersion;
}

/**
 * Signs a list that names one packaged Stage, and writes it into a file.
 */
const signReleaseList = Effect.fn('signReleaseList')(function* ({ apiVersion, archive, archiveAddress, executable, list, platform, privateKey, stageVersion }: SignReleaseFlags) {
  const signed = yield* signRelease(privateKey, {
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
 * `sign-release`: writes the signed list of versions for one packaged Stage.
 */
export const signReleaseCommand = Command.make(
  'sign-release',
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
    executable: Flag.String('executable').pipe(Flag.withSchema(StageRelease.fields.executable), Flag.withDescription('The path of the program inside the archive that starts the Stage')),
    list: Flag.Path('list').pipe(Flag.withDescription('The file the signed list is written into')),
    platform: Flag.String('platform').pipe(Flag.withSchema(StagePlatform), Flag.withDescription('The kind of machine the Stage runs on, as Node names its platform and processor: darwin-arm64')),
    privateKey: Flag.File('private-key', {
      mustExist: true,
    }).pipe(Flag.withDescription('The file of the private key, as create-key writes it')),
    stageVersion: Flag.String('stage-version').pipe(Flag.withSchema(StageVersion), Flag.withDescription('The version of the packaged Stage, such as 1.4.0')),
  },
  signReleaseList,
).pipe(Command.withDescription('Write the signed list of versions for one packaged Stage. Its size, unpacked size and hash are read off the archive, which is unpacked once to prove that the Launcher can'));
