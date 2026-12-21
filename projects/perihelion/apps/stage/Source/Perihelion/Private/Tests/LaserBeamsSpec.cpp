#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "LaserBeams.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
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

/** A colour's luminance, its lumens where it is a flux: the Y row of the sRGB primaries (Rec. 709, D65). */
static double Luminance(const FLinearColor& Color)
{
	return 0.2126729 * Color.R + 0.7151522 * Color.G + 0.0721750 * Color.B;
}

/** A frame of 20 s in which one projector lights its first rays green at full, a spacing apart in pan about its aim, and every other ray of the rig is dark. */
static Perihelion::FShowFrame Fan(const Perihelion::FLaserProjector& Projector, const int32 Rays, const double SpacingDegrees)
{
	using namespace Perihelion;

	FShowFrame Frame;
	Frame.Show.Clock.Seconds = 20.0;
	Frame.DeviceSeconds = 20.0;
	Frame.Lasers[Projector.Index].Color = FLinearColor::Green;
	Frame.Lasers[Projector.Index].Level = 1.0;

	const LaserBeams::FScanAim Aim = LaserBeams::AimOf(Projector);

	for (int32 Ray = 0; Ray < Rays; ++Ray)
	{
		FLaserBeam& Beam = Frame.LaserBeams[Projector.FirstBeam + Ray];
		Beam.Pan = Projector.Side * Aim.Bearing + (Ray - (Rays - 1) / 2.0) * SpacingDegrees;
		Beam.Tilt = Aim.Elevation;
		Beam.Level = 1.0;
	}

	return Frame;
}

/** The lasers' instances of a stage: each instance's transform, and every instance's custom data. */
static TPair<TArray<FTransform>, TArray<float>> LaserInstances(APerihelionStage& Shown)
{
	const UInstancedStaticMeshComponent* const Beams = FindObjectFast<UInstancedStaticMeshComponent>(&Shown, FName(TEXT("LaserBeams")));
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

		It(TEXT("draw one instance per beam the frame shows, from its projector's aperture along its pan and tilt to the hall's first surface"), [this]() {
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
				int32 Dark = 0;

				for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
				{
					for (int32 Index = Projector.FirstBeam; Index < Projector.FirstBeam + Projector.Beams; ++Index)
					{
						const FLaserBeam& Beam = Frame.LaserBeams[Index];
						FTransform Instance;
						Beams->GetInstanceTransform(Index, Instance, false);
						const FString Where = FString::Printf(TEXT("beam %d at %.3f s"), Index, Seconds);

						// A ray the projector leaves out, masks or did not pass in the exposure is hidden, as an unlit one is.
						if (!LaserBeams::LineOf(Frame, Index).bIsLit)
						{
							Dark += Beam.Level >= LaserBeams::DarkLevel ? 1 : 0;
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

				AddInfo(FString::Printf(TEXT("%d beams shown at %.3f s, %d more programmed but not in the frame"), Lit, Seconds, Dark));
			}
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

		It(TEXT("shares one beam among the rays it draws, losing the blanked jumps between them"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[0];
			const FLinearColor Drawn = LaserBeams::DrawnFlux(FLinearColor::Green);

			const FShowFrame Single = Fan(Projector, 1, 5.0);
			TestEqual(TEXT("One ray takes the whole beam, with no jump"), LaserBeams::ScanOf(Single, Projector).OnShare, 1.0);
			TestNearlyEqual(TEXT("One ray's lumens"), Luminance(LaserBeams::LineOf(Single, Projector.FirstBeam).MeanFlux), Luminance(Drawn), 1e-3 * Luminance(Drawn));

			const FShowFrame Nine = Fan(Projector, 9, 5.0);
			const LaserBeams::FScan Scan = LaserBeams::ScanOf(Nine, Projector);
			double Shared = 0.0;

			for (int32 Ray = 0; Ray < 9; ++Ray)
			{
				Shared += Luminance(LaserBeams::LineOf(Nine, Projector.FirstBeam + Ray).MeanFlux);
			}

			AddInfo(FString::Printf(TEXT("Nine rays 5 degrees apart: a pass of %.3f ms, the beam on for %.1f %% of it"), Scan.PassSeconds * 1000.0, Scan.OnShare * 100.0));
			TestEqual(TEXT("Rays drawn"), Scan.Drawn, 9);
			TestTrue(TEXT("The jumps blank part of the pass"), Scan.OnShare > 0.3 && Scan.OnShare < 1.0);
			TestTrue(TEXT("A pass is every dwell and every jump"), Scan.PassSeconds > 9 * LaserBeams::Personality.DwellPoints / LaserBeams::Personality.PointsPerSecond);
			TestNearlyEqual(TEXT("The rays share the beam's light, less the blanking"), Shared, Luminance(Drawn) * Scan.OnShare, 1e-3 * Luminance(Drawn));
		});

		It(TEXT("shows the camera the rays its scanners pass in the exposure, which average to what the eye sees"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[0];
			FShowFrame Many = Fan(Projector, Projector.Beams, 1.5);
			const LaserBeams::FScan Scan = LaserBeams::ScanOf(Many, Projector);
			AddInfo(FString::Printf(TEXT("%d rays 1.5 degrees apart: a pass of %.2f ms against the exposure's 5 ms"), Scan.Drawn, Scan.PassSeconds * 1000.0));

			TestTrue(TEXT("A pass outlasts the exposure"), Scan.PassSeconds > LaserBeams::ExposureSeconds);

			constexpr int32 Moments = 1000;
			TArray<double> Recorded;
			Recorded.SetNumZeroed(Projector.Beams);
			int32 FewestShown = Projector.Beams;
			int32 MostShown = 0;

			for (int32 Moment = 0; Moment < Moments; ++Moment)
			{
				Many.DeviceSeconds = 20.0 + Moment * 0.0031;
				int32 Shown = 0;

				for (int32 Ray = 0; Ray < Projector.Beams; ++Ray)
				{
					const LaserBeams::FBeamLine Line = LaserBeams::LineOf(Many, Projector.FirstBeam + Ray);
					Shown += Line.bIsLit ? 1 : 0;
					Recorded[Ray] += Luminance(Line.Flux) / Moments;
				}

				FewestShown = FMath::Min(FewestShown, Shown);
				MostShown = FMath::Max(MostShown, Shown);
			}

			AddInfo(FString::Printf(TEXT("Rays a frame shows: %d to %d of %d"), FewestShown, MostShown, Projector.Beams));
			TestTrue(TEXT("No frame shows every ray"), MostShown < Projector.Beams);
			TestTrue(TEXT("Every frame shows some"), FewestShown > 0);

			for (int32 Ray = 0; Ray < Projector.Beams; ++Ray)
			{
				const double Mean = Luminance(LaserBeams::LineOf(Many, Projector.FirstBeam + Ray).MeanFlux);
				TestNearlyEqual(*FString::Printf(TEXT("Ray %d's light over many frames, what the eye sees"), Ray), Recorded[Ray], Mean, 0.05 * Mean);
			}

			const FShowFrame Few = Fan(Projector, 3, 1.5);
			TestTrue(TEXT("A short pass fits in the exposure"), LaserBeams::ScanOf(Few, Projector).PassSeconds < LaserBeams::ExposureSeconds);

			for (int32 Ray = 0; Ray < 3; ++Ray)
			{
				TestTrue(*FString::Printf(TEXT("A short pass shows ray %d in the frame"), Ray), LaserBeams::LineOf(Few, Projector.FirstBeam + Ray).bIsLit);
			}
		});

		It(TEXT("blanks a ray that would cross the audience less than 3 m over the floor, and leaves out a ray outside its scan field"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[0];
			const LaserBeams::FScanAim Aim = LaserBeams::AimOf(Projector);
			FShowFrame Frame = Fan(Projector, 3, 5.0);
			Frame.LaserBeams[Projector.FirstBeam].Tilt = -8.0;
			Frame.LaserBeams[Projector.FirstBeam + 2].Pan = Projector.Side * Aim.Bearing + LaserBeams::Personality.ScanDegrees / 2.0 + 1.0;

			const LaserBeams::FBeamLine Low = LaserBeams::LineOf(Frame, Projector.FirstBeam);
			const LaserBeams::FBeamLine Wide = LaserBeams::LineOf(Frame, Projector.FirstBeam + 2);
			const TOptional<double> Clearance = LaserBeams::AudienceClearance(Low.Start, Low.End);

			TestTrue(TEXT("The low ray crosses the audience under 3 m"), Clearance.IsSet() && *Clearance < 3.0);
			TestTrue(TEXT("The low ray is masked"), Low.Dark == LaserBeams::EBeamDark::Masked && !Low.bIsLit);
			TestTrue(TEXT("The wide ray is out of the scan field"), Wide.Dark == LaserBeams::EBeamDark::OutOfScan && !Wide.bIsLit);
			TestEqual(TEXT("The projector draws the masked ray and the middle one, not the wide one"), LaserBeams::ScanOf(Frame, Projector).Drawn, 2);
			TestTrue(TEXT("The middle ray shows"), LaserBeams::LineOf(Frame, Projector.FirstBeam + 1).bIsLit);

			const TOptional<double> Middle = LaserBeams::AudienceClearance(LaserBeams::LineOf(Frame, Projector.FirstBeam + 1).Start, LaserBeams::LineOf(Frame, Projector.FirstBeam + 1).End);
			TestTrue(TEXT("The middle ray keeps 3 m over the audience"), !Middle.IsSet() || *Middle >= 3.0);
		});

		It(TEXT("keeps every ray of the score at least 3 m over the audience wherever it shows"), [this]() {
			int32 Masked = 0;
			int32 OutOfScan = 0;

			for (double Seconds = 0.0; Seconds < Score::LoopSeconds; Seconds += 0.25)
			{
				const FShowFrame Frame = Score::FrameAt(Seconds, false);
				TArray<LaserBeams::FBeamLine> Lines;
				Lines.SetNum(LaserBeamCount);
				LaserBeams::LinesOf(Frame, Lines);

				for (const LaserBeams::FBeamLine& Line : Lines)
				{
					Masked += Line.Dark == LaserBeams::EBeamDark::Masked ? 1 : 0;
					OutOfScan += Line.Dark == LaserBeams::EBeamDark::OutOfScan ? 1 : 0;

					if (Line.bIsLit)
					{
						const TOptional<double> Clearance = LaserBeams::AudienceClearance(Line.Start, Line.End);

						if (Clearance && *Clearance < LaserBeams::Personality.AudienceClearanceMetres)
						{
							AddError(FString::Printf(TEXT("A ray at %.2f s shows %.2f m over the audience"), Seconds, *Clearance));
							return;
						}
					}
				}
			}

			AddInfo(FString::Printf(TEXT("Over the loop at 4 frames a second: %d rays masked by the safety zone, %d outside the scan field"), Masked, OutOfScan));
		});

		It(TEXT("costs the game thread little for every beam of the rig"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75, false);
			TArray<LaserBeams::FBeamLine> Lines;
			Lines.SetNum(LaserBeamCount);

			constexpr int32 Frames = 300;
			const double Start = FPlatformTime::Seconds();

			for (int32 Each = 0; Each < Frames; ++Each)
			{
				LaserBeams::LinesOf(Frame, Lines);
			}

			const double Milliseconds = (FPlatformTime::Seconds() - Start) * 1000.0 / Frames;
			AddInfo(FString::Printf(TEXT("The %d beams of a frame as drawn: %.3f ms"), LaserBeamCount, Milliseconds));
			TestTrue(FString::Printf(TEXT("%.3f ms a frame"), Milliseconds), Milliseconds < 0.5);
		});
	});

	Describe(TEXT("A held moment"), [this]() {
		It(TEXT("runs its scanners on the devices' clock, so a fan flickers on while the desk holds the show"), [this]() {
			const FLaserProjector& Projector = RigLayout::LaserProjectors()[0];
			const FShowFrame Many = Fan(Projector, Projector.Beams, 1.5);
			FShowFrame Later = Many;
			Later.DeviceSeconds += 0.0031;
			FShowFrame OtherShow = Many;
			OtherShow.Show.Clock.Seconds += 0.0031;
			int32 ChangedWithDevices = 0;
			int32 ChangedWithShow = 0;

			for (int32 Ray = 0; Ray < Projector.Beams; ++Ray)
			{
				const LaserBeams::FBeamLine Line = LaserBeams::LineOf(Many, Projector.FirstBeam + Ray);
				ChangedWithDevices += Line.Flux == LaserBeams::LineOf(Later, Projector.FirstBeam + Ray).Flux ? 0 : 1;
				ChangedWithShow += Line.Flux == LaserBeams::LineOf(OtherShow, Projector.FirstBeam + Ray).Flux ? 0 : 1;
			}

			TestTrue(TEXT("Rays the devices' clock changes"), ChangedWithDevices > 0);
			TestEqual(TEXT("Rays the show's clock alone changes"), ChangedWithShow, 0);

			// The desk holds 50.5 s, in act 3, whose lasers are lit, and every head comes to rest; the scanners still change what the stage shows.
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 50.5;
			Transport.bIsPlaying = false;
			Desk.SetTransport(Transport);

			for (int32 Frame = 0; Frame < 600; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
			}

			const double Before = Desk.Frame().DeviceSeconds;
			const uint64 Revision = Desk.Revision();
			Desk.Advance(1.0 / 60.0);

			TestNearlyEqual(TEXT("The devices' clock ran on with the world's time"), Desk.Frame().DeviceSeconds - Before, 1.0 / 60.0, 1e-9);
			TestTrue(TEXT("The desk shows something new while it holds lit lasers"), Desk.Revision() > Revision);
			TestEqual(TEXT("The transport held"), Desk.Seconds(), 50.5);
		});

		It(TEXT("lays the same beams in two worlds, whatever frames led each there (#2423)"), [this]() {
			TPair<TArray<FTransform>, TArray<float>> Runs[2];

			for (int32 Run = 0; Run < 2; ++Run)
			{
				UWorld* const Held = UWorld::CreateWorld(EWorldType::Game, false, *FString::Printf(TEXT("LaserBeamsSpecHeld%d"), Run));
				GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(Held);
				APerihelionStage* const Shown = Held->SpawnActor<APerihelionStage>();

				// The first world plays up to the moment at 60 frames a second, the second from further back at 24, and each then holds it for a different number of frames.
				FPerihelionTransport Transport;
				Transport.Seconds = Run == 0 ? 40.0 : 12.0;
				Transport.bIsPlaying = true;
				Shown->SetTransport(Transport);

				for (int32 Frame = 0; Frame < (Run == 0 ? 105 : 30); ++Frame)
				{
					Shown->Tick(Run == 0 ? 1.0f / 60.0f : 1.0f / 24.0f);
				}

				Transport.Seconds = 41.75;
				Transport.bIsPlaying = false;
				Shown->SetTransport(Transport);
				// A capture's hold, which freezes the scanners with the moment.
				Shown->Freeze();

				for (int32 Frame = 0; Frame < (Run == 0 ? 10 : 37); ++Frame)
				{
					Shown->Tick(1.0f / 60.0f);
				}

				Runs[Run] = LaserInstances(*Shown);
				GEngine->DestroyWorldContext(Held);
				Held->DestroyWorld(false);
			}

			if (!TestEqual(TEXT("Instances in the first world"), Runs[0].Key.Num(), 2 * LaserBeamCount) || !TestEqual(TEXT("Instances in the second world"), Runs[1].Key.Num(), 2 * LaserBeamCount))
			{
				return;
			}

			int32 Differing = 0;
			int32 Shown = 0;

			for (int32 Instance = 0; Instance < Runs[0].Key.Num(); ++Instance)
			{
				Differing += Runs[0].Key[Instance].Equals(Runs[1].Key[Instance], 0.0) ? 0 : 1;
				Shown += Runs[0].Key[Instance].GetScale3D().IsNearlyZero() ? 0 : 1;
			}

			AddInfo(FString::Printf(TEXT("Instances shown at the held moment: %d"), Shown));
			TestTrue(TEXT("Some beams show at the held moment"), Shown > 0);
			TestEqual(TEXT("Instances placed otherwise in the two worlds"), Differing, 0);
			TestTrue(TEXT("Every instance's custom data the same in the two worlds"), Runs[0].Value == Runs[1].Value);
		});
	});
}

#endif
