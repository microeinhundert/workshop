#include "Misc/AutomationTest.h"

#include "Stage/MaterialFallbacks.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which materials the stage names as drawn with the engine's default one, each once over a run.
 */
BEGIN_DEFINE_SPEC(FMaterialFallbacksSpec, "Perihelion.MaterialFallbacks", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FMaterialFallbacksSpec)

void FMaterialFallbacksSpec::Define()
{
	using namespace Perihelion::MaterialFallbacks;

	It(TEXT("names each material that failed to compile, in order, and none that compiled or is still compiling"), [this]() {
		const TPair<FString, ECompile> Materials[] = {
			{TEXT("/Game/Generated/Materials/M_LaserBeam.M_LaserBeam"), ECompile::Failed},
			{TEXT("/Game/Generated/Materials/M_Led.M_Led"), ECompile::Compiled},
			{TEXT("/Game/Generated/Materials/M_Beam.M_Beam"), ECompile::Pending},
			{TEXT("/Game/Generated/Materials/M_Haze.M_Haze"), ECompile::Failed},
			{TEXT("/Game/Generated/Materials/M_LaserBeam.M_LaserBeam"), ECompile::Failed},
		};
		TSet<FString> Reported;

		TestEqual(TEXT("The failed, in order, once each"), NewlyFailed(Materials, Reported), TArray<FString>{TEXT("/Game/Generated/Materials/M_Haze.M_Haze"), TEXT("/Game/Generated/Materials/M_LaserBeam.M_LaserBeam")});
		TestEqual(TEXT("Reported"), Reported.Num(), 2);
	});

	It(TEXT("names a material once, though every later look finds it failed again"), [this]() {
		TSet<FString> Reported;
		const TPair<FString, ECompile> First[] = {{TEXT("/Game/A.A"), ECompile::Failed}};
		const TPair<FString, ECompile> Later[] = {{TEXT("/Game/A.A"), ECompile::Failed}, {TEXT("/Game/B.B"), ECompile::Failed}};

		TestEqual(TEXT("The first look"), NewlyFailed(First, Reported), TArray<FString>{TEXT("/Game/A.A")});
		TestEqual(TEXT("A later look"), NewlyFailed(Later, Reported), TArray<FString>{TEXT("/Game/B.B")});
		TestEqual(TEXT("A look that finds nothing new"), NewlyFailed(Later, Reported), TArray<FString>());
	});
}

#endif
