#include "Misc/AutomationTest.h"

#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FStageSpaceSpec, "Perihelion.StageSpace", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStageSpaceSpec)

void FStageSpaceSpec::Define()
{
	Describe(TEXT("Position"), [this]() {
		It(TEXT("places the stage upstage of the audience, along +X"), [this]() {
			// The original's LED wall stands 16.9 m upstage, at z = -16.9.
			TestEqual(TEXT("LED wall"), Perihelion::StageSpace::Position(FVector(0.0, 0.0, -16.9)), FVector(1690.0, 0.0, 0.0));
		});

		It(TEXT("keeps stage right of the audience at +Y"), [this]() {
			TestEqual(TEXT("Right wing"), Perihelion::StageSpace::Position(FVector(15.6, 0.0, 0.0)), FVector(0.0, 1560.0, 0.0));
		});

		It(TEXT("lifts the original's height to +Z, in centimetres"), [this]() {
			TestEqual(TEXT("LED wall centre"), Perihelion::StageSpace::Position(FVector(0.0, 10.0, 0.0)), FVector(0.0, 0.0, 1000.0));
		});
	});

	Describe(TEXT("Direction"), [this]() {
		It(TEXT("keeps a direction's length"), [this]() {
			const FVector Original(0.032, 1.0, 0.34);

			TestEqual(TEXT("Length"), Perihelion::StageSpace::Direction(Original).Size(), Original.Size(), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("turns the original's right-handed axes into Unreal's left-handed ones"), [this]() {
			const FVector Right = Perihelion::StageSpace::Direction(FVector::XAxisVector);
			const FVector Up = Perihelion::StageSpace::Direction(FVector::YAxisVector);
			const FVector TowardAudience = Perihelion::StageSpace::Direction(FVector::ZAxisVector);

			TestEqual(TEXT("Right cross up"), FVector::CrossProduct(Right, Up), -TowardAudience);
		});
	});
}

#endif
