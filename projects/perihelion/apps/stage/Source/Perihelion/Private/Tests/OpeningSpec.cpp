#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Fixtures/HoistMechanics.h"
#include "HoistPersonality.h"
#include "LaserBeams.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score/Eclipse.h"
#include "Score/Opening.h"
#include "ScreenAtlas.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "SmoothedMotion.h"
#include "Svg/SvgDrawing.h"
#include "VenueLayout.h"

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
 * A frame at a beat of the opening or of the show it leads into, with a name on the wall where one is given.
 */
static Perihelion::FShowFrame FrameAt(const double At, const TCHAR* const Name = nullptr)
{
	using namespace Perihelion;

	const FShowState State = Opening::StateAt(At * Beat);
	FShowFrame Frame = Opening::IsPlaying(State) ? Opening::RigFrom(State) : Score::FrameAt(At * Beat - Opening::LengthSeconds);
	Frame.Show = State;
	Frame.Show.Screens.OpeningName = Name ? WallNames::DrawingOf(Name) : nullptr;
	Opening::RingOn(Frame);

	return Frame;
}

/**
 * The colour an LED face shows of some pictures at a place of its own, held to full white.
 */
static FLinearColor ShownAt(const Perihelion::FScreenDrawing& Drawing, const int32 Face, const FVector2D& Within)
{
	using namespace Perihelion;

	const FIntPoint Corner = ScreenAtlas::Faces()[Face].Corner;
	FLinearColor Color = FLinearColor::Black;

	for (const FScreenUseDrawing& Use : Drawing.Uses)
	{
		for (const ScreenText::FStageFaceMap& Map : Use.Faces)
		{
			if (Corner == FIntPoint(Map.CornerAcross, Map.CornerDown))
			{
				Color = ScreenLight::ComposedOver(Color, Use, Map, Within);
			}
		}
	}

	return ScreenLight::HeldToWhite(Color);
}

/**
 * The luminance of a face on the mean over a grid of its places.
 */
static double LightOf(const Perihelion::FScreenDrawing& Drawing, const int32 Face)
{
	constexpr int32 Side = 9;
	double Light = 0.0;

	for (int32 Place = 0; Place < Side * Side; ++Place)
	{
		const int32 Row = Place / Side;
		Light += ShownAt(Drawing, Face, FVector2D((Place % Side + 0.5) / Side, (Row + 0.5) / Side) * 2.0 - 1.0).GetLuminance();
	}

	return Light / (Side * Side);
}

/**
 * The LED wall among the faces.
 */
static int32 WallFace()
{
	return Perihelion::ScreenPanels::All()[0].Front;
}

/**
 * A place of the LED wall by where it lies from the star, in half the wall's height.
 */
static FVector2D OnWall(const FVector2D& FromStar)
{
	return (Perihelion::Eclipse::Star + FromStar) / FVector2D(Perihelion::WallNames::WallHalfWidth, 1.0);
}

/**
 * The checks of the pictures on the screens.
 */
void DefinePictures();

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

	It(TEXT("lights the hall as the star does: not at all while it is a point, more as it nears, and not in the eclipse, where the lasers stand alone"), [this]() {
		for (const double At : BeatsFrom(0.0, Opening::FallBeat, 0.5))
		{
			const FShowFrame Frame = RigAt(At);
			TestEqual(FString::Printf(TEXT("The rig at beat %.1f"), At), HeadsOf(Frame) + LasersOf(Frame) + LinesOf(Frame), 0.0, 1e-6);
		}

		TestTrue(TEXT("Runners lead toward it"), LinesOf(RigAt(Opening::FallBeat + 2.0)) > 0.1);
		TestTrue(TEXT("The heads grow with it"), HeadsOf(RigAt(Opening::DiscBeat - 3.0)) > 4.0 * HeadsOf(RigAt(Opening::FallBeat + 6.0)) && HeadsOf(RigAt(Opening::FallBeat + 6.0)) > 0.0);
		TestTrue(TEXT("And fade with its crescent"), HeadsOf(RigAt(Opening::GreetingBeat)) < 0.5 * HeadsOf(RigAt(Opening::DiscBeat - 3.0)));
		TestEqual(TEXT("No laser before the eclipse"), LasersOf(RigAt(Opening::TotalityBeat)), 0.0, 1e-6);

		for (const double At : BeatsFrom(Opening::TotalityBeat, Opening::BlackBeat, 1.0))
		{
			const FShowFrame Frame = RigAt(At);
			TestEqual(FString::Printf(TEXT("Heads and lines at beat %.1f"), At), HeadsOf(Frame) + LinesOf(Frame), 0.0, 1e-6);
		}

		TestTrue(TEXT("The lasers open"), LasersOf(RigAt(Opening::TotalityBeat + 4.0)) > 1.0);
	});

	It(TEXT("sends its first runner before the floor's eyes within two beats of the fall"), [this]() {
		// The camera on the floor sees a line only this far into the hall.
		constexpr double SeenTo = 9.5;
		const FPixelTubeState Tube = RigAt(Opening::FallBeat + 2.0).PixelTubes[PixelLineCount / 2 * PixelTubesPerLine];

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

		TestTrue(TEXT("In the dark"), PhonesAt(3.0) > 0.0 && PhonesAt(3.0) < 0.4);
		TestTrue(TEXT("Before the large star"), PhonesAt(Opening::DiscBeat - 3.0) > 0.7);
		TestTrue(TEXT("Before the corona"), PhonesAt(Opening::NameBeat) > PhonesAt(3.0) && PhonesAt(Opening::NameBeat) < 0.7);
		TestTrue(TEXT("In the held breath"), PhonesAt(Opening::BlackBeat + 0.5) < 0.4);
	});

	It(TEXT("holds its breath for the last beat: no screen and no light, and every head on the mark it has in the show's first look"), [this]() {
		const FShowFrame First = Score::FrameAt(0.0);

		for (const double At : {Opening::BlackBeat, Opening::BlackBeat + 0.5, Opening::Beats - 0.01})
		{
			const FShowFrame Frame = FrameAt(At, TEXT("Ada"));
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(Frame);
			double Screens = 0.0;

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				Screens = FMath::Max(Screens, LightOf(Drawing, Face));
			}

			TestEqual(FString::Printf(TEXT("Heads at beat %.2f"), At), HeadsOf(Frame), 0.0, 1e-6);
			TestEqual(FString::Printf(TEXT("Lasers at beat %.2f"), At), LasersOf(Frame), 0.0, 1e-6);
			TestEqual(FString::Printf(TEXT("Lines at beat %.2f"), At), LinesOf(Frame), 0.0, 1e-6);
			TestEqual(FString::Printf(TEXT("The brightest screen at beat %.2f"), At), Screens, 0.0, 1e-6);
		}

		const FShowFrame Last = RigAt(55.99);
		double Farthest = 0.0;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Farthest = FMath::Max3(Farthest, FMath::Abs(Last.Fixtures[Id].Pan - First.Fixtures[Id].Pan), FMath::Abs(Last.Fixtures[Id].Tilt - First.Fixtures[Id].Tilt));
		}

		TestTrue(FString::Printf(TEXT("The farthest head is %.3f degrees off its mark"), Farthest), Farthest < 0.5);
	});

	It(TEXT("strikes the show's first look as the front of the hit reaches each head, the near ones first, far brighter than it rests, and lets it ring out into the show as it is"), [this]() {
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

		TestEqual(TEXT("Nothing before the front has come"), HeadsOf(ShowAt(0.0, true)) + LinesOf(ShowAt(0.0, true)), 0.0, 1e-6);
		TestTrue(TEXT("The heads once it has passed"), HeadsOf(ShowAt(1.5, true)) > 2.5 * HeadsOf(ShowAt(1.5, false)));
		TestTrue(TEXT("The lines as it passes"), LinesOf(ShowAt(0.7, true)) > 0.3);

		const FShowFrame Passing = ShowAt(0.5, true);
		double FarthestLit = 0.0;
		double NearestWaiting = TNumericLimits<double>::Max();

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const double Away = FVector::Distance(RigLayout::Fixtures()[Id].PlanPosition, VenueLayout::LedWall().Centre);
			const bool bIsLit = RigLights::Output(Passing.Fixtures[Id]) > 0.0;
			FarthestLit = bIsLit ? FMath::Max(FarthestLit, Away) : FarthestLit;
			NearestWaiting = !bIsLit && RigLights::Output(ShowAt(1.5, true).Fixtures[Id]) > 0.0 ? FMath::Min(NearestWaiting, Away) : NearestWaiting;
		}

		TestTrue(FString::Printf(TEXT("Half a beat on it has lit heads up to %.1f m off, and none from %.1f m on"), FarthestLit, NearestWaiting), FarthestLit > 10.0 && FarthestLit <= NearestWaiting);

		for (const double After : BeatsFrom(2.0, Opening::RingBeats + 0.5, 0.5))
		{
			TestTrue(FString::Printf(TEXT("The heads ring out at %.1f beats"), After), HeadsOf(ShowAt(After, true)) <= HeadsOf(ShowAt(1.5, true)) + 1e-6);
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

		for (const double At : BeatsFrom(Opening::TotalityBeat, Opening::BlackBeat, 0.25))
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

	DefinePictures();
	DefineName();
}

void FOpeningSpec::DefinePictures()
{
	using namespace Perihelion;

	It(TEXT("shows a point of light in the middle of the LED wall and nothing else until the fall begins"), [this]() {
		for (const double At : {1.0, 3.0, Opening::FallBeat - 1.0})
		{
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(FrameAt(At));
			TestTrue(FString::Printf(TEXT("The point at beat %.1f"), At), ShownAt(Drawing, WallFace(), OnWall(FVector2D::ZeroVector)).GetLuminance() > 0.3);
			TestEqual(FString::Printf(TEXT("The wall beside it at beat %.1f"), At), ShownAt(Drawing, WallFace(), OnWall(FVector2D(0.3, 0.0))).GetLuminance(), 0.0f, 1e-3f);

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				if (Face != WallFace() && LightOf(Drawing, Face) > 1e-3)
				{
					AddError(FString::Printf(TEXT("Face %d gives light at beat %.1f"), Face, At));
				}
			}
		}
	});

	It(TEXT("takes the star's light from the hall as the body moves before it, and leaves the corona round a black disc"), [this]() {
		const FScreenDrawing Before = ScreenPictures::DrawingOf(FrameAt(Opening::DiscBeat - 3.0));
		const FScreenDrawing Hidden = ScreenPictures::DrawingOf(FrameAt(Opening::NameBeat + 4.0));

		TestTrue(TEXT("The large star"), ShownAt(Before, WallFace(), OnWall(FVector2D::ZeroVector)).GetLuminance() > 0.25);

		for (int32 Turn = 0; Turn < 16; ++Turn)
		{
			const double Angle = UE_DOUBLE_TWO_PI * Turn / 16;
			const FVector2D Way(FMath::Cos(Angle), FMath::Sin(Angle));
			TestEqual(FString::Printf(TEXT("The disc at %d sixteenths of a turn"), Turn), ShownAt(Hidden, WallFace(), OnWall(0.9 * Eclipse::RingRadius * Way)).GetLuminance(), 0.0f, 1e-3f);

			// The ring's top stands at the wall's edge.
			if (Way.Y < 0.9)
			{
				TestTrue(FString::Printf(TEXT("The ring at %d sixteenths of a turn"), Turn), ShownAt(Hidden, WallFace(), OnWall(1.015 * Eclipse::RingRadius * Way)).GetLuminance() > 0.3);
			}
		}
	});

	It(TEXT("lets the hit run outward over the screens, the wall first and the farthest last, and fills them all"), [this]() {
		TMap<int32, double> Reached;

		for (const double After : BeatsFrom(0.0, 1.6, 0.05))
		{
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(FrameAt(Opening::Beats + After));

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				if (!Reached.Contains(Face) && LightOf(Drawing, Face) > 0.05)
				{
					Reached.Add(Face, After);
				}
			}
		}

		TestEqual(TEXT("Faces it has reached"), Reached.Num(), ScreenAtlas::Faces().Num());
		TestTrue(TEXT("The wall at once"), Reached.FindRef(WallFace()) < 0.11);

		// Each side's wings, inside out.
		for (const int32 First : {1, 6})
		{
			for (int32 Wing = First; Wing < First + 4; ++Wing)
			{
				TestTrue(FString::Printf(TEXT("Wing %d no later than the one outside it"), Wing), Reached.FindRef(ScreenPanels::All()[Wing].Front) <= Reached.FindRef(ScreenPanels::All()[Wing + 1].Front));
			}

			TestTrue(TEXT("The innermost well before the outermost"), Reached.FindRef(ScreenPanels::All()[First].Front) + 0.15 < Reached.FindRef(ScreenPanels::All()[First + 4].Front));
		}
	});

	It(TEXT("gives way to the show's own picture once the front has passed, and is gone when it has rung out"), [this]() {
		TestEqual(TEXT("Alone at first"), OpeningPictures::RemainingAt(Opening::Beats + 2.0), 1.0);
		TestEqual(TEXT("Gone"), OpeningPictures::RemainingAt(Opening::Beats + Opening::RingBeats), 0.0);
		TestEqual(TEXT("The show's one picture"), ScreenPictures::PicturesOf(FrameAt(Opening::Beats + Opening::RingBeats).Show.Screens, {}).Num(), 1);
	});

	It(TEXT("keeps space black round the star in the fall: its light falls off with the way from it, and the farthest wings are dark"), [this]() {
		for (const double At : {15.0, Opening::DiscBeat - 3.0, Opening::DiscBeat + 2.0})
		{
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(FrameAt(At));
			const double Near = LightOf(Drawing, WallFace());
			const double Wing = LightOf(Drawing, ScreenPanels::All()[6].Front);
			const double Farthest = LightOf(Drawing, ScreenPanels::All()[10].Front);
			TestTrue(FString::Printf(TEXT("Beat %.0f: the wall gives %.4f, its nearest wing %.4f, the farthest %.4f"), At, Near, Wing, Farthest), Near > 4.0 * FMath::Max(Wing, Farthest) && Farthest < 0.01);
		}
	});

	It(TEXT("holds the lens's flares back as the hit falls, and gives them back once it has rung out"), [this]() {
		TestEqual(TEXT("Before the hit"), Opening::FlaresAt(Opening::StateAt(Opening::LengthSeconds - 0.1)), 1.0);
		TestEqual(TEXT("With it"), Opening::FlaresAt(Opening::StateAt(Opening::LengthSeconds + Beat)), 0.0);
		TestEqual(TEXT("Rung out"), Opening::FlaresAt(Opening::StateAt(Opening::LengthSeconds + Opening::RingSeconds)), 1.0);
		TestEqual(TEXT("A show without an opening"), Opening::FlaresAt({}), 1.0);
	});

	It(TEXT("gives sound light on every face at every beat"), [this]() {
		for (const double At : BeatsFrom(0.0, Opening::Beats + Opening::RingBeats, 0.75))
		{
			const FScreenDrawing Drawing = ScreenPictures::DrawingOf(FrameAt(At, TEXT("Ada")));

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				if (const double Light = LightOf(Drawing, Face); !FMath::IsFinite(Light) || Light < 0.0)
				{
					AddError(FString::Printf(TEXT("Face %d gives %.3f at beat %.2f"), Face, Light, At));
				}
			}
		}
	});
}

void FOpeningSpec::DefineName()
{
	using namespace Perihelion;

	It(TEXT("lets the name rise whole and in its place, its level only growing and its size settling, still after two beats"), [this]() {
		const FScreenState Screens = FrameAt(Opening::NameBeat, TEXT("Ada")).Show.Screens;
		constexpr double Risen = Opening::NameBeat + 2.0;
		double Level = 0.0;
		double Scale = 1.05;

		for (const double At : BeatsFrom(Opening::NameBeat + 0.05, Risen + 2.0, 0.05))
		{
			const TArray<FScreenLayer> Names = OpeningPictures::WallAt(Screens, At).FilterByPredicate([](const FScreenLayer& Layer) {
				return Layer.Drawing.IsValid();
			});

			if (!TestEqual(FString::Printf(TEXT("Layers with the name at beat %.2f"), At), Names.Num(), 1))
			{
				return;
			}

			const FScreenLayer& Name = Names[0];
			TestTrue(FString::Printf(TEXT("No letter apart from the others at beat %.2f"), At), Name.DrawingLook.Elements.IsEmpty() && Name.Position == Eclipse::Star);
			TestTrue(FString::Printf(TEXT("Beat %.2f: level %.3f after %.3f, size %.4f after %.4f"), At, Name.Level, Level, Name.Scale, Scale), Name.Level >= Level && Name.Scale <= Scale && Name.Scale <= 1.041);

			if (At >= Risen)
			{
				TestEqual(FString::Printf(TEXT("Its size at beat %.2f"), At), Name.Scale, 1.0, 1e-6);
			}

			Level = Name.Level;
			Scale = Name.Scale;
		}

		TestEqual(TEXT("Its level once it has risen"), Level, 0.5, 1e-6);
	});

	It(TEXT("lets the corona swell once with the name, and breathe again a bar after"), [this]() {
		const FScreenState Screens = FrameAt(Opening::NameBeat).Show.Screens;
		/**
		 * How bright the corona is at a beat, 0 where there is none.
		 */
		const auto GlowAt = [&Screens](const double At) {
			const FScreenLayer* const Halo = OpeningPictures::LayersAt(Screens, At).FindByPredicate([](const FScreenLayer& Layer) {
				return Layer.Generator == EScreenGenerator::Halo;
			});

			return Halo ? Halo->Glow : 0.0;
		};

		TestEqual(TEXT("As the name begins"), GlowAt(Opening::NameBeat), 1.0, 1e-6);
		TestTrue(TEXT("Brightest as the name has risen"), GlowAt(Opening::NameBeat + 2.0) > 1.3 && GlowAt(Opening::NameBeat + 2.0) > GlowAt(Opening::NameBeat + 1.0) && GlowAt(Opening::NameBeat + 2.0) > GlowAt(Opening::NameBeat + 3.0));
		TestEqual(TEXT("A bar after"), GlowAt(Opening::NameBeat + 6.0), 1.0, 1e-6);
	});

	It(TEXT("sets every name light on black in the eclipse and black on light in the star, whatever its length"), [this]() {
		for (const TCHAR* const Name : {TEXT("Ada"), WallNames::StagesOwn, TEXT("The Extraordinarily Long Travelling Orchestra of Upper Bavaria and Its Many Friends")})
		{
			const FShowFrame Frame = FrameAt(Opening::BlackBeat - 4.0, Name);
			const FScreenDrawing Eclipsed = ScreenPictures::DrawingOf(Frame);
			const FScreenDrawing Freed = ScreenPictures::DrawingOf(FrameAt(Opening::Beats + 3.0, Name));
			const double Reach = WallNames::InsideRing * WallNames::RingRound(*Frame.Show.Screens.OpeningName);
			double Lightest = 0.0;
			double Least = 1.0;
			int32 Black = 0;
			int32 Places = 0;

			for (int32 Place = 0; Place < 120 * 60; ++Place)
			{
				const int32 Row = Place / 120;
				const FVector2D From((Place % 120 / 59.5 - 1.0) * Reach, (Row / 29.5 - 1.0) * WallNames::MostHalfHeight);

				if (From.Size() > Reach || FMath::Abs(OnWall(From).Y) > 1.0)
				{
					continue;
				}

				const double InEclipse = ShownAt(Eclipsed, WallFace(), OnWall(From)).GetLuminance();
				const double InStar = ShownAt(Freed, WallFace(), OnWall(From)).GetLuminance();
				Lightest = FMath::Max(Lightest, InEclipse);
				Least = FMath::Min(Least, InStar);
				Black += InEclipse < 0.03 ? 1 : 0;
				++Places;
			}

			TestTrue(FString::Printf(TEXT("\"%s\" in the eclipse, %.2f at its lightest"), Name, Lightest), Lightest > 0.3 && Lightest < 0.6);
			TestTrue(FString::Printf(TEXT("Round \"%s\" it is black, %d of %d places"), Name, Black, Places), Black > Places / 3);
			TestTrue(FString::Printf(TEXT("\"%s\" in the star, %.2f at its darkest"), Name, Least), Least < 0.05);
		}
	});

	It(TEXT("shows the name on the LED wall alone, and no piece of it on another panel, the hit's first beats included"), [this]() {
		const ScreenAtlas::FFace& Wall = ScreenAtlas::Faces()[ScreenPanels::All()[0].Front];

		for (const double At : {Opening::NameBeat + 4.0, 53.0, Opening::Beats + 2.0, Opening::Beats + 5.0})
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
}

#endif
