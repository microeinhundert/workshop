#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "LaserBeams.h"
#include "Light/CustomData.h"
#include "Light/LightStops.h"
#include "LightReach.h"
#include "PerihelionStage.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "StagePart.h"
#include "StageSpace.h"
#include "VenueLayout.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FLaserBeamsSpec, "Perihelion.LaserBeams", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A millimetre, in metres.
 */
static constexpr double Millimetre = 0.001;

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * A colour's luminance, its lumens where it is a flux: the Y row of the sRGB primaries (Rec. 709, D65).
 */
static double Luminance(const FLinearColor& Color)
{
	return 0.2126729 * Color.R + 0.7151522 * Color.G + 0.0721750 * Color.B;
}

/**
 * A line of a width across the scan field's middle, scanned whole.
 */
static Perihelion::FLaserState Sheet(const double Width)
{
	return {.Beams = 0, .Width = Width, .Color = FLinearColor::Green, .Level = 1.0};
}

/**
 * The share of a pass the beam is on.
 */
static double OnShare(const Perihelion::LaserBeams::FScan& Scan)
{
	double Share = 0.0;

	for (const Perihelion::LaserBeams::FStretch& Stretch : Scan.Stretches)
	{
		Share += Stretch.Share;
	}

	return Share;
}

/**
 * The share of a pass spent between two pans, held beams and running ones alike.
 */
static double ShareBetween(const Perihelion::LaserBeams::FScan& Scan, const double Least, const double Most)
{
	double Share = 0.0;

	for (const Perihelion::LaserBeams::FStretch& Stretch : Scan.Stretches)
	{
		const double Middle = (Stretch.From.X + Stretch.To.X) / 2.0;
		Share += Middle >= Least && Middle <= Most ? Stretch.Share : 0.0;
	}

	return Share;
}

/**
 * The lines of a frame, among cameras where there are some.
 */
static TArray<Perihelion::LaserBeams::FBeamLine> LinesIn(const Perihelion::FShowFrame& Frame, const TConstArrayView<FVector> Cameras = {})
{
	TArray<Perihelion::LaserBeams::FBeamLine> Lines;
	Perihelion::LaserBeams::LinesOf(Frame, Cameras, Lines);

	return Lines;
}

/**
 * The light a set of lines carries, lumens.
 */
static double FluxOf(const TConstArrayView<Perihelion::LaserBeams::FBeamLine> Lines)
{
	double Flux = 0.0;

	for (const Perihelion::LaserBeams::FBeamLine& Line : Lines)
	{
		Flux += Luminance(Line.Flux);
	}

	return Flux;
}

/**
 * A frame at a moment of the score in which one projector alone shows a look.
 */
static Perihelion::FShowFrame Alone(const int32 Projector, const Perihelion::FLaserState& Look)
{
	using namespace Perihelion;

	FShowFrame Frame = Score::FrameAt(20.0);

	for (FLaserState& Laser : Frame.Lasers)
	{
		Laser = FLaserState();
	}

	Frame.Lasers[Projector] = Look;

	return Frame;
}

/**
 * The lasers' instances of a stage: each instance's transform, and every instance's custom data.
 */
static TPair<TArray<FTransform>, TArray<float>> LaserInstances(const APerihelionStage& Shown)
{
	const UInstancedStaticMeshComponent* const Beams = FindObjectFast<UInstancedStaticMeshComponent>(const_cast<APerihelionStage*>(&Shown), FName(TEXT("LaserBeams")));
	TPair<TArray<FTransform>, TArray<float>> Instances;

	if (!Beams)
	{
		return Instances;
	}

	for (int32 Instance = 0; Instance < Beams->GetInstanceCount(); ++Instance)
	{
		Beams->GetInstanceTransform(Instance, Instances.Key.AddDefaulted_GetRef(), false);
	}

	Instances.Value = Beams->PerInstanceSMCustomData;

	return Instances;
}

/**
 * How many stretches of light a stage draws.
 */
static int32 ShownOn(const APerihelionStage& Shown)
{
	int32 Count = 0;

	for (const FTransform& Box : LaserInstances(Shown).Key)
	{
		Count += Box.GetScale3D().IsNearlyZero() ? 0 : 1;
	}

	return Count;
}

/**
 * The desk's command that holds one projector's single beam at
 * a point of its scan field and darkens every other projector.
 */
static FPerihelionLasers OneBeam(const int32 Projector, const FVector2D& Aim)
{
	FPerihelionLasers Command;

	for (int32 Index = 0; Index < Perihelion::LaserProjectorCount; ++Index)
	{
		FPerihelionLaser& Laser = Command.Lasers.AddDefaulted_GetRef();
		Laser.Index = Index;
		Laser.Parameters.Level = FPerihelionNumbers::Hard(Index == Projector ? 1.0 : 0.0);
	}

	FPerihelionLaserParameters& Parameters = Command.Lasers[Projector].Parameters;
	Parameters.Pattern = EPerihelionLaserPattern::Line;
	Parameters.Beams = FPerihelionCounts::Hard(1);
	Parameters.Fill = FPerihelionNumbers::Hard(1.0);
	Parameters.Phase = FPerihelionNumbers::Hard(0.0);
	Parameters.Width = FPerihelionNumbers::Hard(0.0);
	Parameters.Height = FPerihelionNumbers::Hard(0.0);
	Parameters.Pan = FPerihelionNumbers::Hard(Aim.X);
	Parameters.Tilt = FPerihelionNumbers::Hard(Aim.Y);
	Parameters.Color = FPerihelionColors::Hard(FPerihelionColor::Hard(FLinearColor::Green));

	return Command;
}

/**
 * How far a stage's lasers light a direction, metres: the ray they ask for nearest to it, ended by the stage's own
 * triangles in place of the graphics card a spec has not. None where no light runs within a fiftieth of a degree of it.
 */
static TOptional<double> ReachToward(const APerihelionStage& Shown, const FVector& Direction)
{
	using namespace Perihelion;

	double Nearest = FMath::Cos(FMath::DegreesToRadians(0.02));
	const FLightRays* Light = nullptr;
	FVector Along = FVector::ZeroVector;

	for (const FLightRays& Rays : Shown.Reaches().Asked())
	{
		for (int32 Ray = 0; Ray < Rays.Size.X; ++Ray)
		{
			if (const FVector Ran = Rays.Direction(FIntPoint(Ray, 0)); Ran.Dot(Direction) >= Nearest)
			{
				Nearest = Ran.Dot(Direction);
				Along = Ran;
				Light = &Rays;
			}
		}
	}

	if (!Light)
	{
		return {};
	}

	const double Hall = LaserBeams::ReachInHall(Light->Start, Along);
	const TOptional<FLightStop> Stop = FLightStops(Shown).First(Light->Start, Along, Hall + 1.0, Light->PassedOver);

	return Stop ? Stop->Distance : Hall;
}

/**
 * How far past the end of its light a laser still lights a surface, metres,
 * read from the beams' shader; none where the shader names no such depth.
 */
static TOptional<double> LandingDepth()
{
	FString Shader;

	if (!FFileHelper::LoadFileToString(Shader, *FPaths::Combine(FPaths::ProjectDir(), TEXT("Shaders/StageLaser.ush"))))
	{
		return {};
	}

	const FString Name = TEXT("StageLaserLandingDepth = ");
	const int32 At = Shader.Find(Name, ESearchCase::CaseSensitive);

	return At == INDEX_NONE ? TOptional<double>() : TOptional<double>(FCString::Atod(*Shader.Mid(At + Name.Len(), 16)));
}

/**
 * How a world comes to a held moment: where its show plays from, at
 * what rate and for how many frames, and how many it is then held for.
 */
struct FApproach
{
	double StartSeconds = 0.0;
	float FrameRate = 60.0f;
	int32 PlayedFrames = 0;
	int32 HeldFrames = 0;
};

/**
 * The lasers' instances of a stage in a world of its own that plays up to a moment and holds it, as a capture does.
 */
static TPair<TArray<FTransform>, TArray<float>> InstancesHeldAt(const double Seconds, const FApproach& Approach)
{
	UWorld* const Held = UWorld::CreateWorld(EWorldType::Game, false);
	GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(Held);
	APerihelionStage* const Shown = Held->SpawnActor<APerihelionStage>();

	FPerihelionTransport Transport;
	Transport.Seconds = Approach.StartSeconds;
	Transport.bIsPlaying = true;
	Shown->SetTransport(Transport);

	for (int32 Frame = 0; Frame < Approach.PlayedFrames; ++Frame)
	{
		Shown->Tick(1.0f / Approach.FrameRate);
	}

	Transport.Seconds = Seconds;
	Transport.bIsPlaying = false;
	Shown->SetTransport(Transport);
	// A capture's hold, which freezes the devices with the moment.
	Shown->Freeze();

	for (int32 Frame = 0; Frame < Approach.HeldFrames; ++Frame)
	{
		Shown->Tick(1.0f / 60.0f);
	}

	TPair<TArray<FTransform>, TArray<float>> Instances = LaserInstances(*Shown);
	GEngine->DestroyWorldContext(Held);
	Held->DestroyWorld(false);

	return Instances;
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

	Describe(TEXT("The scan field"), [this]() {
		It(TEXT("lies about the projector's axis, pan to the audience's right and tilt up"), [this]() {
			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				const FVector Axis = LaserBeams::Direction(Projector, FVector2D::ZeroVector);
				const FVector Right = LaserBeams::Direction(Projector, FVector2D(10.0, 0.0));
				const FVector Up = LaserBeams::Direction(Projector, FVector2D(0.0, 10.0));
				TestTrue(FString::Printf(TEXT("Projector %d looks where its housing does"), Projector.Index), Axis.Equals((Projector.Aperture() - Projector.Housing).GetSafeNormal(), 1e-6));
				TestTrue(FString::Printf(TEXT("Projector %d pans right"), Projector.Index), Right.X > Axis.X);
				TestTrue(FString::Printf(TEXT("Projector %d tilts up"), Projector.Index), Up.Y > Axis.Y);
				TestEqual(FString::Printf(TEXT("Projector %d's 10 degrees"), Projector.Index), FMath::RadiansToDegrees(FMath::Acos(Axis.Dot(Right))), 10.0, 1e-6);
			}
		});

		It(TEXT("turns a straight line of the field into a flat sheet of the hall"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const FVector Left = LaserBeams::Direction(Projector, FVector2D(-22.0, -9.0));
			const FVector Middle = LaserBeams::Direction(Projector, FVector2D(4.0, -9.0));
			const FVector Right = LaserBeams::Direction(Projector, FVector2D(22.0, -9.0));
			// Three edges from one aperture lie in one plane where the volume
			// they span is nothing: here, under a millimetre off at 40 m.
			TestEqual(TEXT("Off the plane at 40 m, metres"), 40.0 * Left.Cross(Right).GetSafeNormal().Dot(Middle), 0.0, Millimetre);
		});

		It(TEXT("gives the point of the field a direction lies at"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[2];
			const FVector2D Angles = LaserBeams::AnglesTo(Projector, LaserBeams::Direction(Projector, FVector2D(-17.0, 6.0)));
			TestEqual(TEXT("Pan"), Angles.X, -17.0, 1e-6);
			TestEqual(TEXT("Tilt"), Angles.Y, 6.0, 1e-6);
		});

		It(TEXT("ends 25 degrees off the axis"), [this]() {
			TestTrue(TEXT("In its corner"), LaserBeams::IsInField(FVector2D(24.9, -24.9)));
			TestFalse(TEXT("Past its side"), LaserBeams::IsInField(FVector2D(25.1, 0.0)));
			TestFalse(TEXT("Past its top"), LaserBeams::IsInField(FVector2D(0.0, 25.1)));
		});
	});

	Describe(TEXT("A pass of the scanners"), [this]() {
		It(TEXT("holds one beam along the axis with all of its light for a look nothing else sets"), [this]() {
			const LaserBeams::FScan Scan = LaserBeams::ScanOf(FLaserState());

			if (TestEqual(TEXT("Stretches"), Scan.Stretches.Num(), 1))
			{
				TestTrue(TEXT("Held on the axis"), Scan.Stretches[0].From.IsZero() && Scan.Stretches[0].To.IsZero());
				TestEqual(TEXT("Its share"), Scan.Stretches[0].Share, 1.0, 1e-9);
			}
		});

		It(TEXT("shares one beam evenly among the beams of a fan, losing the blanked jumps between them"), [this]() {
			const LaserBeams::FScan Scan = LaserBeams::ScanOf({.Beams = 9, .Width = 40.0});

			if (!TestEqual(TEXT("Beams"), Scan.Stretches.Num(), 9))
			{
				return;
			}

			for (int32 Beam = 0; Beam < 9; ++Beam)
			{
				TestEqual(FString::Printf(TEXT("Beam %d's pan"), Beam), Scan.Stretches[Beam].From.X, -20.0 + 5.0 * Beam, 1e-9);
				TestTrue(FString::Printf(TEXT("Beam %d is held"), Beam), Scan.Stretches[Beam].From == Scan.Stretches[Beam].To);
				TestEqual(FString::Printf(TEXT("Beam %d's share"), Beam), Scan.Stretches[Beam].Share, Scan.Stretches[0].Share, 1e-9);
			}

			AddInfo(FString::Printf(TEXT("Nine beams 5 degrees apart: a pass of %.3f ms, the beam on for %.1f %% of it"), Scan.PassSeconds * 1000.0, OnShare(Scan) * 100.0));
			TestTrue(TEXT("The jumps blank part of the pass"), OnShare(Scan) > 0.3 && OnShare(Scan) < 0.8);
			TestTrue(TEXT("A pass is every dwell and every jump"), Scan.PassSeconds > 9 * LaserBeams::Personality.DwellPoints / LaserBeams::Personality.PointsPerSecond);
		});

		It(TEXT("scans a sheet unbroken from edge to edge, its light even but for the brighter edges the controller holds the beam at"), [this]() {
			const LaserBeams::FScan Scan = LaserBeams::ScanOf(Sheet(40.0));
			double Reached = -20.0;
			double Points = 0.0;

			for (const LaserBeams::FStretch& Stretch : Scan.Stretches)
			{
				TestEqual(TEXT("Each stretch starts where the last ended"), Stretch.From.X, Reached, 1e-9);
				TestEqual(TEXT("And at the point the last ended at, so the sheet's rays run on across the seam"), Stretch.FirstPoint, Points, 1e-9);
				TestEqual(TEXT("On the line"), Stretch.To.Y, 0.0, 1e-9);
				Reached = Stretch.To.X;
				Points = Stretch.LastPoint;
			}

			TestEqual(TEXT("The far edge"), Reached, 20.0, 1e-9);
			TestEqual(TEXT("Two points a degree"), Points, 80.0, 1e-9);

			const double Edge = ShareBetween(Scan, -20.0, -19.0);
			const double Middle = ShareBetween(Scan, -0.99, 0.01);
			AddInfo(FString::Printf(TEXT("A 40 degree sheet: the edge's degree %.1f times the middle's, a pass of %.3f ms"), Edge / Middle, Scan.PassSeconds * 1000.0));
			TestTrue(TEXT("The edge's degree is over twice as bright as the middle's"), Edge > 2.0 * Middle && Middle > 0.0);
			TestEqual(TEXT("Both edges alike"), ShareBetween(Scan, 19.0, 20.0), Edge, 1e-9);
			TestEqual(TEXT("Even between them"), ShareBetween(Scan, 9.01, 10.0), Middle, 0.05 * Middle);
		});
	});

	Describe(TEXT("A figure in the scan field"), [this]() {
		It(TEXT("bends a line with a height into a wave that runs with the phase"), [this]() {
			FLaserState Wave = Sheet(30.0);
			Wave.Height = 8.0;
			double Highest = -90.0;
			double Lowest = 90.0;

			for (const LaserBeams::FStretch& Stretch : LaserBeams::ScanOf(Wave).Stretches)
			{
				Highest = FMath::Max(Highest, Stretch.To.Y);
				Lowest = FMath::Min(Lowest, Stretch.To.Y);
			}

			TestEqual(TEXT("Its crest, degrees"), Highest, 4.0, 0.05);
			TestEqual(TEXT("Its trough, degrees"), Lowest, -4.0, 0.05);

			const LaserBeams::FScan Before = LaserBeams::ScanOf(Wave);
			Wave.Phase = 90.0;
			const LaserBeams::FScan After = LaserBeams::ScanOf(Wave);

			if (TestTrue(TEXT("Drawn at either phase"), !Before.Stretches.IsEmpty() && !After.Stretches.IsEmpty()))
			{
				TestTrue(TEXT("Its end rises or falls as it runs"), FMath::Abs(After.Stretches[0].From.Y - Before.Stretches[0].From.Y) > 2.0);
			}
		});

		It(TEXT("closes a circle with the beam never off, no point of it brighter than the rest"), [this]() {
			const LaserBeams::FScan Scan = LaserBeams::ScanOf({.Pattern = ELaserPattern::Circle, .Beams = 0, .Pan = 3.0, .Tilt = 5.0, .Width = 20.0, .Height = 20.0});

			if (!TestTrue(TEXT("Stretches"), Scan.Stretches.Num() >= 48))
			{
				return;
			}

			for (const LaserBeams::FStretch& Stretch : Scan.Stretches)
			{
				TestEqual(TEXT("10 degrees off its centre"), FVector2D::Distance(Stretch.From, FVector2D(3.0, 5.0)), 10.0, 1e-6);
				TestEqual(TEXT("An even share"), Stretch.Share, 1.0 / Scan.Stretches.Num(), 1e-6);
			}

			TestTrue(TEXT("Closed"), Scan.Stretches[0].From.Equals(Scan.Stretches.Last().To, 1e-6));
			TestEqual(TEXT("The beam is on for the whole pass"), OnShare(Scan), 1.0, 1e-6);
		});

		It(TEXT("turns a figure about its centre"), [this]() {
			const LaserBeams::FScan Scan = LaserBeams::ScanOf({.Beams = 2, .Pan = 5.0, .Tilt = -5.0, .Width = 20.0, .Roll = 30.0});

			if (TestEqual(TEXT("Beams"), Scan.Stretches.Num(), 2))
			{
				TestTrue(TEXT("The right end is raised"), Scan.Stretches[1].From.Equals(FVector2D(5.0 + 10.0 * UE_DOUBLE_SQRT_3 / 2.0, 0.0), 1e-6));
				TestTrue(TEXT("The left end is lowered"), Scan.Stretches[0].From.Equals(FVector2D(5.0 - 10.0 * UE_DOUBLE_SQRT_3 / 2.0, -10.0), 1e-6));
			}
		});

		It(TEXT("lights only the filled share of a figure, and runs it along with the phase"), [this]() {
			FLaserState Chase = {.Beams = 8, .Width = 35.0, .Fill = 0.25};
			const LaserBeams::FScan First = LaserBeams::ScanOf(Chase);
			Chase.Phase = 90.0;
			const LaserBeams::FScan Next = LaserBeams::ScanOf(Chase);

			if (TestEqual(TEXT("Beams lit"), First.Stretches.Num(), 2) && TestEqual(TEXT("Beams lit a quarter turn on"), Next.Stretches.Num(), 2))
			{
				TestEqual(TEXT("The first pair"), First.Stretches[0].From.X, -17.5, 1e-9);
				TestEqual(TEXT("The next pair"), Next.Stretches[0].From.X, -7.5, 1e-9);
			}

			TestEqual(TEXT("Nothing filled, nothing drawn"), LaserBeams::ScanOf({.Beams = 0, .Width = 30.0, .Fill = 0.0}).Stretches.Num(), 0);
		});

		It(TEXT("leaves out what lies past the scan field"), [this]() {
			const LaserBeams::FScan Cut = LaserBeams::ScanOf({.Beams = 0, .Pan = 20.0, .Width = 20.0});
			TestTrue(TEXT("Something is left"), Cut.Stretches.Num() > 0);

			for (const LaserBeams::FStretch& Stretch : Cut.Stretches)
			{
				TestTrue(FString::Printf(TEXT("%g degrees is in the field"), Stretch.To.X), Stretch.To.X <= 25.0 + 1e-9);
			}

			// The fan's beams stand at 8, 14, 20, 26 and 32 degrees.
			TestEqual(TEXT("Beams of a fan past its edge"), LaserBeams::ScanOf({.Beams = 5, .Pan = 20.0, .Width = 24.0}).Stretches.Num(), 3);
		});
	});

	Describe(TEXT("A projector"), [this]() {
		It(TEXT("mixes its colour from three spectral lines, a yellow being red and green at once"), [this]() {
			const FLaserPersonality& Laser = LaserBeams::Personality;
			const FLinearColor RedLine = LaserBeams::DrawnFlux(FLinearColor(1.0f, 0.0f, 0.0f));
			const FLinearColor GreenLine = LaserBeams::DrawnFlux(FLinearColor(0.0f, 1.0f, 0.0f));
			const FLinearColor BlueLine = LaserBeams::DrawnFlux(FLinearColor(0.0f, 0.0f, 1.0f));
			const FLinearColor Yellow = LaserBeams::DrawnFlux(FLinearColor(1.0f, 1.0f, 0.0f));
			constexpr double LumensPerWatt = 683.002;

			TestNearlyEqual(TEXT("The red line's lumens: 9 W at 638 nm"), Luminance(RedLine), Laser.Lines[0].Watts * LumensPerWatt * Laser.Lines[0].Y, 1.0);
			TestNearlyEqual(TEXT("The green line's lumens: 12 W at 520 nm"), Luminance(GreenLine), Laser.Lines[1].Watts * LumensPerWatt * Laser.Lines[1].Y, 1.0);
			TestNearlyEqual(TEXT("The blue line's lumens: 12 W at 450 nm"), Luminance(BlueLine), Laser.Lines[2].Watts * LumensPerWatt * Laser.Lines[2].Y, 1.0);
			TestNearlyEqual(TEXT("Yellow's lumens, red's and green's"), Luminance(Yellow), Luminance(RedLine) + Luminance(GreenLine), 1.0);
			TestTrue(TEXT("Yellow has red and green and almost no blue"), Yellow.R > 0.0f && Yellow.G > 0.0f && Yellow.B < 0.05f * Yellow.G);

			for (const FLinearColor& Line : {RedLine, GreenLine, BlueLine})
			{
				TestTrue(*FString::Printf(TEXT("A spectral line shown within the screen's gamut: %s"), *Line.ToString()), Line.R >= 0.0f && Line.G >= 0.0f && Line.B >= 0.0f);
			}
		});
	});

	Describe(TEXT("The light in the hall"), [this]() {
		It(TEXT("carries a sheet's light on, less what the scanners blank, whatever the sheet is cut into"), [this]() {
			const TArray<LaserBeams::FBeamLine> Lines = LinesIn(Alone(1, Sheet(40.0)));
			const double Full = Luminance(LaserBeams::DrawnFlux(FLinearColor::Green));
			double Lumens = 0.0;

			for (const LaserBeams::FBeamLine& Line : Lines)
			{
				Lumens += Luminance(Line.Flux);
				TestTrue(TEXT("Leaves the aperture"), Line.Start.Equals(RigLayout::LaserProjectors()[1].Aperture(), Millimetre));
			}

			TestEqual(TEXT("Lumens"), Lumens, Full * OnShare(LaserBeams::ScanOf(Sheet(40.0))), 1e-3 * Full);
		});
	});

	Describe(TEXT("The light's way"), [this]() {
		It(TEXT("is asked for in a fan of rays from the aperture, from one edge of a stretch to the other, each in a run of its own"), [this]() {
			const TArray<LaserBeams::FBeamLine> Lines = LinesIn(Alone(1, Sheet(40.0)));
			TSet<FIntPoint> Runs;

			for (int32 Place = 0; Place < Lines.Num(); ++Place)
			{
				const FLightRays Rays = LaserBeams::RaysOf(Lines[Place], Place);
				Runs.Add(Rays.Texel);
				TestTrue(TEXT("Leaves the aperture"), Rays.Start.Equals(Lines[Place].Start, Millimetre));
				TestTrue(TEXT("Its first ray runs along the first edge"), Rays.Direction(FIntPoint::ZeroValue).Equals((Lines[Place].FromEnd - Lines[Place].Start).GetSafeNormal(), 1e-9));
				TestTrue(TEXT("Its last ray runs along the other"), Rays.Direction(FIntPoint(Rays.Size.X - 1, 0)).Equals((Lines[Place].ToEnd - Lines[Place].Start).GetSafeNormal(), 1e-9));
				TestTrue(TEXT("Its run lies in the lasers' rows"), Rays.Texel.X + LightReachLayout::LaserSamples <= LightReachLayout::ReachWidth && Rays.Texel.Y < LightReachLayout::HeadRows);
				TestEqual(TEXT("Its run starts where a run may"), Rays.Texel.X % LightReachLayout::LaserSamples, 0);
			}

			TestEqual(TEXT("Runs"), Runs.Num(), Lines.Num());
			TestEqual(TEXT("A beam's rays"), LaserBeams::RaysOf(LinesIn(Alone(1, {.Color = FLinearColor::Green, .Level = 1.0}))[0], 0).Size.X, 1);
		});

		It(TEXT("lets no light within half a cell of its map and 10 cm of a camera, and brings it back by the second cell"), [this]() {
			// A cell of a map of 64 across 50 degrees is 0.78125 degrees. Ten metres out the zone
			// is so dark within 0.1 + 10 tan(0.390625) = 0.168 m of the lens and done from 0.1 + 10
			// tan(1.5625) = 0.373 m on, and halfway between, 0.2705 m off, half the light passes.
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const FVector Camera = Projector.Aperture() + 10.0 * LaserBeams::Direction(Projector, FVector2D::ZeroVector);
			const auto ShareAt = [&Camera](const double Metres) {
				const FShowFrame Frame = Alone(1, {.Beams = 1, .Pan = FMath::RadiansToDegrees(FMath::Asin(Metres / 10.0)), .Color = FLinearColor::Green, .Level = 1.0});

				return FluxOf(LinesIn(Frame, MakeArrayView(&Camera, 1))) / FluxOf(LinesIn(Frame));
			};

			TestEqual(TEXT("Into the lens"), ShareAt(0.0), 0.0);
			TestEqual(TEXT("16 cm off it"), ShareAt(0.16), 0.0);
			TestEqual(TEXT("27 cm off it"), ShareAt(0.2705), 0.5, 0.01);
			TestEqual(TEXT("27 cm off it, on the other side"), ShareAt(-0.2705), 0.5, 0.01);
			TestEqual(TEXT("38 cm off it"), ShareAt(0.38), 1.0, 1e-6);
		});
	});

	Describe(TEXT("The light over the audience"), [this]() {
		It(TEXT("blanks what would cross the audience less than 3 m over the floor, and draws the rest"), [this]() {
			// The low pair stands 4.7 m up at the stage's front: level
			// it clears the audience, 8 degrees down it does not.
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[0];
			const auto Aimed = [&Projector](const double Elevation) {
				const double Radians = FMath::DegreesToRadians(Elevation);
				const FVector2D Angles = LaserBeams::AnglesTo(Projector, FVector(0.0, FMath::Sin(Radians), FMath::Cos(Radians)));
				return LinesIn(Alone(0, {.Pan = Angles.X, .Tilt = Angles.Y, .Color = FLinearColor::Green, .Level = 1.0}));
			};

			TestEqual(TEXT("Lines 8 degrees down"), Aimed(-8.0).Num(), 0);
			const TArray<LaserBeams::FBeamLine> Up = Aimed(1.0);

			if (TestEqual(TEXT("Lines a degree up"), Up.Num(), 1))
			{
				TestTrue(TEXT("Its clearance"), LaserBeams::AudienceClearance(Up[0].Start, Up[0].FromEnd).Get(0.0) >= 3.0);
			}
		});
	});

	Describe(TEXT("The light of a frame"), [this]() {
		It(TEXT("holds still while the devices' clock runs: an eye sees the mean of the passes, not the pass"), [this]() {
			FShowFrame Frame = Alone(1, {.Beams = 26, .Width = 40.0, .Height = 6.0, .Color = FLinearColor::Green, .Level = 1.0});
			const TArray<LaserBeams::FBeamLine> Now = LinesIn(Frame);
			Frame.DeviceSeconds += 0.0031;
			const TArray<LaserBeams::FBeamLine> Later = LinesIn(Frame);

			if (TestEqual(TEXT("Every beam of the fan, now"), Now.Num(), 26) && TestEqual(TEXT("And 3.1 ms later"), Later.Num(), 26))
			{
				for (int32 Line = 0; Line < Now.Num(); ++Line)
				{
					TestTrue(FString::Printf(TEXT("Line %d"), Line), Now[Line].Flux == Later[Line].Flux && Now[Line].FromEnd == Later[Line].FromEnd);
				}
			}
		});

		It(TEXT("costs the game thread little at the score's fullest moment"), [this]() {
			TArray<LaserBeams::FBeamLine> Lines;
			FShowFrame Fullest;
			int32 Most = 0;

			for (int32 Half = 0; Half < FMath::FloorToInt32(2.0 * Score::LoopSeconds); ++Half)
			{
				const FShowFrame Frame = Score::FrameAt(0.5 * Half);
				LaserBeams::LinesOf(Frame, {}, Lines);

				if (Lines.Num() > Most)
				{
					Most = Lines.Num();
					Fullest = Frame;
				}
			}

			/**
			 * How long the fullest frame's lines take, milliseconds,
			 * with the show's cameras to keep clear or with none.
			 */
			const auto MillisecondsOf = [&Lines, &Fullest](const bool bHasCameras) {
				constexpr int32 Frames = 200;
				const double Start = FPlatformTime::Seconds();

				for (int32 Each = 0; Each < Frames; ++Each)
				{
					LaserBeams::LinesOf(Fullest, bHasCameras ? Views::Places(Fullest.Show.Clock.Act, Fullest.Show.Clock.Seconds) : FCameraPlaces(), Lines);
				}

				return (FPlatformTime::Seconds() - Start) * 1000.0 / Frames;
			};

			const double Without = MillisecondsOf(false);
			const double Milliseconds = MillisecondsOf(true);
			AddInfo(FString::Printf(TEXT("%d stretches of light at %.2f s: %.3f ms, %.3f ms with no camera to keep clear"), Most, Fullest.Show.Clock.Seconds, Milliseconds, Without));
			TestTrue(TEXT("Something to draw"), Most > 0);
			TestTrue(FString::Printf(TEXT("%.3f ms a frame"), Milliseconds), Milliseconds < 1.5);
		});
	});

	Describe(TEXT("The lasers on the stage"), [this]() {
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

		It(TEXT("draw one instance per stretch of light, in a box that holds it, and hide the rest"), [this]() {
			if (!TestNotNull(TEXT("The beams' instances"), FindObjectFast<UInstancedStaticMeshComponent>(Stage, TEXT("LaserBeams"))))
			{
				return;
			}

			// A moment with many stretches, then one with few, so the second must hide what the first showed.
			for (const double Seconds : {5.5, 9.0, 41.75, 22.5})
			{
				const FShowFrame Frame = Score::FrameAt(Seconds);
				const TArray<LaserBeams::FBeamLine> Lines = LinesIn(Frame);

				for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
				{
					Part->ShowFrame(Frame);
				}

				const TPair<TArray<FTransform>, TArray<float>> Instances = LaserInstances(*Stage);
				int32 Shown = 0;

				for (int32 Index = 0; Index < Instances.Key.Num(); ++Index)
				{
					const FTransform& Box = Instances.Key[Index];

					if (Box.GetScale3D().IsNearlyZero())
					{
						continue;
					}

					++Shown;

					if (!Lines.IsValidIndex(Index))
					{
						continue;
					}

					const LaserBeams::FBeamLine& Line = Lines[Index];
					const TConstArrayView<float> Data = TConstArrayView<float>(Instances.Value).Slice(Index * LaserBeams::InstanceDataFloats, LaserBeams::InstanceDataFloats);
					const FVector Aperture = StageSpace::Position(Line.Start);
					const FVector From = Aperture + FVector(CustomData::Read(Data, LaserBeams::FromData)) * Data[LaserBeams::FromReachData];
					const FVector To = Aperture + FVector(CustomData::Read(Data, LaserBeams::ToData)) * Data[LaserBeams::ToReachData];
					TestTrue(FString::Printf(TEXT("Instance %d at %.2f s leaves the aperture"), Index, Seconds), FVector(CustomData::Read(Data, LaserBeams::ApertureData)).Equals(Aperture, 0.1));
					TestTrue(FString::Printf(TEXT("Instance %d at %.2f s ends where its line does"), Index, Seconds), From.Equals(StageSpace::Position(Line.FromEnd), 0.5) && To.Equals(StageSpace::Position(Line.ToEnd), 0.5));

					// The mesh spans -1 to 1 m across and up and 0 to 1 m along the plan's +z, Unreal's -x.
					const FBox Mesh(FVector(-100.0, -100.0, -100.0), FVector(0.0, 100.0, 100.0));

					for (const FVector& Point : {Aperture, From, To})
					{
						TestTrue(FString::Printf(TEXT("Instance %d at %.2f s holds its light"), Index, Seconds), Mesh.IsInsideOrOn(Box.InverseTransformPosition(Point)));
					}
				}

				AddInfo(FString::Printf(TEXT("%d stretches of light at %.2f s"), Shown, Seconds));
				TestEqual(FString::Printf(TEXT("Instances shown at %.2f s"), Seconds), Shown, Lines.Num());
			}
		});

		It(TEXT("write all of a stretch into its instance: its aperture, its edges, its flux, the points it runs between and its run of the reach texture"), [this]() {
			// Act 0's tunnels, whose stretches run from one point of the figure to another.
			const FShowFrame Frame = Score::FrameAt(9.0);
			const TArray<LaserBeams::FBeamLine> Lines = LinesIn(Frame);

			for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
			{
				Part->ShowFrame(Frame);
			}

			const TArray<float> Floats = LaserInstances(*Stage).Value;

			if (!TestTrue(TEXT("Lasers are lit, and their instances hold them"), !Lines.IsEmpty() && Floats.Num() >= Lines.Num() * LaserBeams::InstanceDataFloats))
			{
				return;
			}

			int32 Running = 0;

			for (int32 Index = 0; Index < Lines.Num(); ++Index)
			{
				const LaserBeams::FBeamLine& Line = Lines[Index];
				const TConstArrayView<float> Data = TConstArrayView<float>(Floats).Slice(Index * LaserBeams::InstanceDataFloats, LaserBeams::InstanceDataFloats);
				const FVector Aperture(CustomData::Read(Data, LaserBeams::ApertureData));
				const FVector From = Aperture + Data[LaserBeams::FromReachData] * FVector(CustomData::Read(Data, LaserBeams::FromData));
				const FVector To = Aperture + Data[LaserBeams::ToReachData] * FVector(CustomData::Read(Data, LaserBeams::ToData));
				const FIntPoint Run = LaserBeams::RaysOf(Line, Index).Texel;
				TestEqual(FString::Printf(TEXT("Stretch %d's aperture"), Index), Aperture, StageSpace::Position(Line.Start), 0.1);
				TestEqual(FString::Printf(TEXT("Stretch %d's first edge"), Index), From, StageSpace::Position(Line.FromEnd), 0.5);
				TestEqual(FString::Printf(TEXT("Stretch %d's other edge"), Index), To, StageSpace::Position(Line.ToEnd), 0.5);
				TestTrue(FString::Printf(TEXT("Stretch %d's flux"), Index), CustomData::Read(Data, LaserBeams::FluxData) == FVector3f(Line.Flux));
				TestEqual(FString::Printf(TEXT("Stretch %d's first point"), Index), Data[LaserBeams::FirstPointData], static_cast<float>(Line.FirstPoint));
				TestEqual(FString::Printf(TEXT("Stretch %d's last point"), Index), Data[LaserBeams::LastPointData], static_cast<float>(Line.LastPoint));
				TestEqual(FString::Printf(TEXT("Stretch %d's run"), Index), FIntPoint(FMath::RoundToInt32(Data[LaserBeams::RunData]), FMath::RoundToInt32(Data[LaserBeams::RunData + 1])), Run);
				Running += Line.LastPoint > Line.FirstPoint ? 1 : 0;
			}

			TestTrue(TEXT("Some run from one point to another"), Running > 0);
		});

		It(TEXT("keep out of the crane's lens where the crane stands, not where a clock a console programs would have it"), [this]() {
			constexpr double Held = 10.0;
			constexpr double Clocked = 20.0;
			FPerihelionTransport Transport;
			Transport.Seconds = Held;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
			FPerihelionShowParameters Show;
			Show.Clock.Seconds = Clocked;
			Stage->SetShow(Show);

			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const auto ShownToward = [this, &Projector](const double CraneSeconds) {
				const FVector Crane = Views::At(EPerihelionView::Crane, 0, CraneSeconds, 1.0, 0.0, 0.0).Position;
				const FVector2D Aim = LaserBeams::AnglesTo(Projector, Crane - Projector.Aperture());
				TestTrue(TEXT("The crane is in the projector's field"), LaserBeams::IsInField(Aim));
				Stage->SetLasers(OneBeam(Projector.Index, Aim));
				Stage->Tick(1.0f / 60.0f);

				return ShownOn(*Stage);
			};

			TestEqual(TEXT("Beams drawn into the crane's lens"), ShownToward(Held), 0);
			TestEqual(TEXT("Beams drawn to where the programmed clock would have it"), ShownToward(Clocked), 1);
		});
	});

	Describe(TEXT("What stands in a laser's way"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("LaserBlockersSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();

			// The second bank's inner right batten, level and 14 m up: its screens reach from x 5.5 to 14.5.
			FPerihelionTrusses Trusses;
			FPerihelionTruss& Batten = Trusses.Flown.AddDefaulted_GetRef();
			Batten.Index = 7;
			Batten.Parameters.Height = 14.0;
			Batten.Parameters.Tilt = 0.0;
			Batten.Parameters.Travel = 0.0;
			Stage->SetTrusses(Trusses);
			FPerihelionTransport Transport;
			Transport.Seconds = 9.24;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		// The middle of the second wash truss, 22.1 m long, and a point of it no tube comes within 10.5 cm of along the
		// way from the right low projector, by the tubes the Generator builds the truss from.
		const FVector Wash(0.0, 15.99, 31.0);
		const FVector Gap = Wash + FVector(4.28, 0.0, 0.0);

		It(TEXT("lets a beam through a truss where no tube stands, and past it"), [this, Gap]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const FVector To = Gap - Projector.Aperture();
			Stage->SetLasers(OneBeam(Projector.Index, LaserBeams::AnglesTo(Projector, To)));
			Stage->Tick(1.0f / 60.0f);
			TestTrue(TEXT("The beam runs on for 5 m and more past the truss"), ReachToward(*Stage, To.GetSafeNormal()).Get(0.0) > To.Size() + 5.0);
		});

		It(TEXT("ends a beam on a truss's chord"), [this, Gap]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const FVector To = Gap + FVector(0.0, -0.26, -0.28) - Projector.Aperture();
			Stage->SetLasers(OneBeam(Projector.Index, LaserBeams::AnglesTo(Projector, To)));
			Stage->Tick(1.0f / 60.0f);
			// The chord is 7.2 cm thick, so its near side lies up to a few centimetres before its middle.
			TestEqual(TEXT("The beam's end, metres"), ReachToward(*Stage, To.GetSafeNormal()).Get(0.0), To.Size() - 0.04, 0.03);
		});

		It(TEXT("ends a beam on a moving head"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			// The batten's fifth head, where its pan and tilt axes meet, inside its body.
			const FVector To = FVector(10.0 + 0.5 * 1.09, 14.0 - 0.83, 26.0) - Projector.Aperture();
			Stage->SetLasers(OneBeam(Projector.Index, LaserBeams::AnglesTo(Projector, To)));
			Stage->Tick(1.0f / 60.0f);
			const double Reach = ReachToward(*Stage, To.GetSafeNormal()).Get(0.0);
			TestTrue(FString::Printf(TEXT("The beam ends in the head's body, %.2f m before its axes"), To.Size() - Reach), Reach > To.Size() - 0.5 && Reach < To.Size());
		});

		It(TEXT("cuts a sheet along the edge it passes"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			const FVector2D Edge = LaserBeams::AnglesTo(Projector, FVector(5.5, 14.15, 25.44) - Projector.Aperture());
			FPerihelionLasers Sheet = OneBeam(Projector.Index, Edge);
			Sheet.Lasers[Projector.Index].Parameters.Beams = FPerihelionCounts::Hard(0);
			Sheet.Lasers[Projector.Index].Parameters.Width = FPerihelionNumbers::Hard(14.0);
			Stage->SetLasers(Sheet);
			Stage->Tick(1.0f / 60.0f);
			// 0.15 degrees is 6 cm at the screen's end.
			const FVector On = LaserBeams::Direction(Projector, Edge + FVector2D(0.15, 0.0));
			const FVector Past = LaserBeams::Direction(Projector, Edge - FVector2D(0.15, 0.0));
			TestEqual(TEXT("On the screen's face, metres"), ReachToward(*Stage, On).Get(0.0), (25.44 - Projector.Aperture().Z) / On.Z, 0.15);
			TestTrue(TEXT("Past its end by 5 m and more"), ReachToward(*Stage, Past).Get(0.0) > (25.44 - Projector.Aperture().Z) / Past.Z + 5.0);
		});

		It(TEXT("ends a beam on a batten's screen flown into its way, and lets it on once the batten has flown out"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[1];
			// 1.5 m along the screen from its end, on its face.
			const FVector Target = FVector(7.0, 14.15, 25.44) - Projector.Aperture();
			Stage->SetLasers(OneBeam(Projector.Index, LaserBeams::AnglesTo(Projector, Target)));
			Stage->Tick(1.0f / 60.0f);
			TestEqual(TEXT("With the batten in its way, metres"), ReachToward(*Stage, Target.GetSafeNormal()).Get(0.0), Target.Size(), 0.1);

			FPerihelionTrusses Trusses;
			FPerihelionTruss& Batten = Trusses.Flown.AddDefaulted_GetRef();
			Batten.Index = 7;
			Batten.Parameters.Height = 18.0;
			Stage->SetTrusses(Trusses);
			// A jump of the transport lands the batten where it is asked to be.
			FPerihelionTransport Transport;
			Transport.Seconds = 9.0;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
			Stage->Tick(1.0f / 60.0f);
			TestTrue(TEXT("With the batten 4 m higher it runs on for 5 m and more"), ReachToward(*Stage, Target.GetSafeNormal()).Get(0.0) > Target.Size() + 5.0);
		});

		It(TEXT("lets the light out of its own projector's housing, and of no other"), [this]() {
			FPerihelionTransport Transport;
			Transport.Seconds = 30.5;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
			Stage->Tick(1.0f / 60.0f);
			const FLightStops Stops(*Stage);
			int32 Lasers = 0;
			int32 Near = 0;
			int32 Others = 0;

			for (const FLightRays& Rays : Stage->Reaches().Asked())
			{
				// The moving heads ask for theirs below the lasers' rows.
				if (Rays.Texel.Y >= LightReachLayout::HeadRows)
				{
					continue;
				}

				++Lasers;
				const FLaserProjector* const Projector = RigLayout::LaserProjectors().FindByPredicate([&Rays](const FLaserProjector& Candidate) {
					return Candidate.Aperture().Equals(Rays.Start, Millimetre);
				});
				const bool bIsItsOwn = Projector && Rays.PassedOver.Component.IsValid() && Rays.PassedOver.Component->GetFName() == PropsLayout::LaserProjectorsPiece && Rays.PassedOver.Instance == Projector->Index;
				Others += bIsItsOwn ? 0 : 1;
				Near += Stops.First(Rays.Start, Rays.Direction(FIntPoint(Rays.Size.X / 2, 0)), 0.5, Rays.PassedOver).IsSet() ? 1 : 0;
			}

			TestTrue(TEXT("Lights"), Lasers > 100);
			TestEqual(TEXT("Lights that pass over anything but the housing they leave"), Others, 0);
			TestEqual(TEXT("Lights that end within half a metre of their aperture"), Near, 0);
		});

		It(TEXT("lights no surface behind the place its light ends"), [this]() {
			// Each of the ends above is a surface; a hand's breadth holds a tube's curve and the picture's depth.
			TestTrue(TEXT("The depth behind a laser's end that is still lit is under 10 cm"), LandingDepth().Get(TNumericLimits<double>::Max()) < 0.1);
		});
	});

	Describe(TEXT("A held moment"), [this]() {
		It(TEXT("shows nothing new while the desk holds lit lasers and every head rests"), [this]() {
			// 12 s, in act 0's sheet, whose lasers are lit.
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 12.0;
			Transport.bIsPlaying = false;
			Desk.SetTransport(Transport);

			for (int32 Frame = 0; Frame < 600; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
			}

			const uint64 Revision = Desk.Revision();
			Desk.Advance(1.0 / 60.0);
			TestTrue(TEXT("Lasers are lit"), LinesIn(Desk.Frame()).Num() > 0);
			TestEqual(TEXT("Revision"), Desk.Revision(), Revision);
		});

		It(TEXT("lays the same beams in two worlds, whatever frames led each there (#2423)"), [this]() {
			// The first world plays up to the moment at 60 frames a second, the second from
			// further back at 24, and each then holds it for a different number of frames.
			const TPair<TArray<FTransform>, TArray<float>> Runs[] = {
				InstancesHeldAt(41.75, {.StartSeconds = 40.0, .FrameRate = 60.0f, .PlayedFrames = 105, .HeldFrames = 10}),
				InstancesHeldAt(41.75, {.StartSeconds = 12.0, .FrameRate = 24.0f, .PlayedFrames = 30, .HeldFrames = 37}),
			};
			int32 Differing = 0;
			int32 Shown = 0;

			for (int32 Instance = 0; Instance < FMath::Min(Runs[0].Key.Num(), Runs[1].Key.Num()); ++Instance)
			{
				const bool bIsHidden = Runs[0].Key[Instance].GetScale3D().IsNearlyZero();
				Differing += Runs[0].Key[Instance].Equals(Runs[1].Key[Instance], 0.0) ? 0 : 1;
				Shown += bIsHidden ? 0 : 1;

				for (int32 Float = 0; !bIsHidden && Float < LaserBeams::InstanceDataFloats; ++Float)
				{
					Differing += Runs[0].Value[Instance * LaserBeams::InstanceDataFloats + Float] == Runs[1].Value[Instance * LaserBeams::InstanceDataFloats + Float] ? 0 : 1;
				}
			}

			AddInfo(FString::Printf(TEXT("Instances shown at the held moment: %d"), Shown));
			TestTrue(TEXT("Some light shows at the held moment"), Shown > 0);
			TestEqual(TEXT("Transforms and floats that differ in the two worlds"), Differing, 0);
		});
	});
}

#endif
