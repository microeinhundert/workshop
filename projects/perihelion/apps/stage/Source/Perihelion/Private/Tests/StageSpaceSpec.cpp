#include "Misc/AutomationTest.h"

#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The stage plan's places and directions carried into Unreal's world: other axes, the other handedness, centimetres.
 */
BEGIN_DEFINE_SPEC(FStageSpaceSpec, "Perihelion.StageSpace", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStageSpaceSpec)

void FStageSpaceSpec::Define()
{
	Describe(TEXT("Position"), [this]() {
		It(TEXT("places the stage upstage of the audience, along +X"), [this]() {
			// The LED wall stands 16.9 m upstage, at z = -16.9 on the stage plan.
			TestEqual(TEXT("LED wall"), Perihelion::StageSpace::Position(FVector(0.0, 0.0, -16.9)), FVector(1690.0, 0.0, 0.0));
		});

		It(TEXT("keeps the audience's right at +Y"), [this]() {
			TestEqual(TEXT("Right wing"), Perihelion::StageSpace::Position(FVector(15.6, 0.0, 0.0)), FVector(0.0, 1560.0, 0.0));
		});

		It(TEXT("lifts the plan's height to +Z, in centimetres"), [this]() {
			TestEqual(TEXT("LED wall centre"), Perihelion::StageSpace::Position(FVector(0.0, 10.0, 0.0)), FVector(0.0, 0.0, 1000.0));
		});
	});

	Describe(TEXT("Direction"), [this]() {
		It(TEXT("keeps a direction's length"), [this]() {
			const FVector Aim(0.032, 1.0, 0.34);

			TestEqual(TEXT("Length"), Perihelion::StageSpace::Direction(Aim).Size(), Aim.Size(), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("turns the plan's right-handed axes into Unreal's left-handed ones"), [this]() {
			const FVector Right = Perihelion::StageSpace::Direction(FVector::XAxisVector);
			const FVector Up = Perihelion::StageSpace::Direction(FVector::YAxisVector);
			const FVector TowardAudience = Perihelion::StageSpace::Direction(FVector::ZAxisVector);

			TestEqual(TEXT("Right cross up"), FVector::CrossProduct(Right, Up), -TowardAudience);
		});
	});

	Describe(TEXT("PlanPosition"), [this]() {
		It(TEXT("brings a place in the world back to where it stands on the plan"), [this]() {
			// The Floor View's camera, 34 m from the plan's zero line and 2.58 m up, 1 m to the audience's right.
			TestEqual(TEXT("The Floor's camera"), Perihelion::StageSpace::PlanPosition(FVector(-3400.0, 100.0, 258.0)), FVector(1.0, 2.58, 34.0));
		});
	});

	Describe(TEXT("PlanDirection"), [this]() {
		It(TEXT("brings a look upstage back to the plan's -z"), [this]() {
			TestEqual(TEXT("Upstage"), Perihelion::StageSpace::PlanDirection(FVector::XAxisVector), -FVector::ZAxisVector);
		});
	});

	Describe(TEXT("Rotation"), [this]() {
		It(TEXT("turns the audience's right a quarter about up onto upstage"), [this]() {
			// A quarter turn about the plan's up axis carries +x (the audience's right) onto -z (upstage), which Unreal
			// calls +X.
			const FQuat QuarterAboutUp(FVector::YAxisVector, UE_DOUBLE_HALF_PI);

			const FVector Turned = Perihelion::StageSpace::Rotation(QuarterAboutUp).RotateVector(Perihelion::StageSpace::Direction(FVector::XAxisVector));

			TestEqual(TEXT("Turned right"), Turned, FVector(1.0, 0.0, 0.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("turns up a quarter about the audience's right onto toward the audience"), [this]() {
			// A quarter turn about the plan's x axis carries +y (up) onto +z (toward the audience), which Unreal calls
			// -X.
			const FQuat QuarterAboutRight(FVector::XAxisVector, UE_DOUBLE_HALF_PI);

			const FVector Turned = Perihelion::StageSpace::Rotation(QuarterAboutRight).RotateVector(Perihelion::StageSpace::Direction(FVector::YAxisVector));

			TestEqual(TEXT("Turned up"), Turned, FVector(-1.0, 0.0, 0.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});

		It(TEXT("turns any converted direction as the plan's turn turns the plan's direction"), [this]() {
			const FQuat Turn = FQuat(FVector(0.3, -0.8, 0.52).GetSafeNormal(), 1.17);
			const FVector Aim(0.032, 1.0, 0.34);

			const FVector Converted = Perihelion::StageSpace::Rotation(Turn).RotateVector(Perihelion::StageSpace::Direction(Aim));

			TestEqual(TEXT("Converted turn"), Converted, Perihelion::StageSpace::Direction(Turn.RotateVector(Aim)), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});
	});

	Describe(TEXT("Scale"), [this]() {
		It(TEXT("swaps a scale's axes as a direction's, without a sign"), [this]() {
			TestEqual(TEXT("Scale"), Perihelion::StageSpace::Scale(FVector(1.0, 2.0, 3.0)), FVector(3.0, 1.0, 2.0));
		});
	});

	Describe(TEXT("Size"), [this]() {
		It(TEXT("models a 26 m wide, 17 m high, 0.3 m deep wall 30 cm along X, 2600 cm along Y and 1700 cm along Z"), [this]() {
			TestEqual(TEXT("Size"), Perihelion::StageSpace::Size(FVector(26.0, 17.0, 0.3)), FVector(30.0, 2600.0, 1700.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});
	});

	Describe(TEXT("Transform"), [this]() {
		It(TEXT("places a converted position where the plan's transform places the plan's position"), [this]() {
			// Scaling (1, 0, 0) by (2, 1, 1) gives (2, 0, 0), a quarter turn about +y gives (0, 0, -2), and moving by
			// (1, 2, 3) gives (1, 2, 1) m on the plan.
			const FTransform Plan(FQuat(FVector::YAxisVector, UE_DOUBLE_HALF_PI), FVector(1.0, 2.0, 3.0), FVector(2.0, 1.0, 1.0));

			const FVector Placed = Perihelion::StageSpace::Transform(Plan).TransformPosition(Perihelion::StageSpace::Position(FVector(1.0, 0.0, 0.0)));

			TestEqual(TEXT("Placed"), Placed, FVector(-100.0, 100.0, 200.0), UE_DOUBLE_KINDA_SMALL_NUMBER);
		});
	});
}

#endif
