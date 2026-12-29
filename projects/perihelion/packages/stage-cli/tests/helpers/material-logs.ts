import { unindent } from '@microeinhundert/effect-kit';
import { String } from 'effect';

/**
 * The compiler's error in {@link VERTEX_FACTORY_LOG}, in its own words.
 */
export const VERTEX_FACTORY_ERROR = String.trim(unindent`
  /stage/Shaders/ConfettiVertexFactory.ush(185,37): Shader FRayTracingDynamicGeometryConverterCS, Permutation 0, VF FPerihelionConfettiVertexFactory:
  	/Project/Perihelion/ConfettiVertexFactory.ush:185:37: error: expected ';' at end of declaration
          const float2 At = Coordinates - 0.5
                                             ^
                                             ;
`);

/**
 * The log of a run of the Generator whose confetti's vertex factory does not compile (Unreal
 * 5.9.0, 28 December 2026), as the engine wrote it, with the lines around the failure taken out
 * and the stage in `/stage`: the engine's warning with the compiler's error and a job that ended
 * without one, the Generator's own error with the same, and the summary, which holds both again.
 */
export const VERTEX_FACTORY_LOG = unindent`
  [2026.12.28-09.47.56:922][  0]LogPerihelionGenerate: Display: Running the step ShowCollection
  [2026.12.28-09.47.56:927][  0]LogPerihelionGenerate: Display: Running the step Confetti
  [2026.12.28-09.48.02:597][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Confetti.M_Confetti for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Confetti_3be901f15f983bbd/Default/FPerihelionConfettiVertexFactory/FRayTracingDynamicGeometryConverterCS/0_36f5f57a9e403100"

  /stage/Shaders/ConfettiVertexFactory.ush(185,37): Shader FRayTracingDynamicGeometryConverterCS, Permutation 0, VF FPerihelionConfettiVertexFactory:
  	/Project/Perihelion/ConfettiVertexFactory.ush:185:37: error: expected ';' at end of declaration
          const float2 At = Coordinates - 0.5
                                             ^
                                             ;
  Internal Error!
  	M_Confetti_3be901f15f983bbd/Default/StandardVelocityPipeline/FPerihelionConfettiVertexFactory/TVelocityPS<EVelocityPassMode::Velocity_Standard>/0:/Engine/Private/VelocityShader.usf|MainPixelShader VF 'FPerihelionConfettiVertexFactory' Type 'TVelocityPS<EVelocityPassMode::Velocity_Standard>' '/Engine/Private/VelocityShader.usf' Entry 'MainPixelShader' Permutation 0

  [2026.12.28-09.48.02:597][  0]LogPerihelionGenerate: Error: The step Confetti failed: The material /Game/Generated/Materials/M_Confetti.M_Confetti does not compile for METAL_SM6: Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Confetti_3be901f15f983bbd/Default/FPerihelionConfettiVertexFactory/FRayTracingDynamicGeometryConverterCS/0_36f5f57a9e403100"

  /stage/Shaders/ConfettiVertexFactory.ush(185,37): Shader FRayTracingDynamicGeometryConverterCS, Permutation 0, VF FPerihelionConfettiVertexFactory:
  	/Project/Perihelion/ConfettiVertexFactory.ush:185:37: error: expected ';' at end of declaration
          const float2 At = Coordinates - 0.5
                                             ^
                                             ;
  Internal Error!
  	M_Confetti_3be901f15f983bbd/Default/StandardVelocityPipeline/FPerihelionConfettiVertexFactory/TVelocityPS<EVelocityPassMode::Velocity_Standard>/0:/Engine/Private/VelocityShader.usf|MainPixelShader VF 'FPerihelionConfettiVertexFactory' Type 'TVelocityPS<EVelocityPassMode::Velocity_Standard>' '/Engine/Private/VelocityShader.usf' Entry 'MainPixelShader' Permutation 0
  [2026.12.28-09.48.02:597][  0]LogCore: Engine exit requested (reason: Commandlet PerihelionGenerateCommandlet_0 finished execution (result 1))
  [2026.12.28-09.48.02:597][  0]LogInit: Display: Warning/Error Summary (Unique only)
  [2026.12.28-09.48.02:597][  0]LogInit: Display: LogPerihelionGenerate: Error: The step Confetti failed: The material /Game/Generated/Materials/M_Confetti.M_Confetti does not compile for METAL_SM6: Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Confetti_3be901f15f983bbd/Default/FPerihelionConfettiVertexFactory/FRayTracingDynamicGeometryConverterCS/0_36f5f57a9e403100"

  /stage/Shaders/ConfettiVertexFactory.ush(185,37): Shader FRayTracingDynamicGeometryConverterCS, Permutation 0, VF FPerihelionConfettiVertexFactory:
  	/Project/Perihelion/ConfettiVertexFactory.ush:185:37: error: expected ';' at end of declaration
          const float2 At = Coordinates - 0.5
                                             ^
                                             ;
  Internal Error!
  	M_Confetti_3be901f15f983bbd/Default/StandardVelocityPipeline/FPerihelionConfettiVertexFactory/TVelocityPS<EVelocityPassMode::Velocity_Standard>/0:/Engine/Private/VelocityShader.usf|MainPixelShader VF 'FPerihelionConfettiVertexFactory' Type 'TVelocityPS<EVelocityPassMode::Velocity_Standard>' '/Engine/Private/VelocityShader.usf' Entry 'MainPixelShader' Permutation 0
  [2026.12.28-09.48.02:597][  0]LogInit: Display: LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Confetti.M_Confetti for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Confetti_3be901f15f983bbd/Default/FPerihelionConfettiVertexFactory/FRayTracingDynamicGeometryConverterCS/0_36f5f57a9e403100"

  /stage/Shaders/ConfettiVertexFactory.ush(185,37): Shader FRayTracingDynamicGeometryConverterCS, Permutation 0, VF FPerihelionConfettiVertexFactory:
  	/Project/Perihelion/ConfettiVertexFactory.ush:185:37: error: expected ';' at end of declaration
          const float2 At = Coordinates - 0.5
                                             ^
                                             ;
  Internal Error!
  	M_Confetti_3be901f15f983bbd/Default/StandardVelocityPipeline/FPerihelionConfettiVertexFactory/TVelocityPS<EVelocityPassMode::Velocity_Standard>/0:/Engine/Private/VelocityShader.usf|MainPixelShader VF 'FPerihelionConfettiVertexFactory' Type 'TVelocityPS<EVelocityPassMode::Velocity_Standard>' '/Engine/Private/VelocityShader.usf' Entry 'MainPixelShader' Permutation 0

  [2026.12.28-09.48.02:597][  0]LogInit: Display: Commandlet->Main return this error code: 1
  [2026.12.28-09.48.02:597][  0]LogInit: Display: With 1 error(s), 1 warning(s)
`;

/**
 * The compiler's error in {@link BROKEN_INCLUDE_LOG}, in its own words, for the first material it breaks.
 */
export const BROKEN_INCLUDE_ERROR = String.trim(unindent`
  /stage/Shaders/ShowState.ush(111,13): Shader FLumenCardPS, Permutation 0, VF FLocalVertexFactory:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
`);

/**
 * The log of a run of the Generator whose materials all include a file that does not compile (Unreal 5.9.0, 28 December
 * 2026), as the engine wrote it, cut as {@link VERTEX_FACTORY_LOG} is and with seven of its ten materials taken out:
 * the engine names each material, two of them instances, and the Generator the first alone.
 */
export const BROKEN_INCLUDE_LOG = unindent`
  [2026.12.28-10.12.26:716][  0]LogPerihelionGenerate: Display: Running the step ShowCollection
  [2026.12.28-10.12.26:721][  0]LogPerihelionGenerate: Display: Running the step ScreenAtlas
  [2026.12.28-10.12.26:722][  0]LogPerihelionGenerate: Display: Running the step Textures
  [2026.12.28-10.12.28:962][  0]LogPerihelionGenerate: Display: Running the step Materials
  [2026.12.28-10.13.08:596][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_LensGlass.MI_Finish_LensGlass) for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_5ee730ff0ed51bd5/Default/FLocalVertexFactory/FLumenCardPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FLumenCardPS, Permutation 0, VF FLocalVertexFactory:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_5ee730ff0ed51bd5/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0

  [2026.12.28-10.13.09:647][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_WaveformScreen.MI_Finish_WaveformScreen) for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_7c583598435ecdeb/Default/FTextureGraphMaterialShaderPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FTextureGraphMaterialShaderPS, Permutation 0, VF None:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_7c583598435ecdeb/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0

  [2026.12.28-10.13.11:736][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Led.M_Led for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Led_964dff0b741aa425/Default/FTextureGraphMaterialShaderPS/0_678e008a3aa3332d"

  /stage/Shaders/ShowState.ush(111,13): Shader FTextureGraphMaterialShaderPS, Permutation 0, VF None:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;

  [2026.12.28-10.13.13:986][  0]LogPerihelionGenerate: Error: The step Materials failed: The material /Game/Generated/Materials/MI_Finish_LensGlass.MI_Finish_LensGlass does not compile for METAL_SM6: Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_5ee730ff0ed51bd5/Default/FLocalVertexFactory/FLumenCardPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FLumenCardPS, Permutation 0, VF FLocalVertexFactory:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_5ee730ff0ed51bd5/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0
  [2026.12.28-10.13.13:986][  0]LogCore: Engine exit requested (reason: Commandlet PerihelionGenerateCommandlet_0 finished execution (result 1))
  [2026.12.28-10.13.13:986][  0]LogInit: Display: Warning/Error Summary (Unique only)
  [2026.12.28-10.13.13:986][  0]LogInit: Display: LogPerihelionGenerate: Error: The step Materials failed: The material /Game/Generated/Materials/MI_Finish_LensGlass.MI_Finish_LensGlass does not compile for METAL_SM6: Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_5ee730ff0ed51bd5/Default/FLocalVertexFactory/FLumenCardPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FLumenCardPS, Permutation 0, VF FLocalVertexFactory:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_5ee730ff0ed51bd5/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0
  [2026.12.28-10.13.13:986][  0]LogInit: Display: LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_LensGlass.MI_Finish_LensGlass) for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_5ee730ff0ed51bd5/Default/FLocalVertexFactory/FLumenCardPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FLumenCardPS, Permutation 0, VF FLocalVertexFactory:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_5ee730ff0ed51bd5/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0

  [2026.12.28-10.13.13:986][  0]LogInit: Display: LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_WaveformScreen.MI_Finish_WaveformScreen) for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Finish_7c583598435ecdeb/Default/FTextureGraphMaterialShaderPS/0_148e2a25636b3d30"

  /stage/Shaders/ShowState.ush(111,13): Shader FTextureGraphMaterialShaderPS, Permutation 0, VF None:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;
  Internal Error!
  	M_Finish_7c583598435ecdeb/Default/AnisotropyPipeline/FLocalVertexFactory/FAnisotropyVS/0:/Engine/Private/AnisotropyPassShader.usf|MainVertexShader VF 'FLocalVertexFactory' Type 'FAnisotropyVS' '/Engine/Private/AnisotropyPassShader.usf' Entry 'MainVertexShader' Permutation 0

  [2026.12.28-10.13.13:986][  0]LogInit: Display: LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Led.M_Led for platform SF_METAL_SM6, Default Material will be used in game.
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/M_Led_964dff0b741aa425/Default/FTextureGraphMaterialShaderPS/0_678e008a3aa3332d"

  /stage/Shaders/ShowState.ush(111,13): Shader FTextureGraphMaterialShaderPS, Permutation 0, VF None:
  	/Project/Perihelion/ShowState.ush:111:13: error: expected ';' after return statement
          return Show
                     ^
                     ;

  [2026.12.28-10.13.13:986][  0]LogInit: Display: Commandlet->Main return this error code: 1
  [2026.12.28-10.13.13:986][  0]LogInit: Display: With 1 error(s), 10 warning(s)
`;
