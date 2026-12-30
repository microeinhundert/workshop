import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { includedFiles } from '#src/features/source-lint/model/dependency-file.ts';

/**
 * The folder whose files are asked for in the examples.
 */
const ROOT = '/work/stage';

/**
 * A dependency file of the given lines, as clang writes one: every line but the last ends in a backslash.
 */
const dependencyFile = (lines: readonly string[]) => {
  return `${Array.join(lines, ' \\\n  ')}\n`;
};

describe('Dependency file', () => {
  it('includedFiles gives the files below the folder, the source among them, and neither the object file nor the engine’s', () => {
    const text = dependencyFile([
      '/work/stage/Intermediate/Build/Mac/arm64/UnrealEditor/Development/Perihelion/PropsLayout.cpp.o:',
      '/work/stage/Source/Perihelion/Private/Props/PropsLayout.cpp',
      '/Users/Shared/Epic\\ Games/UE_5.9/Engine/Source/Runtime/Core/Public/CoreTypes.h',
      'Runtime/GeometryCore/Public/BoxTypes.h Runtime/Core/Public/Math/Box.h',
      '/work/stage-other/Source/Perihelion/Public/PropsLayout.h',
      '/work/stage/Source/Perihelion/Public/PropsLayout.h',
    ]);

    assert.deepStrictEqual(includedFiles(text, ROOT), ['/work/stage/Source/Perihelion/Private/Props/PropsLayout.cpp', '/work/stage/Source/Perihelion/Public/PropsLayout.h']);
  });

  it('includedFiles reads every file of a line that names several', () => {
    const text = dependencyFile(['Cues.o: /work/stage/Source/Cues.cpp', '/work/stage/Source/A.h /engine/B.h /work/stage/Source/C.h']);

    assert.deepStrictEqual(includedFiles(text, ROOT), ['/work/stage/Source/Cues.cpp', '/work/stage/Source/A.h', '/work/stage/Source/C.h']);
  });

  it('includedFiles gives a name as it is on the disk, where make asks for a space, a # and a $ in it to be escaped', () => {
    const text = dependencyFile(['Cues.o:', '/work/my\\ \\#1\\ $$stage/Source/The\\ Cues.h']);

    assert.deepStrictEqual(includedFiles(text, '/work/my #1 $stage'), ['/work/my #1 $stage/Source/The Cues.h']);
  });
});
