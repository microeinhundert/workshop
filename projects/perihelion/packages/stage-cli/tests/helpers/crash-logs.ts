import { unindent } from '@microeinhundert/effect-kit';

/**
 * The end of the log of a test run whose Spec failed an assertion of the engine's (Unreal 5.9.0, 25 December 2026), as
 * the engine wrote it, with frames of its own taken out: a Spec that passed, the Spec that ran, the assertion, the
 * signal the engine ends itself with, and the stack, whose first frames are the engine's.
 */
export const ASSERTION_CRASH_LOG = unindent`
  [2026.12.25-08.22.18:236][623]LogAutomationController: Display: Test Completed. Result={Success} Name={starts the show with Enter, Space and the controller's lower button} Path={Perihelion.FlashWarning.starts the show with Enter, Space and the controller's lower button}
  [2026.12.25-08.22.18:310][630]LogAutomationController: Sending RunTest takes a click on either control, and keeps the focus where a click lands on neither to 28EB1D649647A27679F742893F8B3026
  [2026.12.25-08.22.18:310][631]LogAutomationController: Display: Test Started. Name={takes a click on either control, and keeps the focus where a click lands on neither} Path={Perihelion.FlashWarningInput.takes a click on either control, and keeps the focus where a click lands on neither}
  [2026.12.25-08.22.18:317][631]LogAutomationWorker: Received RunTests takes a click on either control, and keeps the focus where a click lands on neither from B397B5F0B44E79F25422C784D9C04F49
  [2026.12.25-08.22.18:330][632]LogOutputDevice: Warning:

  Script Stack (0 frames) :

  [2026.12.25-08.22.18:330][632]LogMac: Error: appError called: Assertion failed: (Index >= 0) & (Index < ArrayNum) [File:Runtime/Core/Public/Containers/Array.h] [Line: 1311]
  Array index out of bounds: 11 into an array of size 0

  [2026.12.25-08.22.18:378][632]LogMac: === Critical error: ===
  SIGSEGV: invalid attempt to access memory at address 0x3

  [2026.12.25-08.22.18:378][632]LogMac: 0x07a1f0d8 libUnrealEditor-Core.dylib!FGenericPlatformMisc::RaiseException(unsigned int)   [UnknownFile])
  0x07c52aac libUnrealEditor-Core.dylib!FDebug::CheckVerifyFailedImpl2(char const*, char const*, int, char16_t const*, ...)   [UnknownFile])
  0x06558adc libUnrealEditor-Slate.dylib!FSlateApplication::RoutePointerMoveEvent(FWidgetPath const&, FPointerEvent const&, bool)   [UnknownFile])
  0x84402094 libUnrealEditor-Perihelion.dylib!FFlashWarningInputSpec::Click(TSharedRef<SWidget, (ESPMode)1> const&)   [UnknownFile])
  0x84375124 libUnrealEditor-Perihelion.dylib!FAutomationSpecBase::FSingleExecuteLatentCommand::Update()   [UnknownFile])
  0x07c62cf4 libUnrealEditor-Core.dylib!FAutomationTestFramework::ExecuteLatentCommands()   [UnknownFile])

  [2026.12.25-08.22.18:378][632]LogExit: Executing StaticShutdownAfterError
`;

/**
 * The end of the log of a test run whose Spec read memory it does not own (Unreal 5.9.0, 20 December 2026): no
 * assertion, and the stage's own frame the first of the stack, on the line that names the time.
 */
export const BAD_ACCESS_CRASH_LOG = unindent`
  [2026.12.20-19.40.55:782][647]LogAutomationController: Display: Test Completed. Result={Success} Name={measure every face of a block drawn with a finish in metres} Path={Perihelion.PlanModel.Texture coordinates.measure every face of a block drawn with a finish in metres}
  [2026.12.20-19.40.55:784][648]LogAutomationController: Display: Test Started. Name={mirror no layout of any piece, seen from outside in Unreal's world} Path={Perihelion.PlanModel.Texture coordinates.mirror no layout of any piece, seen from outside in Unreal's world}
  [2026.12.20-19.40.55:862][649]LogMac: === Critical error: ===
  SIGSEGV: invalid attempt to access memory at address 0xb1a70d9a1f8

  [2026.12.20-19.40.55:862][649]LogMac: 0xfa4c035c libUnrealEditor-PerihelionEditor.dylib!FPlanModelSpec::MirroredTriangles(UE::Geometry::FDynamicMesh3 const&, int)   [UnknownFile])
  0x0723acf4 libUnrealEditor-Core.dylib!FAutomationTestFramework::ExecuteLatentCommands()   [UnknownFile])
`;

/**
 * The end of the log of a test run on Linux whose Spec wrote past the end of the stack (Unreal 5.9.0,
 * 30 December 2026), with the arguments of the template's frame and most frames of the engine's taken
 * out: the stack stands below a heading of its own, and each frame names its file after a single space.
 */
export const LINUX_CRASH_LOG = unindent`
  [2026.12.30-19.36.58:361][330]LogAutomationController: Display: Test Started. Name={lies over the show from its first beat on and never over the opening} Path={Perihelion.DeskOpening.programmer.lies over the show from its first beat on and never over the opening}
  [2026.12.30-19.36.58:367][331]LogAutomationWorker: Received RunTests lies over the show from its first beat on and never over the opening from 01A2C870486670FF8C7E64CA279C6B02
  CommonUnixCrashHandler: Signal=11
  [2026.12.30-19.36.58:493][332]LogCore: === Critical error: ===
  Unhandled Exception: SIGSEGV: invalid attempt to write memory at address 0x00007fff469e6268

  [2026.12.30-19.36.58:493][332]LogCore: Fatal error!

  0x00007483d2b3ebbf libUnrealEditor-Perihelion.so!Perihelion::FDesk::LookAhead() [/engine/Engine/Source/Runtime/Core/Public/Templates/SharedPointerInternals.h:479]
  0x00007483d2b3dc26 libUnrealEditor-Perihelion.so!Perihelion::FDesk::StartShow(Perihelion::FShowMoment const&, TSharedPtr<Perihelion::FWallName const, (ESPMode)1>, FString) [/stage/Source/Perihelion/Private/Stage/Desk.cpp:328]
  0x000074850eac9b54 libUnrealEditor-Core.so!FAutomationTestFramework::ExecuteLatentCommands() [/mnt/horde/++UE5/Sync/Engine/Source/Runtime/Core/Public/Misc/AutomationTest.h:641]

  [2026.12.30-19.36.58:493][332]LogExit: Executing StaticShutdownAfterError
`;

/**
 * The end of the log of a test run whose engine crashed as it loaded the
 * stage's map, before any Spec started (Unreal 5.9.0, 22 December 2026).
 */
export const LOADING_CRASH_LOG = unindent`
  [2026.12.22-20.34.47:871][  0]LogAudio: Display: Audio Device (ID: 1) registered with world 'Stage'.
  [2026.12.22-20.34.47:963][  0]LogMac: === Critical error: ===
  SIGSEGV: invalid attempt to access memory at address 0x290

  [2026.12.22-20.34.47:963][  0]LogMac: 0x83628028 libUnrealEditor-Perihelion.dylib!UPerihelionStagePart::Assemble()   [UnknownFile])
  0x172caaec libUnrealEditor-Engine.dylib!AActor::ExecuteConstruction(UE::Math::TTransform<double> const&)   [UnknownFile])
`;

/**
 * The end of the log of a run whose engine failed to compile a material (Unreal 5.9.0, 24 December 2026), put behind
 * the lines of a Spec that had ended: what failed stands below a blank line, and no frame is the stage's.
 */
export const SHADER_CRASH_LOG = unindent`
  [2026.12.23-17.02.34:102][  0]LogAutomationController: Display: Test Started. Name={stands upstage} Path={Perihelion.StageSpace.stands upstage}
  [2026.12.23-17.02.34:118][  0]LogAutomationController: Display: Test Completed. Result={Success} Name={stands upstage} Path={Perihelion.StageSpace.stands upstage}
  [2026.12.23-17.02.35:298][  0]LogMac: Error: appError called: Fatal error: [File:./Runtime/Engine/Private/ShaderCompiler/ShaderCompiler.cpp] [Line: 2374]

  Failed to compile default material /Engine/EngineMaterials/WorldGridMaterial.WorldGridMaterial!
  Shader debug info dumped to: "/stage/Saved/ShaderDebugInfo/METAL_SM6/WorldGridMaterial_73ae84f6b8116576/Default/FPerihelionConfettiVertexFactory/FPathTracingMaterialCHS/0"

  [2026.12.23-17.02.35:402][  0]LogMac: === Critical error: ===
  SIGSEGV: invalid attempt to access memory at address 0x3

  [2026.12.23-17.02.35:402][  0]LogMac: 0x07a1f0d8 libUnrealEditor-Core.dylib!FGenericPlatformMisc::RaiseException(unsigned int)   [UnknownFile])
`;

/**
 * The log of a test run whose prefix no test starts with, which the engine ends without a
 * report (`HandleRefreshTestCallback`, `AutomationCommandline.cpp`), whatever it exits with.
 */
export const UNMATCHED_TEST_LOG = unindent`
  [2026.12.23-17.02.34:102][  0]LogAutomationCommandLine: Error: No automation tests matched '^Perihelion.Nothing'
  [2026.12.23-17.02.34:104][  0]LogAutomationCommandLine: Display: ...Automation Test Queue Empty 0 tests performed.
`;

/**
 * The log of a part of a test run that the stage had no test
 * to give (`Tests/TestPart.cpp`), which ends without a report.
 */
export const IDLE_PART_LOG = unindent`
  [2026.12.23-17.02.34:102][  0]LogPerihelionTestPart: Display: This part has no test to run
`;

/**
 * The log of a test run in which a Spec passed and nothing crashed, a check the
 * engine carried on after among its lines, with a frame of the stage's in its stack.
 */
export const UNCRASHED_TEST_LOG = unindent`
  [2026.12.23-17.02.34:102][  0]LogAutomationController: Display: Test Started. Name={stands upstage} Path={Perihelion.StageSpace.stands upstage}
  [2026.12.23-17.02.34:104][  0]LogOutputDevice: Error: Ensure condition failed: bIsReady [File:Stage.cpp] [Line: 12]
  [2026.12.23-17.02.34:104][  0]LogOutputDevice: Error: 0x83628028 libUnrealEditor-Perihelion.dylib!UPerihelionStagePart::Assemble()   [UnknownFile])
  [2026.12.23-17.02.34:118][  0]LogAutomationController: Display: Test Completed. Result={Success} Name={stands upstage} Path={Perihelion.StageSpace.stands upstage}
`;
