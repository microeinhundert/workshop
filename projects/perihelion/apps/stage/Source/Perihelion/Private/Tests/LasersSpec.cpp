#include "Misc/AutomationTest.h"
#include "UObject/Class.h"

#include "LaserBeams.h"
#include "RigSolids.h"
#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Tests/DesignSample.h"
#include "VenueLayout.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FLasersSpec, "Perihelion.Lasers", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The seconds of a beat of the score.
 */
static constexpr double Beat = 60.0 / 128.0;

/**
 * Whether a projector is lit.
 */
static bool IsLit(const Perihelion::FLaserState& Laser)
{
	return Laser.Level >= Perihelion::LaserBeams::DarkLevel;
}

/**
 * How many projectors a frame lights.
 */
static int32 LitCount(const Perihelion::FShowFrame& Frame)
{
	int32 Lit = 0;

	for (const Perihelion::FLaserState& Laser : Frame.Lasers)
	{
		Lit += IsLit(Laser) ? 1 : 0;
	}

	return Lit;
}

/**
 * How far a look's figure moved between two moments, degrees: the farthest any end of its stretches went, or a whole field where it turned
 * into a figure cut otherwise.
 */
static double MovedBy(const Perihelion::FLaserState& Before, const Perihelion::FLaserState& After)
{
	using namespace Perihelion;

	const LaserBeams::FScan First = LaserBeams::ScanOf(Before);
	const LaserBeams::FScan Second = LaserBeams::ScanOf(After);

	if (First.Stretches.Num() != Second.Stretches.Num())
	{
		return LaserBeams::Personality.ScanDegrees;
	}

	double Farthest = 0.0;

	for (int32 Stretch = 0; Stretch < First.Stretches.Num(); ++Stretch)
	{
		Farthest = FMath::Max(Farthest, FVector2D::Distance(First.Stretches[Stretch].From, Second.Stretches[Stretch].From));
	}

	return Farthest;
}

/**
 * How low over the audience a pass would run with nothing of the rig in its way, metres.
 */
static double LowestOverAudience(const Perihelion::FLaserProjector& Projector, const Perihelion::LaserBeams::FScan& Scan)
{
	using namespace Perihelion;

	const FVector Aperture = Projector.Aperture();
	double Lowest = TNumericLimits<double>::Max();

	for (const LaserBeams::FStretch& Stretch : Scan.Stretches)
	{
		for (const FVector2D& Point : {Stretch.From, Stretch.To})
		{
			const FVector Along = LaserBeams::Direction(Projector, Point);
			Lowest = FMath::Min(Lowest, LaserBeams::AudienceClearance(Aperture, Aperture + LaserBeams::ReachInHall(Aperture, Along) * Along).Get(Lowest));
		}
	}

	return Lowest;
}

/**
 * How near any of a frame's light passes to a point, metres: the distance to each stretch's whole wedge, its aperture
 * and its two ends.
 */
static double NearestTo(const FVector& Point, const TConstArrayView<Perihelion::LaserBeams::FBeamLine> Lines)
{
	double Nearest = TNumericLimits<double>::Max();

	for (const Perihelion::LaserBeams::FBeamLine& Line : Lines)
	{
		const FVector Closest = Line.FromEnd.Equals(Line.ToEnd) ? FMath::ClosestPointOnSegment(Point, Line.Start, Line.FromEnd) : FMath::ClosestPointOnTriangleToPoint(Point, Line.Start, Line.FromEnd, Line.ToEnd);
		Nearest = FMath::Min(Nearest, FVector::Distance(Point, Closest));
	}

	return Nearest;
}

/**
 * The light a set of lines carries, its three lines' shares added up: a measure to compare, not lumens.
 */
static double FluxOf(const TConstArrayView<Perihelion::LaserBeams::FBeamLine> Lines)
{
	double Flux = 0.0;

	for (const Perihelion::LaserBeams::FBeamLine& Line : Lines)
	{
		Flux += Line.Flux.R + Line.Flux.G + Line.Flux.B;
	}

	return Flux;
}

END_DEFINE_SPEC(FLasersSpec)

void FLasersSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lights the lasers where the design does, and keeps them dark where it does"), [this]() {
		const TValueOrError<DesignSample::FSample, FString>& Sample = DesignSample::Load();

		if (!TestTrue(Sample.HasError() ? *Sample.GetError() : TEXT("Design sample"), Sample.HasValue()))
		{
			return;
		}

		int32 Compared = 0;

		for (const DesignSample::FMoment& Moment : Sample.GetValue().Moments)
		{
			const FShowFrame Frame = Score::FrameAt(Moment.Seconds, false);
			const double CueLevel = Frame.Show.Cue.Level;

			// A look comes and goes through dark, so a moment inside a change is not compared.
			if (Moment.bIsSolo || Frame.Show.Clock.PhraseBeat < 0.5 || (CueLevel > 0.0 && CueLevel < 1.0))
			{
				continue;
			}

			double Brightest = 0.0;

			for (const DesignSample::FProjectorRow& Row : Moment.Projectors)
			{
				Brightest = FMath::Max(Brightest, Row.Level);
			}

			++Compared;
			TestEqual(FString::Printf(TEXT("Lit at %.3f s"), Moment.Seconds), LitCount(Frame) > 0, Brightest > 0.0);
		}

		AddInfo(FString::Printf(TEXT("%d moments compared"), Compared));
		TestTrue(TEXT("Moments compared"), Compared > 5);
	});

	It(TEXT("keeps the lasers dark through act 1 but for a cue's look"), [this]() {
		// Beat 4 of each of act 1's phrases, 16.875 and 24.375 s: a look would be fully up, and the answer cue has not begun.
		TestEqual(TEXT("Projectors lit in its first phrase"), LitCount(Score::FrameAt(36.0 * Beat, false)), 0);
		TestEqual(TEXT("Projectors lit in its second phrase"), LitCount(Score::FrameAt(52.0 * Beat, false)), 0);
	});

	It(TEXT("keeps every laser dark at 66 s, as the design does: act 4 plays no laser look, and its answer cue, fully up, calls none (#2458)"), [this]() {
		const FShowFrame Frame = Score::FrameAt(66.0, false);
		TestTrue(TEXT("The cue calls no laser look"), Frame.Show.Cue.Cue.Laser == ELaserCue::Off);
		TestEqual(TEXT("The cue's level"), Frame.Show.Cue.Level, 1.0, 1e-3);
		TestEqual(TEXT("Projectors lit"), LitCount(Frame), 0);
		// Beat 4 of the same phrase, before the cue begins, where the act's own look would show.
		TestEqual(TEXT("Projectors lit before the cue"), LitCount(Score::FrameAt(132.0 * Beat, false)), 0);
	});

	It(TEXT("programs every figure inside its projector's field, over the audience and fast enough to stand still"), [this]() {
		double Slowest = 0.0;
		double Lowest = TNumericLimits<double>::Max();
		int32 Faults = 0;

		for (int32 Quarter = 0; Quarter < FMath::FloorToInt32(4.0 * Score::LoopSeconds) && Faults < 5; ++Quarter)
		{
			const double Seconds = 0.25 * Quarter;
			const FShowFrame Frame = Score::FrameAt(Seconds, false);

			for (int32 Index = 0; Index < LaserProjectorCount; ++Index)
			{
				const FLaserState& Look = Frame.Lasers[Index];

				if (!IsLit(Look))
				{
					continue;
				}

				// The same figure in the middle of the field, where nothing of it can be cut off, is what it is meant to be.
				FLaserState Centred = Look;
				Centred.Pan = 0.0;
				Centred.Tilt = 0.0;
				const LaserBeams::FScan Scan = LaserBeams::ScanOf(Look);
				Slowest = FMath::Max(Slowest, Scan.PassSeconds);
				Lowest = FMath::Min(Lowest, LowestOverAudience(RigLayout::LaserProjectors()[Index], Scan));

				if (Scan.Stretches.Num() == 0 || Scan.Stretches.Num() != LaserBeams::ScanOf(Centred).Stretches.Num())
				{
					AddError(FString::Printf(TEXT("Projector %d at %.2f s leaves its field: %d stretches of light of %d"), Index, Seconds, Scan.Stretches.Num(), LaserBeams::ScanOf(Centred).Stretches.Num()));
					++Faults;
				}
			}
		}

		AddInfo(FString::Printf(TEXT("The slowest pass %.2f ms, the lowest light %.2f m over the audience"), Slowest * 1000.0, Lowest));
		TestTrue(TEXT("Something is drawn"), Slowest > 0.0);
		TestTrue(TEXT("Every pass comes round more than 20 times a second, so the eye sees it stand"), Slowest < 1.0 / 20.0);
		TestTrue(TEXT("Nothing under 3 m over the audience, so its safety zone has nothing to blank"), Lowest >= 3.0);
	});

	It(TEXT("keeps every laser dark within half a cell of its map and 10 cm of every view's lens, at every frame of the show, and takes little of its light for it"), [this]() {
		/**
		 * What a view's camera and the lasers have to do with each other over the show.
		 */
		struct FPass
		{
			/**
			 * How near the lens the light would pass with no zone to keep it off, metres.
			 */
			double Unspared = TNumericLimits<double>::Max();

			/**
			 * The show's moment of that, seconds.
			 */
			double UnsparedSeconds = 0.0;

			/**
			 * How near the lens the light passes, metres.
			 */
			double Spared = TNumericLimits<double>::Max();

			/**
			 * The light the view's zone takes by itself, added up over the frames.
			 */
			double Taken = 0.0;
		};

		FRigSolids Solids;
		TArray<LaserBeams::FBeamLine> Whole;
		TArray<LaserBeams::FBeamLine> Lines;
		TStaticArray<FPass, ViewCount> Passes;
		double Total = 0.0;
		double Taken = 0.0;
		int32 Inside = 0;

		// Sixty times a second, the frame rate the show plays at: a beam passes a lens in a few frames.
		for (int32 Sixtieth = 0; Sixtieth < FMath::FloorToInt32(60.0 * Score::LoopSeconds); ++Sixtieth)
		{
			const FShowFrame Frame = Score::FrameAt(Sixtieth / 60.0, false);
			const FCameraPlaces Cameras = Views::Places(Frame.Show.Clock.Act, Frame.Show.Clock.Seconds);
			Solids.Pose(Frame);
			LaserBeams::LinesOf(Frame, Solids, {}, Whole);
			LaserBeams::LinesOf(Frame, Solids, Cameras, Lines);
			const double Full = FluxOf(Whole);
			const bool bIsTaken = FluxOf(Lines) < Full;
			Total += Full;
			Taken += Full - FluxOf(Lines);

			for (int32 View = 0; View < ViewCount; ++View)
			{
				FPass& Pass = Passes[View];

				if (const double Distance = NearestTo(Cameras[View], Whole); Distance < Pass.Unspared)
				{
					Pass.Unspared = Distance;
					Pass.UnsparedSeconds = Frame.Show.Clock.Seconds;
				}

				for (const LaserBeams::FBeamLine& Line : Lines)
				{
					const double Distance = NearestTo(Cameras[View], MakeArrayView(&Line, 1));
					Pass.Spared = FMath::Min(Pass.Spared, Distance);
					// Half a cell of a map of 64 across a field of 50 degrees.
					Inside += Distance < 0.1 + FVector::Distance(Cameras[View], Line.Start) * FMath::Tan(FMath::DegreesToRadians(0.5 * 50.0 / 64.0)) ? 1 : 0;
				}

				if (bIsTaken)
				{
					LaserBeams::LinesOf(Frame, Solids, MakeArrayView(&Cameras[View], 1), Lines);
					Pass.Taken += Full - FluxOf(Lines);
					LaserBeams::LinesOf(Frame, Solids, Cameras, Lines);
				}
			}
		}

		for (int32 View = 0; View < ViewCount; ++View)
		{
			const FPass& Pass = Passes[View];
			const FString Name = StaticEnum<EPerihelionView>()->GetNameStringByValue(View);
			AddInfo(FString::Printf(
				TEXT("%s: the nearest light would pass %.3f m from its lens, at %.3f s, and passes %.3f m from it; its zone takes %.3f %% of the show's light"), *Name, Pass.Unspared, Pass.UnsparedSeconds, Pass.Spared, 100.0 * Pass.Taken / Total));
			TestTrue(FString::Printf(TEXT("%s's lens has 10 cm clear"), *Name), Pass.Spared >= 0.1);
		}

		AddInfo(FString::Printf(TEXT("The zones take %.3f %% of the show's light"), 100.0 * Taken / Total));
		TestEqual(TEXT("Stretches of light inside a zone"), Inside, 0);
		TestTrue(TEXT("Light a zone had to take"), Taken > 0.0);
		TestTrue(TEXT("Under a fiftieth of the show's light taken"), Taken < 0.02 * Total);
	});

	It(TEXT("changes from one look to the next only in the dark"), [this]() {
		constexpr double Step = 1.0 / 240.0;
		FShowFrame Before = Score::FrameAt(0.0, false);
		int32 Faults = 0;
		int32 Lit = 0;

		for (int32 Sample = 1; Sample < FMath::FloorToInt32(Score::LoopSeconds / Step) && Faults < 5; ++Sample)
		{
			const double Seconds = Step * Sample;
			const FShowFrame Now = Score::FrameAt(Seconds, false);

			for (int32 Index = 0; Index < LaserProjectorCount; ++Index)
			{
				const FLaserState& Was = Before.Lasers[Index];
				const FLaserState& Is = Now.Lasers[Index];
				const double Level = FMath::Min(Was.Level, Is.Level);
				Lit += Level > 0.05 ? 1 : 0;

				// Faster than 500 degrees a second is a jump, not a move; a chase steps on the beat, which is its look.
				if (Level > 0.05 && Was.Fill >= 1.0 && Is.Fill >= 1.0 && MovedBy(Was, Is) > 500.0 * Step)
				{
					AddError(FString::Printf(TEXT("Projector %d jumps to another look at %.3f s, lit at %.2f"), Index, Seconds, Level));
					++Faults;
				}

				if (FMath::Abs(Is.Level - Was.Level) > 0.1)
				{
					AddError(FString::Printf(TEXT("Projector %d's level jumps from %.2f to %.2f at %.3f s"), Index, Was.Level, Is.Level, Seconds));
					++Faults;
				}
			}

			Before = Now;
		}

		TestTrue(TEXT("Lit moments compared"), Lit > 1000);
	});

	It(TEXT("leaves the lasers dark from the end of a cue to the next downbeat, the look before the cue not flashing back"), [this]() {
		int32 Compared = 0;

		// Every phrase of 16 beats, in steps of a twentieth of a beat over its last beat, once its cue is more than half gone.
		for (int32 Phrase = 0; Phrase < Score::AnswerCues().Num(); ++Phrase)
		{
			for (int32 Step = 0; Step < 20; ++Step)
			{
				const FShowFrame Frame = Score::FrameAt((16.0 * Phrase + 15.0 + 0.05 * Step) * Beat, false);

				if (Frame.Show.Cue.Level < 0.5)
				{
					++Compared;
					TestEqual(FString::Printf(TEXT("Projectors lit at %.3f s"), Frame.Show.Clock.Seconds), LitCount(Frame), 0);
				}
			}
		}

		TestTrue(TEXT("Moments compared"), Compared > Score::AnswerCues().Num());
	});

	It(TEXT("lays a ceiling of flat sheets over the Floor View's camera in the sheet cue, its lowest within 3 m of it"), [this]() {
		// Phrase 0 answers with the sheet: its beat 12 is 5.6 s into the show.
		const FShowFrame Frame = Score::FrameAt(12.0 * Beat, false);
		const FVector Camera = Views::At(EPerihelionView::Floor, 0, 12.0 * Beat, 1.0, 0.0, 0.0).Position;
		double Nearest = TNumericLimits<double>::Max();
		int32 Sheets = 0;

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FLaserState& Look = Frame.Lasers[Projector.Index];

			if (!IsLit(Look))
			{
				continue;
			}

			++Sheets;
			TestTrue(FString::Printf(TEXT("Projector %d scans a flat sheet"), Projector.Index), Look.Pattern == ELaserPattern::Line && Look.Beams == 0 && Look.Height == 0.0);

			for (const LaserBeams::FStretch& Stretch : LaserBeams::ScanOf(Look).Stretches)
			{
				const FVector Along = LaserBeams::Direction(Projector, Stretch.From);
				const FVector Over = Projector.Aperture() + Along * ((Camera.Z - Projector.Aperture().Z) / Along.Z);

				if (FMath::Abs(Over.X - Camera.X) < 2.0)
				{
					Nearest = FMath::Min(Nearest, Over.Y - Camera.Y);
				}
			}
		}

		TestTrue(FString::Printf(TEXT("%d sheets"), Sheets), Sheets >= 6);
		TestTrue(FString::Printf(TEXT("The lowest passes %.2f m over the camera"), Nearest), Nearest > 0.4 && Nearest < 3.0);
	});

	It(TEXT("draws the orbit as tunnels the low pair scan toward the audience, one inside another with the innermost columns'"), [this]() {
		// Phrase 5 answers with the orbit: at its beat 12 (beat 92, 43.125 s) the cue is fully up.
		const FShowFrame Frame = Score::FrameAt(43.125, false);

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FLaserState& Look = Frame.Lasers[Projector.Index];
			const bool bIsWide = Projector.Bank == ELaserBank::Low;

			if (bIsWide)
			{
				TestTrue(FString::Printf(TEXT("Projector %d runs"), Projector.Index), IsLit(Look));
			}

			if (IsLit(Look))
			{
				TestTrue(FString::Printf(TEXT("Projector %d scans a circle"), Projector.Index), Look.Pattern == ELaserPattern::Circle && Look.Beams == 0);
				TestTrue(FString::Printf(TEXT("Projector %d's circle of %g degrees"), Projector.Index, Look.Width), bIsWide ? Look.Width > 20.0 : Look.Width < 15.0);
			}
		}
	});

	It(TEXT("parts the split cue's fans from the centre line, each side the other's mirror"), [this]() {
		// Phrase 1 answers with the split: from its beat 10 to its beat 14.
		const FShowFrame Early = Score::FrameAt(26.0 * Beat, false);
		const FShowFrame Late = Score::FrameAt(30.0 * Beat, false);
		int32 Fans = 0;

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FLaserState& Look = Late.Lasers[Projector.Index];

			if (!IsLit(Look))
			{
				continue;
			}

			++Fans;
			TestTrue(FString::Printf(TEXT("Projector %d draws a fan of beams"), Projector.Index), Look.Pattern == ELaserPattern::Line && Look.Beams >= 3);
			TestTrue(FString::Printf(TEXT("Projector %d moves out"), Projector.Index), Projector.Side * (Look.Pan - Early.Lasers[Projector.Index].Pan) > 5.0);

			for (const FLaserProjector& Other : RigLayout::LaserProjectors())
			{
				if (Other.Side != Projector.Side && Other.Housing.Equals(Projector.Housing * FVector(-1.0, 1.0, 1.0), 1e-6))
				{
					TestEqual(FString::Printf(TEXT("Projector %d mirrors %d"), Projector.Index, Other.Index), Late.Lasers[Other.Index].Pan, -Look.Pan, 1e-6);
				}
			}
		}

		TestTrue(FString::Printf(TEXT("%d fans"), Fans), Fans >= 4);
	});
}

#endif
