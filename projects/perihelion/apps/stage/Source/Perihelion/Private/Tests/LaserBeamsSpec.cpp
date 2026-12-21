#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "LaserBeams.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "Score.h"
#include "StagePart.h"
#include "StageSpace.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FLaserBeamsSpec, "Perihelion.LaserBeams", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A millimetre, in metres. */
static constexpr double Millimetre = 0.001;

/** The world the stage stands in while a test runs. */
UWorld* World = nullptr;

/** The stage, built from the Generator's meshes. */
APerihelionStage* Stage = nullptr;

/** The angle between two directions, degrees. */
static double DegreesBetween(const FVector& A, const FVector& B)
{
	return FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(A.GetSafeNormal().Dot(B.GetSafeNormal()), -1.0, 1.0)));
}

/** How far a point of the stage plan lies from the nearest surface of the hall a beam can end on, metres. */
static double FromHallSurface(const FVector& Point)
{
	using namespace Perihelion::VenueLayout;

	const double Ground = Point.Z < RakeStart ? 0.0 : (Point.Z - RakeStart) * RakeSlope;
	const bool bOverDeck = FMath::Abs(Point.X) <= PlatformWidth / 2.0 && FMath::Abs(Point.Z - PlatformCentreZ) <= PlatformDepth / 2.0;

	const double Distances[] = {FMath::Abs(FMath::Abs(Point.X) - SideWall), FMath::Abs(Point.Y - CeilingHeight), FMath::Abs(Point.Z - BackWall), FMath::Abs(Point.Z - UpstageEnd), FMath::Abs(Point.Y - Ground)};
	double Nearest = TNumericLimits<double>::Max();

	for (const double Distance : Distances)
	{
		Nearest = FMath::Min(Nearest, Distance);
	}

	if (bOverDeck)
	{
		Nearest = FMath::Min(Nearest, FMath::Abs(Point.Y - DeckTop));
	}

	return Nearest;
}

/** Whether a point of the stage plan lies inside the hall, with a millimetre's give. */
static bool IsInHall(const FVector& Point)
{
	using namespace Perihelion::VenueLayout;

	return FMath::Abs(Point.X) <= SideWall + Millimetre && Point.Y >= -Millimetre && Point.Y <= CeilingHeight + Millimetre && Point.Z >= UpstageEnd - Millimetre && Point.Z <= BackWall + Millimetre;
}

/** The direction a beam's pan and tilt name: pan about the up axis from the audience (+z) toward +x, then tilt up from level. */
static FVector Named(const double Pan, const double Tilt)
{
	// Level, the bearing is (sin pan, 0, cos pan); the tilt raises it by tan tilt per unit of level run.
	return FVector(FMath::Sin(FMath::DegreesToRadians(Pan)), FMath::Tan(FMath::DegreesToRadians(Tilt)), FMath::Cos(FMath::DegreesToRadians(Pan))).GetSafeNormal();
}

END_DEFINE_SPEC(FLaserBeamsSpec)

void FLaserBeamsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("ReachInHall"), [this]() {
		It(TEXT("meets the ceiling straight up"), [this]() {
			TestNearlyEqual(TEXT("reach, m"), LaserBeams::ReachInHall(FVector(0.0, 1.0, 20.0), FVector(0.0, 1.0, 0.0)), VenueLayout::CeilingHeight - 1.0, Millimetre);
		});

		It(TEXT("meets the rake of the rear stalls, level from a metre up"), [this]() {
			// The rake rises 7.6 cm per metre from z 49, so it reaches a metre up 13.16 m behind its start.
			TestNearlyEqual(TEXT("reach, m"), LaserBeams::ReachInHall(FVector(0.0, 1.0, 10.0), FVector(0.0, 0.0, 1.0)), VenueLayout::RakeStart + 1.0 / VenueLayout::RakeSlope - 10.0, Millimetre);
		});

		It(TEXT("meets a side wall"), [this]() {
			TestNearlyEqual(TEXT("reach, m"), LaserBeams::ReachInHall(FVector(3.0, 5.0, 10.0), FVector(1.0, 0.0, 0.0)), VenueLayout::SideWall - 3.0, Millimetre);
		});

		It(TEXT("meets the LED wall's face from in front of it, and passes beside it to the upstage end"), [this]() {
			const VenueLayout::FPanel Wall = VenueLayout::LedWall();
			TestNearlyEqual(TEXT("onto the wall, m"), LaserBeams::ReachInHall(FVector(0.0, Wall.Centre.Y, 0.0), FVector(0.0, 0.0, -1.0)), -Wall.Centre.Z, Millimetre);
			TestNearlyEqual(TEXT("over the wall, m"), LaserBeams::ReachInHall(FVector(0.0, Wall.Centre.Y + Wall.Height, 0.0), FVector(0.0, 0.0, -1.0)), -VenueLayout::UpstageEnd, Millimetre);
		});

		It(TEXT("meets the stage deck from above it, and the floor beyond it"), [this]() {
			TestNearlyEqual(TEXT("onto the deck, m"), LaserBeams::ReachInHall(FVector(0.0, 5.0, -6.0), FVector(0.0, -1.0, 0.0)), 5.0 - VenueLayout::DeckTop, Millimetre);
			TestNearlyEqual(TEXT("onto the floor, m"), LaserBeams::ReachInHall(FVector(0.0, 5.0, 20.0), FVector(0.0, -1.0, 0.0)), 5.0, Millimetre);
		});
	});

	Describe(TEXT("Direction"), [this]() {
		It(TEXT("points at the audience at pan 0, toward +x at positive pan and up at positive tilt"), [this]() {
			FLaserBeam Beam;
			TestTrue(TEXT("pan 0, tilt 0 is +z"), LaserBeams::Direction(Beam).Equals(FVector(0.0, 0.0, 1.0), 1e-9));
			Beam.Pan = 90.0;
			TestTrue(TEXT("pan 90 is +x"), LaserBeams::Direction(Beam).Equals(FVector(1.0, 0.0, 0.0), 1e-9));
			Beam.Pan = 0.0;
			Beam.Tilt = 30.0;
			TestTrue(TEXT("tilt 30 rises at 30 degrees"), FMath::IsNearlyEqual(FMath::RadiansToDegrees(FMath::Asin(LaserBeams::Direction(Beam).Y)), 30.0, 1e-6));
		});
	});

	Describe(TEXT("The lasers' beams"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("LaserBeamsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("draw one instance per beam, from its projector's aperture along its pan and tilt to the hall's first surface"), [this]() {
			UInstancedStaticMeshComponent* const Beams = FindObjectFast<UInstancedStaticMeshComponent>(Stage, TEXT("LaserBeams"));

			if (!TestNotNull(TEXT("the beams' instances"), Beams))
			{
				return;
			}

			TestEqual(TEXT("instances: a beam and its landing spot each"), Beams->GetInstanceCount(), 2 * LaserBeamCount);

			for (const double Seconds : {32.109375, 41.75, 82.0})
			{
				const FShowFrame Frame = Score::FrameAt(Seconds, false);

				for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
				{
					Part->ShowFrame(Frame);
				}

				int32 Lit = 0;

				for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
				{
					for (int32 Index = Projector.FirstBeam; Index < Projector.FirstBeam + Projector.Beams; ++Index)
					{
						const FLaserBeam& Beam = Frame.LaserBeams[Index];
						FTransform Instance;
						Beams->GetInstanceTransform(Index, Instance, false);
						const FString Where = FString::Printf(TEXT("beam %d at %.3f s"), Index, Seconds);

						if (Beam.Level < LaserBeams::DarkLevel)
						{
							FTransform Spot;
							Beams->GetInstanceTransform(LaserBeamCount + Index, Spot, false);
							TestTrue(*FString::Printf(TEXT("%s and its spot are hidden"), *Where), Instance.GetScale3D().IsNearlyZero() && Spot.GetScale3D().IsNearlyZero());
							continue;
						}

						++Lit;
						const FVector Start = StageSpace::Position(Projector.Aperture);
						const FVector Axis = Instance.TransformVectorNoScale(StageSpace::Direction(FVector(0.0, 0.0, 1.0)));
						const FVector End = Instance.TransformPosition(StageSpace::Position(FVector(0.0, 0.0, 1.0)));
						const FVector PlanEnd = FVector(End.Y, End.Z, -End.X) / StageSpace::CentimetresPerMetre;

						TestTrue(*FString::Printf(TEXT("%s leaves its aperture within a millimetre"), *Where), Instance.GetLocation().Equals(Start, 0.1));
						TestTrue(*FString::Printf(TEXT("%s runs along its pan and tilt within 0.1 degrees"), *Where), DegreesBetween(Axis, StageSpace::Direction(Named(Beam.Pan, Beam.Tilt))) <= 0.1);
						TestTrue(*FString::Printf(TEXT("%s ends inside the hall"), *Where), IsInHall(PlanEnd));
						TestTrue(*FString::Printf(TEXT("%s ends on a surface of the hall within a millimetre"), *Where), FromHallSurface(PlanEnd) <= Millimetre);

						// The landing spot is a drum centred where the beam meets the hall.
						FTransform Spot;
						Beams->GetInstanceTransform(LaserBeamCount + Index, Spot, false);
						const FVector SpotCentre = Spot.TransformPosition(StageSpace::Position(FVector(0.0, 0.0, 0.5)));
						TestTrue(*FString::Printf(TEXT("%s lands its spot where it ends, within a millimetre"), *Where), SpotCentre.Equals(End, 0.1));
					}
				}

				AddInfo(FString::Printf(TEXT("%d beams lit at %.3f s"), Lit, Seconds));
			}
		});
	});
}

#endif
