import { unindent } from '@microeinhundert/effect-kit';
import { String } from 'effect';

/**
 * The compiler's errors in {@link STRUCT_CHOICE_LOG}, as the engine puts them into its log below the count of them.
 */
export const STRUCT_CHOICE_ERRORS = String.trim(unindent`
  /stage/Shaders/StageDrawingLayer.ush(141,80): Shader FScreenDrawingCS, Permutation 0, VF None:
  	/Project/Perihelion/StageDrawingLayer.ush:141:80: error: conditional operator only supports results with numeric scalar, vector, or matrix types.
          return StageStrongest(StageDrawingWhole(StageStrongest(Beside.Cover) > 0.0001 ? Beside : Light));
                                                                                        ^
`);

/**
 * The end of the log of a run whose global shader chooses between two structs with `?:` (Unreal 5.9.0, 27 December
 * 2026), as the engine wrote it, with frames of its own taken out and the stage in `/stage`: the compiler's error in
 * the text of a fatal error, and the crash the engine ends itself with.
 */
export const STRUCT_CHOICE_LOG = unindent`
  [2026.12.27-09.11.41:687][  0]LogCookGlobalShaders: Cooking Global Shaders...
  [2026.12.27-09.11.42:751][  0]LogWGSLShaderCompiler: WGSL: Tint in process: ue_tint api 3; dawn tree 138567963b8f5092d17dbe6114d0b2a1112e8a89; spirv-tools tree a6e7f62d3ef2e0a159c1b9ac9e9ed9e56961d42b
  [2026.12.27-09.11.45:125][  0]LogOutputDevice: Warning:

  Script Stack (0 frames) :

  [2026.12.27-09.11.45:125][  0]LogMac: Error: appError called: Fatal error: [File:./Runtime/Engine/Private/ShaderCompiler/ShaderCompilerEditor.cpp] [Line: 605]
  1 errors encountered compiling global shaders for platform METAL_SM6:
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/Global/FScreenDrawingCS/0"

  /stage/Shaders/StageDrawingLayer.ush(141,80): Shader FScreenDrawingCS, Permutation 0, VF None:
  	/Project/Perihelion/StageDrawingLayer.ush:141:80: error: conditional operator only supports results with numeric scalar, vector, or matrix types.
          return StageStrongest(StageDrawingWhole(StageStrongest(Beside.Cover) > 0.0001 ? Beside : Light));
                                                                                        ^



  [2026.12.27-09.11.45:218][  0]LogMac: === Critical error: ===
  SIGSEGV: invalid attempt to access memory at address 0x3

  [2026.12.27-09.11.45:218][  0]LogMac: 0x1bf9abd8 libUnrealEditor-Engine.dylib!FShaderJobCache::AddToCacheAndProcessPending(FShaderCommonCompileJob*)::$_0::operator()() const   [UnknownFile])
  0x1b22f9e0 libUnrealEditor-Engine.dylib!ProcessCompiledGlobalShaders(TArray<TRefCountPtr<FShaderCommonCompileJob>, TSizedDefaultAllocator<32>> const&)   [UnknownFile])
  0x12658f04 libUnrealEditor-UnrealEd.dylib!UCookGlobalShadersCommandlet::CookGlobalShaders() const   [UnknownFile])

  [2026.12.27-09.11.45:219][  0]LogExit: Executing StaticShutdownAfterError
`;

/**
 * The end of the log of a run whose global shaders all compiled (Unreal 5.9.0, 27 December 2026), as the engine wrote
 * it, with most of its statistics taken out.
 */
export const COMPILED_LOG = unindent`
  [2026.12.27-09.12.09:647][  0]LogCookGlobalShaders: Cooking Global Shaders...
  [2026.12.27-09.12.13:248][  0]LogShaderCompilers: Display: === FShaderJobCache stats ===
  [2026.12.27-09.12.13:248][  0]LogShaderCompilers: Display: Total job queries 54, among them cache hits 0 (0.00%), DDC hits 0 (0.00%), Duplicates 0 (0.00%)
  [2026.12.27-09.12.13:248][  0]LogShaderCompilers: Display: Shaders Compiled: 54
  [2026.12.27-09.12.13:248][  0]LogCookGlobalShaders: Complete
  [2026.12.27-09.12.13:248][  0]LogInit: Display: Success - 0 error(s), 0 warning(s)
`;
