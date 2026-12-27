#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Fixtures/HoistMechanics.h"
#include "HoistPersonality.h"
#include "LaserBeams.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score/Opening.h"
#include "ScreenAtlas.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "SmoothedMotion.h"
#include "Svg/SvgDrawing.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The opening's programme: what comes when, that it asks the rig for nothing the rig cannot do, and that the show takes
 * it over where it ends. How the desk plays it is `DeskOpeningSpec`'s.
 */
BEGIN_DEFINE_SPEC(FOpeningSpec, "Perihelion.Opening", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The seconds of a beat of the opening.
 */
static constexpr double Beat = 60.0 / 128.0;

/**
 * The beats from one on, up to another and without it, so many apart.
 */
static TArray<double> BeatsFrom(const double First, const double End, const double Apart)
{
	TArray<double> Beats;

	for (int32 Place = 0; First + Place * Apart < End; ++Place)
	{
		Beats.Add(First + Place * Apart);
	}

	return Beats;
}

/**
 * The rig at a beat of the opening.
 */
static Perihelion::FShowFrame RigAt(const double At)
{
	return Perihelion::Opening::RigFrom(Perihelion::Opening::StateAt(At * Beat));
}

/**
 * The light of a frame's heads together.
 */
static double HeadsOf(const Perihelion::FShowFrame& Frame)
{
	double Light = 0.0;

	for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
	{
		Light += Perihelion::RigLights::Output(Frame.Fixtures[Id]);
	}

	return Light;
}

/**
 * The light of its lasers together.
 */
static double LasersOf(const Perihelion::FShowFrame& Frame)
{
	double Light = 0.0;

	for (const Perihelion::FLaserState& Laser : Frame.Lasers)
	{
		Light += Laser.Level;
	}

	return Light;
}

/**
 * The most light a tube of its pixel lines has.
 */
static double LinesOf(const Perihelion::FShowFrame& Frame)
{
	double Light = 0.0;

	for (const Perihelion::FPixelTubeState& Tube : Frame.PixelTubes)
	{
		Light = FMath::Max(Light, Tube.Level);
	}

	return Light;
}

/**
 * How bright the layers on the LED wall are together at most.
 */
static double WallOf(const Perihelion::FScreenState& Screens, const double At)
{
	double Light = 0.0;

	for (const Perihelion::FScreenLayer& Layer : Perihelion::OpeningPictures::WallAt(Screens, At))
	{
		Light += Layer.Level;
	}

	return Light;
}

/**
 * The checks of the name on the wall.
 */
void DefineName();

END_DEFINE_SPEC(FOpeningSpec)

void FOpeningSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lasts fourteen bars of the show's own tempo, 26.25 s"), [this]() {
		TestEqual(TEXT("Seconds"), Opening::LengthSeconds, 26.25);
		TestTrue(TEXT("Plays to its last frame"), Opening::IsPlaying(Opening::StateAt(26.24)));
		TestFalse(TEXT("Has ended"), Opening::IsPlaying(Opening::StateAt(26.25)));
	});

	It(TEXT("leaves the greeting three seconds and a half before the welcome, and the welcome six and a half before the dark"), [this]() {
		TestTrue(TEXT("The greeting's room"), (Opening::WelcomeBeat - Opening::GreetingBeat) * Beat >= 3.5);
		TestTrue(TEXT("The welcome's room"), (Opening::BlackBeat - Opening::WelcomeBeat) * Beat >= 6.5);
	});

	It(TEXT("adds one thing at a time: a spark and the runners, the orbit, the lasers, the name"), [this]() {
		FScreenState Screens;
		Screens.OpeningName = WallNames::DrawingOf(TEXT("Ada"));

		TestEqual(TEXT("Begins in the dark"), WallOf(Screens, 0.0) + LinesOf(RigAt(0.0)), 0.0, 1e-6);
		TestTrue(TEXT("The spark burns within the first beat"), WallOf(Screens, 1.0) > 0.3);
		TestTrue(TEXT("A runner crosses the dark"), LinesOf(RigAt(1.0)) > 0.0);

		for (const double At : BeatsFrom(0.0, Opening::WallBeat, 0.5))
		{
			TestEqual(FString::Printf(TEXT("Heads at beat %.1f"), At), HeadsOf(RigAt(At)), 0.0, 1e-6);
		}

		TestTrue(TEXT("The orbit joins the spark"), WallOf(Screens, Opening::WallBeat + 6.0) > WallOf(Screens, Opening::WallBeat) + 0.2);
		TestEqual(TEXT("No laser before their beat"), LasersOf(RigAt(Opening::LasersBeat)), 0.0, 1e-6);
		TestTrue(TEXT("The lasers open"), LasersOf(RigAt(Opening::LasersBeat + 4.0)) > 1.0);
		TestTrue(TEXT("The rig grows toward the name"), HeadsOf(RigAt(Opening::PullBeat)) > HeadsOf(RigAt(Opening::NameBeat)) && HeadsOf(RigAt(Opening::NameBeat)) > HeadsOf(RigAt(Opening::LasersBeat)));
	});

	It(TEXT("sends its first runner before the floor's eyes within two beats"), [this]() {
		// The camera on the floor sees a line only this far into the hall.
		constexpr double SeenTo = 9.5;
		const FPixelTubeState Tube = RigAt(2.0).PixelTubes[PixelLineCount / 2 * PixelTubesPerLine];

		TestTrue(TEXT("Is lit"), Tube.Level > 0.0);
		TestTrue(TEXT("The first head on the middle line is in sight"), PixelLines::FirstZ + PixelLines::LineLength + Tube.Speed * Tube.SinceStart < SeenTo);
	});

	It(TEXT("dims what the audience films with the hall, and lights it again with the hit"), [this]() {
		/**
		 * The brightest phone's screen at a beat.
		 */
		const auto PhonesAt = [](const double At) {
			double Brightest = 0.0;

			for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
			{
				Brightest = FMath::Max(Brightest, CrowdMotion::PoseAt(CrowdMotion::Character(Track), Score::LoopSeconds + (At - Opening::Beats) * Beat, RigAt(At).Crowd).ScreenLevel);
			}

			return Brightest;
		};

		TestTrue(TEXT("In the dark"), PhonesAt(8.0) > 0.0 && PhonesAt(8.0) < 0.5);
		TestEqual(TEXT("Before the risen sun"), PhonesAt(Opening::PullBeat), 1.0);
		TestTrue(TEXT("With the name alone"), PhonesAt(Opening::BlackBeat + 1.0) < 0.5);
	});

	It(TEXT("goes dark before the hit, all but the name, with every head on the mark it has in the show's first look"), [this]() {
		const FShowFrame First = Score::FrameAt(0.0);

		for (const double At : {51.0, 53.0, 55.0, 55.9})
		{
			const FShowFrame Frame = RigAt(At);
			TestEqual(FString::Printf(TEXT("Heads at beat %.1f"), At), HeadsOf(Frame), 0.0, 1e-6);
			TestEqual(FString::Printf(TEXT("Lasers at beat %.1f"), At), LasersOf(Frame), 0.0, 1e-6);
			TestEqual(FString::Printf(TEXT("Lines at beat %.1f"), At), LinesOf(Frame), 0.0, 1e-6);
		}

		const FShowFrame Last = RigAt(55.99);
		double Farthest = 0.0;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Farthest = FMath::Max3(Farthest, FMath::Abs(Last.Fixtures[Id].Pan - First.Fixtures[Id].Pan), FMath::Abs(Last.Fixtures[Id].Tilt - First.Fixtures[Id].Tilt));
		}

		TestTrue(FString::Printf(TEXT("The farthest head is %.3f degrees off its mark"), Farthest), Farthest < 0.5);
	});

	It(TEXT("strikes the show's first look with the hit, over three times as bright, and lets it ring out into the show as it is"), [this]() {
		/**
		 * The show's own rig some beats after the hit, as it is or with the opening ringing on in it.
		 */
		const auto ShowAt = [](const double After, const bool bIsRung) {
			FShowFrame Frame = Score::FrameAt(After * Beat);

			if (bIsRung)
			{
				Frame.Show.OpeningSeconds = Opening::LengthSeconds + After * Beat;
				Opening::RingOn(Frame);
			}

			return Frame;
		};

		TestTrue(TEXT("The heads with the hit"), HeadsOf(ShowAt(0.0, true)) > 3.0 * HeadsOf(ShowAt(0.0, false)));
		TestTrue(TEXT("The lines with the hit"), LinesOf(ShowAt(0.0, true)) > LinesOf(ShowAt(0.0, false)) + 0.3);

		for (const double After : BeatsFrom(0.5, Opening::RingBeats + 0.5, 0.5))
		{
			TestTrue(FString::Printf(TEXT("The heads ring out at %.1f beats"), After), HeadsOf(ShowAt(After, true)) <= HeadsOf(ShowAt(0.0, true)) + 1e-6);
		}

		TestEqual(TEXT("The heads once it has rung out"), HeadsOf(ShowAt(Opening::RingBeats, true)), HeadsOf(ShowAt(Opening::RingBeats, false)), 1e-6);
		TestEqual(TEXT("The lines once it has rung out"), LinesOf(ShowAt(Opening::RingBeats, true)), LinesOf(ShowAt(Opening::RingBeats, false)), 1e-6);
	});

	It(TEXT("asks no hoist for more than a chain hoist's speed, over the hand-over to the show too"), [this]() {
		/**
		 * The heights asked at a moment from the opening's start, seconds.
		 */
		const auto HeightsAt = [](const double Seconds) {
			const FShowState State = Opening::StateAt(Seconds);

			return FHoistMechanics::HeightsOf(Opening::IsPlaying(State) ? Opening::RigFrom(State) : Score::FrameAt(Seconds - Opening::LengthSeconds));
		};

		constexpr double Step = Mechanics::FSmoothedMotion::StepSeconds;
		FHoistMechanics::FHeights Before = HeightsAt(0.0);
		double Fastest = 0.0;

		for (int32 Place = 1; Place * Step < Opening::LengthSeconds + Opening::RingSeconds; ++Place)
		{
			const FHoistMechanics::FHeights Asked = HeightsAt(Place * Step);

			for (int32 Line = 0; Line < Asked.Num(); ++Line)
			{
				Fastest = FMath::Max(Fastest, FMath::Abs(Asked[Line] - Before[Line]) / Step);
			}

			Before = Asked;
		}

		TestTrue(FString::Printf(TEXT("The fastest line runs at %.3f m/s"), Fastest), Fastest < Personalities::Hoist.Speed);
		TestTrue(TEXT("And the trusses do fly"), Fastest > 0.3);
	});

	It(TEXT("keeps every laser over the audience's heads"), [this]() {
		double Lowest = TNumericLimits<double>::Max();

		for (const double At : BeatsFrom(Opening::LasersBeat, Opening::BlackBeat, 0.25))
		{
			const FShowFrame Frame = RigAt(At);

			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				const FLaserState& Laser = Frame.Lasers[Projector.Index];

				if (Laser.Level < LaserBeams::DarkLevel)
				{
					continue;
				}

				for (const LaserBeams::FStretch& Stretch : LaserBeams::ScanOf(Laser).Stretches)
				{
					for (const FVector2D& Point : {Stretch.From, Stretch.To})
					{
						const FVector Along = LaserBeams::Direction(Projector, Point);
						const FVector Aperture = Projector.Aperture();
						Lowest = FMath::Min(Lowest, LaserBeams::AudienceClearance(Aperture, Aperture + LaserBeams::ReachInHall(Aperture, Along) * Along).Get(Lowest));
					}
				}
			}
		}

		TestTrue(FString::Printf(TEXT("The lowest beam clears the audience by %.2f m"), Lowest), Lowest > 0.0);
	});

	It(TEXT("asks for no strobe, no flame, no jet and no shot"), [this]() {
		for (const double At : BeatsFrom(0.0, Opening::Beats, 0.5))
		{
			const FShowFrame Frame = RigAt(At);

			for (const FStrobeState& Strobe : Frame.Strobes)
			{
				TestTrue(FString::Printf(TEXT("A strobe at beat %.1f"), At), Strobe.Intensity == 0.0 && Strobe.Plates == 0.0);
			}

			const FEffectsState& Effects = Frame.Show.Effects;

			for (const FEffectCue& Cue : {Effects.Flames, Effects.Sparks, Effects.Jets, Effects.SmokeColumns, Effects.Confetti})
			{
				TestFalse(FString::Printf(TEXT("An effect at beat %.1f"), At), Cue.bIsRunning);
			}
		}
	});

	It(TEXT("has the audience stand and look, nobody jumping, and lets it go with the hit"), [this]() {
		FCrowdState Waits;
		Waits.bIsFromOpening = true;

		TestTrue(TEXT("Waits for its last beat"), CrowdMotion::EnergyAt(191, Waits) < 0.3);
		TestEqual(TEXT("Hears the show from its first"), CrowdMotion::EnergyAt(0, Waits), CrowdMotion::MusicEnergy(0));
		TestEqual(TEXT("The show's end is itself for who saw no opening"), CrowdMotion::EnergyAt(191, FCrowdState()), CrowdMotion::MusicEnergy(191));

		int32 Jumping = 0;

		for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
		{
			const CrowdMotion::FLayerPose Body = CrowdMotion::PoseAt(CrowdMotion::Character(Track), Score::LoopSeconds - 4.0 * Beat, Waits).Layer(CrowdAssets::ELayer::Body);
			Jumping += Body.Motion == EPerihelionCrowdMotion::Jump ? 1 : 0;
		}

		TestEqual(TEXT("Tracks that jump four beats before the hit"), Jumping, 0);
	});

	DefineName();
}

void FOpeningSpec::DefineName()
{
	using namespace Perihelion;

	It(TEXT("brings the name up letter by letter, none ever falling back, whole before the dark whatever its length"), [this]() {
		for (const int32 Letters : {1, 3, 10, WallNames::Longest})
		{
			for (int32 Letter = 0; Letter < Letters; ++Letter)
			{
				double Before = OpeningPictures::LetterAt(Opening::NameBeat, Letter, Letters);
				bool bHasFallen = Before > 0.0;

				for (const double At : BeatsFrom(Opening::NameBeat, Opening::Beats, 0.05))
				{
					const double Now = OpeningPictures::LetterAt(At, Letter, Letters);
					bHasFallen |= Now < Before;
					Before = Now;
				}

				TestFalse(FString::Printf(TEXT("Letter %d of %d falls back"), Letter, Letters), bHasFallen);
				TestEqual(FString::Printf(TEXT("Letter %d of %d as all goes dark"), Letter, Letters), OpeningPictures::LetterAt(Opening::PullBeat, Letter, Letters), 1.0, 1e-6);
			}
		}
	});

	It(TEXT("keeps the name at one brightness from its last letter to the hit"), [this]() {
		FScreenState Screens;
		Screens.OpeningName = WallNames::DrawingOf(TEXT("Ada"));

		/**
		 * The level of the layer that shows the name's surfaces at a beat, 0 where none does.
		 */
		const auto NameAt = [&Screens](const double At) {
			for (const FScreenLayer& Layer : OpeningPictures::WallAt(Screens, At))
			{
				if (Layer.Drawing == Screens.OpeningName && Layer.DrawingLook.Fill > 0.0)
				{
					return Layer.Level;
				}
			}

			return 0.0;
		};

		TestTrue(TEXT("Is there"), NameAt(Opening::PullBeat) > 0.5);

		for (const double At : BeatsFrom(Opening::PullBeat, Opening::Beats, 0.25))
		{
			TestEqual(FString::Printf(TEXT("At beat %.2f"), At), NameAt(At), NameAt(Opening::PullBeat), 1e-6);
		}
	});

	It(TEXT("keeps the picture behind the name darker the more letters it has, and gives it back as the name has flown"), [this]() {
		FScreenState Short;
		Short.OpeningName = WallNames::DrawingOf(TEXT("Ada"));
		FScreenState Long;
		Long.OpeningName = WallNames::DrawingOf(TEXT("The Extraordinarily Long Travelling Orchestra of Upper Bavaria and Its Many Friends"));

		TestEqual(TEXT("Before the name"), OpeningPictures::BehindNameAt(Short, Opening::NameBeat - 4.0), 1.0);
		TestTrue(TEXT("Behind a short one"), OpeningPictures::BehindNameAt(Short, Opening::PullBeat) < 0.5);
		TestTrue(TEXT("Behind a long one"), OpeningPictures::BehindNameAt(Long, Opening::PullBeat) < 0.5 * OpeningPictures::BehindNameAt(Short, Opening::PullBeat));
		TestEqual(TEXT("Once it has flown"), OpeningPictures::BehindNameAt(Short, Opening::Beats + 4.0), 1.0);
	});

	It(TEXT("shows the name on the LED wall alone, and no piece of it on another panel, the hit's first beats included"), [this]() {
		const ScreenAtlas::FFace& Wall = ScreenAtlas::Faces()[ScreenPanels::All()[0].Front];

		for (const double At : {Opening::NameBeat + 4.0, 53.0, Opening::Beats + 1.0})
		{
			const FShowState State = Opening::StateAt(At * Beat);
			FShowFrame Frame = Opening::IsPlaying(State) ? Opening::RigFrom(State) : Score::FrameAt(At * Beat - Opening::LengthSeconds);
			Frame.Show = State;
			Frame.Show.Screens.OpeningName = WallNames::DrawingOf(TEXT("Ada"));
			int32 Faces = 0;

			for (const FScreenUseDrawing& Picture : ScreenPictures::DrawingOf(Frame).Uses)
			{
				const bool bHasName = Picture.Layers.ContainsByPredicate([&Frame](const FScreenLayerDrawing& Layer) {
					return Layer.Drawing == Frame.Show.Screens.OpeningName;
				});

				for (const ScreenText::FStageFaceMap& Face : Picture.Faces)
				{
					if (bHasName)
					{
						++Faces;
						TestEqual(FString::Printf(TEXT("The face with the name at beat %.1f"), At), FIntPoint(Face.CornerAcross, Face.CornerDown), Wall.Corner);
					}
				}
			}

			TestEqual(FString::Printf(TEXT("Faces with the name at beat %.1f"), At), Faces, 1);
		}
	});

	It(TEXT("rings out on the wall with the hit and leaves the show's own picture alone after it"), [this]() {
		FScreenState Screens;
		Screens.OpeningName = WallNames::DrawingOf(TEXT("Ada"));

		TestTrue(TEXT("Nothing before the hit"), OpeningPictures::RingAt(Opening::Beats - 0.01).IsEmpty() && OpeningPictures::FlightAt(Screens, Opening::Beats - 0.01).IsEmpty());
		TestFalse(TEXT("The sparks with it"), OpeningPictures::RingAt(Opening::Beats).IsEmpty());
		TestFalse(TEXT("The name with it"), OpeningPictures::FlightAt(Screens, Opening::Beats).IsEmpty());
		TestTrue(TEXT("Nothing after it"), OpeningPictures::RingAt(Opening::Beats + Opening::RingBeats).IsEmpty() && OpeningPictures::FlightAt(Screens, Opening::Beats + Opening::RingBeats).IsEmpty());
	});
}

#endif
