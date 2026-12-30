import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { analysedArguments, commandWords, dependencyFileOf, isProjectSource } from '#src/features/source-lint/model/compile-database.ts';

/**
 * The stage project's folder in the examples.
 */
const ROOT = '/work/stage';

describe('Compile database', () => {
  it('isProjectSource keeps the C++ sources below the project’s Source/ and nothing the engine or the reflection tool owns', () => {
    const files = [
      '/work/stage/Source/Perihelion/Private/Score/Cues.cpp',
      '/work/stage/Source/PerihelionEditor/Private/Tests/PlanModelSpec.cpp',
      '/work/stage/Intermediate/Build/Mac/UnrealEditor/Inc/Perihelion/UHT/PerihelionStage.gen.cpp',
      '/work/stage/Source/Perihelion/Public/Score.h',
      '/engine/Engine/Source/Runtime/Core/Private/Misc/Optional.cpp',
      '/work/stage-other/Source/Perihelion/Private/Cues.cpp',
    ];

    assert.deepStrictEqual(Array.filter(files, isProjectSource(ROOT)), ['/work/stage/Source/Perihelion/Private/Score/Cues.cpp', '/work/stage/Source/PerihelionEditor/Private/Tests/PlanModelSpec.cpp']);
  });

  it('commandWords splits a command and a response file line at spaces outside quotes, and drops the quotes', () => {
    assert.deepStrictEqual(commandWords('"/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++" @"../Intermediate/Cues.cpp.o.rsp"'), [
      '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++',
      '@../Intermediate/Cues.cpp.o.rsp',
    ]);

    assert.deepStrictEqual(commandWords('-isysroot "/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk"'), [
      '-isysroot',
      '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk',
    ]);
    assert.deepStrictEqual(commandWords('-I"Runtime/Core/Public"  -MD -MF"/work/a b.d"'), ['-IRuntime/Core/Public', '-MD', '-MF/work/a b.d']);
    assert.deepStrictEqual(commandWords(''), []);
  });

  it('commandWords reads a whole response file: a line break, a carriage return or a tab ends a word as a space does', () => {
    assert.deepStrictEqual(commandWords('-c\r\n-pipe\n-I"Runtime/Core/Public"\t-x objective-c++\n"/work/My Stage/Source/Cues.cpp"\n'), ['-c', '-pipe', '-IRuntime/Core/Public', '-x', 'objective-c++', '/work/My Stage/Source/Cues.cpp']);
  });

  it('analysedArguments keeps what decides the parse (includes, defines, language, standard, target, SDK) and drops what only the build or Xcode’s compiler needs', () => {
    const words = [
      '-c',
      '-pipe',
      '-IRuntime/Core/Public',
      '-isystemThirdParty/AtomicQueue',
      '-Wall',
      '-Werror',
      '-Wshadow',
      '-fdiagnostics-absolute-paths',
      '-fdiagnostics-color',
      '-DPLATFORM_EXCEPTIONS_DISABLED=0',
      '-fno-rtti',
      '-target',
      'arm64-apple-macos14.00',
      '-isysroot',
      '/SDKs/MacOSX.sdk',
      '-include-pch',
      '/work/stage/Intermediate/SharedPCH.UnrealEd.h.gch',
      '-include',
      '/work/stage/Intermediate/Definitions.Perihelion.h',
      '-x',
      'objective-c++',
      '-std=c++20',
      '-Xclang',
      '-fno-pch-timestamp',
      '-fpch-validate-input-files-content',
      '-fpch-instantiate-templates',
      '-stdlib=libc++',
      '/work/stage/Source/Perihelion/Private/Score/Cues.cpp',
      '-MD',
      '-MF/work/stage/Intermediate/Cues.cpp.d',
      '-o',
      '/work/stage/Intermediate/Cues.cpp.o',
    ];

    assert.deepStrictEqual(analysedArguments(words), [
      '-IRuntime/Core/Public',
      '-isystemThirdParty/AtomicQueue',
      '-Wall',
      '-Wshadow',
      '-fdiagnostics-absolute-paths',
      '-DPLATFORM_EXCEPTIONS_DISABLED=0',
      '-fno-rtti',
      '-target',
      'arm64-apple-macos14.00',
      '-isysroot',
      '/SDKs/MacOSX.sdk',
      '-include',
      '/work/stage/Intermediate/Definitions.Perihelion.h',
      '-x',
      'objective-c++',
      '-std=c++20',
      '-stdlib=libc++',
      '/work/stage/Source/Perihelion/Private/Score/Cues.cpp',
    ]);
  });

  it('dependencyFileOf gives the dependency file a command writes, joined with its flag or the word after it, and none for a command that writes none', () => {
    assert.deepStrictEqual(dependencyFileOf(['-MD', '-MF/work/a b/Cues.cpp.d', '-o', 'Cues.cpp.o']), Option.some('/work/a b/Cues.cpp.d'));
    assert.deepStrictEqual(dependencyFileOf(['-MD', '-MF', '/work/Cues.cpp.d']), Option.some('/work/Cues.cpp.d'));
    assert.deepStrictEqual(dependencyFileOf(['-MD', '-o', 'Cues.cpp.o']), Option.none());
    assert.deepStrictEqual(dependencyFileOf(['-MF']), Option.none());
  });

  it('analysedArguments keeps an -Xclang that passes something the analysis needs', () => {
    assert.deepStrictEqual(analysedArguments(['-Xclang', '-fno-pch-timestamp', '-Xclang', '-fexperimental-new-pass-manager']), ['-Xclang', '-fexperimental-new-pass-manager']);
  });

  it('analysedArguments leaves out the headers of the compiler the engine ships for Linux, and keeps the other system headers', () => {
    const words = ['-isystem/sdk/include/c++/v1', '-isystem', '/sdk/lib/clang/20/include', '-isystem/sdk/lib/clang/20/include', '-isystem', '/sdk/usr/include', 'Cues.cpp'];

    assert.deepStrictEqual(analysedArguments(words), ['-isystem/sdk/include/c++/v1', '-isystem', '/sdk/usr/include', 'Cues.cpp']);
  });
});
