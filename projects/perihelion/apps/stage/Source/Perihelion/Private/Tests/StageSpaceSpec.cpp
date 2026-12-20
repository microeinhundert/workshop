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

	Describe(TEXT("Rotation"), [this]() {
		It(TEXT("carries a quarter turn about the original's up axis from stage right to upstage"), [this]() {
			// three.js turns +x a quarter about +y onto -z, the original's upstage, which Unreal calls +X (the port plan's check case).
			const FQuat QuarterAboutUp(FVector::YAxisVector, UE_DOUBLE_HALF_PI);

			const FVector Turned = Perihelion::StageSpace::Rotation(QuarterAboutUp).RotateVector(Perihelion::StageSpace::Direction(FVector::XAxisVector));

			TestEqual(TEXT("Turned stage right"), Turned, FVector(1.0, 0.0, 0.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("carries a quarter turn about the original's x axis from up toward the audience"), [this]() {
			// three.js turns +y a quarter about +x onto +z, toward the audience, which Unreal calls -X.
			const FQuat QuarterAboutRight(FVector::XAxisVector, UE_DOUBLE_HALF_PI);

			const FVector Turned = Perihelion::StageSpace::Rotation(QuarterAboutRight).RotateVector(Perihelion::StageSpace::Direction(FVector::YAxisVector));

			TestEqual(TEXT("Turned up"), Turned, FVector(-1.0, 0.0, 0.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("turns any carried direction as the original's turn turns the original one"), [this]() {
			const FQuat Original = FQuat(FVector(0.3, -0.8, 0.52).GetSafeNormal(), 1.17);
			const FVector Aim(0.032, 1.0, 0.34);

			const FVector Carried = Perihelion::StageSpace::Rotation(Original).RotateVector(Perihelion::StageSpace::Direction(Aim));

			TestEqual(TEXT("Carried turn"), Carried, Perihelion::StageSpace::Direction(Original.RotateVector(Aim)), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});
	});

	Describe(TEXT("Scale"), [this]() {
		It(TEXT("swaps a size's axes as a direction's, without a sign"), [this]() {
			TestEqual(TEXT("Scale"), Perihelion::StageSpace::Scale(FVector(1.0, 2.0, 3.0)), FVector(3.0, 1.0, 2.0));
		});
	});

	Describe(TEXT("Transform"), [this]() {
		It(TEXT("places a carried position where the original's transform places the original one"), [this]() {
			// three.js scales (1, 0, 0) by (2, 1, 1) to (2, 0, 0), turns it a quarter about +y to (0, 0, -2) and moves it by (1, 2, 3) to (1, 2, 1) m.
			const FTransform Original(FQuat(FVector::YAxisVector, UE_DOUBLE_HALF_PI), FVector(1.0, 2.0, 3.0), FVector(2.0, 1.0, 1.0));

			const FVector Placed = Perihelion::StageSpace::Transform(Original).TransformPosition(Perihelion::StageSpace::Position(FVector(1.0, 0.0, 0.0)));

			TestEqual(TEXT("Placed"), Placed, FVector(-100.0, 100.0, 200.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});
	});
}

#endif
