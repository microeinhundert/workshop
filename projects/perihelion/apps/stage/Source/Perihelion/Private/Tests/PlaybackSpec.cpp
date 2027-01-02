#include "Misc/AutomationTest.h"

#include <atomic>

#include "Algo/AnyOf.h"
#include "Async/ParallelFor.h"
#include "HAL/Event.h"

#include "Crowd/CrowdMotion.h"
#include "Performer/PerformerMotion.h"
#include "RigLayout.h"
#include "Score/Music.h"
#include "Score/Opening.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Screens/ScreenMoment.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "Stage/Desk.h"
#include "Stage/HeldScreens.h"
#include "Stage/Playback.h"
#include "Stage/ScreenPresets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the desk plays, whichever source that is: here also a small score of its own, beside the built-in one.
 */
BEGIN_DEFINE_SPEC(FPlaybackSpec, "Perihelion.Playback", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FPlaybackSpec)

namespace
{
	using namespace Perihelion;

	/**
	 * Eleven seconds at 120 beats a minute, in three acts that start at 0, 4 and 7 s.
	 */
	FMusic ShortMusic()
	{
		return FMusic({{.Beat = 0.0, .Tempo = 120.0}}, {{.Beats = 8, .PhraseBeats = 8}, {.Beats = 6, .PhraseBeats = 8}, {.Beats = 8, .PhraseBeats = 8}});
	}

	/**
	 * Thirty-six seconds in phrases of eight beats and three acts that start at 0, 12 and 20 s, on the beats 0, 24 and
	 * 44: a loud one, a quiet one that no performer cheers and the cameras open for, and the loudest. Its tempo is 120
	 * beats a minute, from beat 28, at 14 s, 160, and from beat 60, at 26 s, 96.
	 */
	FMusic ChangingMusic()
	{
		return FMusic({{.Beat = 0.0, .Tempo = 120.0}, {.Beat = 28.0, .Tempo = 160.0}, {.Beat = 60.0, .Tempo = 96.0}}, {
																														  {.Beats = 24, .PhraseBeats = 8, .Energy = 0.6, .DropBeat = 4.0, .DropLift = 0.2, .FlamePhrases = {0, 1, 2}, .bIsCheered = true},
																														  {.Beats = 20, .PhraseBeats = 8, .Energy = 0.3, .DropBeat = 4.0, .DropLift = 0.1, .WallRide = 1.0, .AudienceRide = 0.5},
																														  {.Beats = 32, .PhraseBeats = 8, .Energy = 0.75, .DropBeat = 4.0, .DropLift = 0.2, .bIsCheered = true},
																													  });
	}

	/**
	 * Forty seconds at 240 beats a minute, in one act and phrases of 32 beats, as long as eight seconds.
	 */
	FMusic FastMusic()
	{
		return FMusic({{.Beat = 0.0, .Tempo = 240.0}}, {{.Beats = 160, .PhraseBeats = 32}});
	}

	/**
	 * What a small score does beyond its rig.
	 */
	struct FSmallScoreExtras
	{
		/**
		 * After how many beats it fires a jet and the confetti cannons, again and again from its start; 0 for never.
		 */
		double ShotBeats = 0.0;

		/**
		 * What is told each time its pictures are asked for, on whichever thread that is.
		 */
		TFunction<void()> OnPictures = []() {};
	};

	/**
	 * A score to a music of three acts. Everything it shows tells its moment: the heads' light
	 * comes up with it, their gobo is its act's number and their tilt the height they hang at.
	 */
	class FSmallScore final : public IScoreSource
	{
	public:
		/**
		 * Plays a music, the short one unless told otherwise.
		 */
		explicit FSmallScore(FMusic InPlayed = ShortMusic(), FSmallScoreExtras InExtras = {}) : Played(MoveTemp(InPlayed)), Extras(MoveTemp(InExtras))
		{
		}

		/**
		 * The music it plays.
		 */
		const FMusic& Music() const override
		{
			return Played;
		}

		/**
		 * Its rails, a metre higher in the second act, and its battens, which hang still.
		 */
		void Hang(FShowFrame& Frame) const override
		{
			for (FTrussState& Rail : Frame.Rails)
			{
				Rail.Height = Frame.Show.Clock.Act == 1 ? 13.0 : 12.0;
			}

			for (FTrussState& Batten : Frame.Flown)
			{
				Batten.Height = 14.0;
			}
		}

		/**
		 * Its heads, each telling the moment, the act and the height it hangs at.
		 */
		void Light(FShowFrame& Frame, const TConstArrayView<TOptional<int32>> WaitingGobos) const override
		{
			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				FFixtureState& Head = Frame.Fixtures[Id];
				Head.Dimmer = Frame.Show.Clock.Seconds / Played.LengthSeconds();
				Head.Tilt = RigLayout::CarrierState(Frame, RigLayout::Fixtures()[Id].Carrier).Height;
				Head.RotatingGobo = (WaitingGobos.IsEmpty() ? TOptional<int32>() : WaitingGobos[Id]).Get(Frame.Show.Clock.Act);
			}
		}

		/**
		 * One picture in the screens' first colour.
		 */
		TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const override
		{
			Extras.OnPictures();

			return {{.Layers = {ScreenMoment::LayerAt({.Generator = EScreenGenerator::Gradient, .Palette = {Screens.Primary}}, Clock.Beat)}}};
		}

	protected:
		/**
		 * Its state, on the clock of its music.
		 */
		FShowState MakeState(const double Seconds) const override
		{
			FShowState State;
			State.Clock.Seconds = Seconds;
			State.Clock.Beat = Played.BeatAt(Seconds);
			State.Clock.Tempo = Played.TempoAt(State.Clock.Beat);
			State.Clock.Act = Played.MomentAt(State.Clock.Beat).Act;
			State.RoofBeat = State.Clock.Beat;
			State.Palette.Primary = FLinearColor::Green;
			State.Screens.Primary = State.Palette.Primary;
			State.BafflesDown = 0.25;

			if (Extras.ShotBeats > 0.0)
			{
				const double FiredAt = Played.SecondsAt(FMath::FloorToDouble(State.Clock.Beat / Extras.ShotBeats) * Extras.ShotBeats);
				const FDeviceShot Shot{.bHasFired = true, .SinceFiredSeconds = FMath::Max(Seconds - FiredAt, 0.0), .DurationSeconds = 0.25};
				State.Effects.Devices.Co2Jets[0] = {.bIsArmed = true, .Shot = Shot};
				State.Effects.Devices.Confetti.bIsArmed = true;
				State.Effects.Devices.Confetti.Pieces = 100;
				State.Effects.Devices.Confetti.Shot = Shot;
			}

			return State;
		}

	private:
		/**
		 * The music.
		 */
		const FMusic Played;

		/**
		 * What it does beyond its rig.
		 */
		const FSmallScoreExtras Extras;
	};

	/**
	 * A desk that plays the small score to a music, standing at a moment, seconds.
	 */
	TUniquePtr<FDesk> DeskAt(const double Seconds, FMusic Music = ShortMusic())
	{
		TUniquePtr<FDesk> Desk = MakeUnique<FDesk>(MakeShared<FSmallScore>(MoveTemp(Music)));
		Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = false});

		return Desk;
	}

	/**
	 * How far open a View stands in a frame, stops.
	 */
	double OpenIn(const FShowFrame& Frame, const EPerihelionView View)
	{
		return Frame.OpenStops[static_cast<int32>(View)];
	}

	/**
	 * What a track of the crowd plays in a frame.
	 */
	CrowdMotion::FTrackPose CrowdIn(const FShowFrame& Frame, const int32 Track)
	{
		return CrowdMotion::PoseAt(CrowdMotion::Character(Track), IPlaybackSource::Of(Frame.Show).Music(), Frame.Show.Clock.Seconds, Frame.Crowd);
	}

	/**
	 * Whether no head, laser, strobe, tube, screen or edge light gives light in a frame.
	 */
	bool IsDark(const FShowFrame& Frame)
	{
		const bool bIsAnyHeadLit = Algo::AnyOf(Frame.Fixtures, [](const FFixtureState& Head) {
			return Head.Dimmer > 0.0;
		});
		const bool bIsAnyLaserLit = Algo::AnyOf(Frame.Lasers, [](const FLaserState& Laser) {
			return Laser.Level > 0.0;
		});
		const bool bIsAnyStrobeLit = Algo::AnyOf(Frame.Strobes, [](const FStrobeState& Strobe) {
			return Strobe.Intensity > 0.0 || Strobe.Plates > 0.0;
		});
		const bool bIsAnyTubeLit = Algo::AnyOf(Frame.PixelTubes, [](const FPixelTubeState& Tube) {
			return Tube.Level > 0.0;
		});

		const FShowPalette& Edges = Frame.Show.Palette;
		const bool bIsAnyEdgeLit = Edges.Primary != FLinearColor::Black || Edges.Secondary != FLinearColor::Black;

		return !bIsAnyEdgeLit && !bIsAnyHeadLit && !bIsAnyLaserLit && !bIsAnyStrobeLit && !bIsAnyTubeLit && IPlaybackSource::Of(Frame.Show).PicturesFrom(Frame.Show.Screens, Frame.Show.Clock).IsEmpty();
	}

	/**
	 * How many of the crowd's tracks jump in a frame.
	 */
	int32 JumpingIn(const FShowFrame& Frame)
	{
		int32 Jumping = 0;

		for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
		{
			Jumping += CrowdIn(Frame, Track).Layer(CrowdAssets::ELayer::Body).Motion == EPerihelionCrowdMotion::Jump ? 1 : 0;
		}

		return Jumping;
	}

	/**
	 * Whether the performer has a hand up in a frame.
	 */
	bool IsHandUpIn(const FShowFrame& Frame)
	{
		const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> Layers = PerformerMotion::PoseAt(IPlaybackSource::Of(Frame.Show).Music(), Frame.Show.Clock.Seconds, Frame.Crowd);

		return Layers[static_cast<int32>(PerformerMotion::ELayer::Hands)].Clip == static_cast<int32>(EPerihelionPerformerMove::HandUp);
	}

	/**
	 * A head on a rail, by its place in the rig.
	 */
	int32 HeadOnRail(const int32 Rail)
	{
		return RigLayout::Fixtures().IndexOfByPredicate([Rail](const FRigFixture& Fixture) {
			return Fixture.Group == EFixtureGroup::Rails && Fixture.Carrier.Index == Rail;
		});
	}

	/**
	 * Whether two frames show the same: their rigs, their audiences, their moments and the light of their pictures.
	 */
	bool AreAlike(const FShowFrame& One, const FShowFrame& Other)
	{
		return One.Fixtures == Other.Fixtures && One.Rails == Other.Rails && One.Flown == Other.Flown && One.Lasers == Other.Lasers && One.Strobes == Other.Strobes && One.PixelTubes == Other.PixelTubes && One.Crowd.StoodBeats == Other.Crowd.StoodBeats &&
			   One.Show.Clock == Other.Show.Clock && One.Show.Screens == Other.Show.Screens && One.Picture == Other.Picture;
	}

	/**
	 * Whether two frames show the same but for the rounding that a moment some rounds on leaves: where
	 * the score stands, how each head points and shines, and the pictures.
	 */
	bool AreNearlyAlike(const FShowFrame& One, const FShowFrame& Other)
	{
		constexpr double Rounding = 1e-6;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Head = One.Fixtures[Id];
			const FFixtureState& Beside = Other.Fixtures[Id];

			if (!FMath::IsNearlyEqual(Head.Pan, Beside.Pan, Rounding) || !FMath::IsNearlyEqual(Head.Tilt, Beside.Tilt, Rounding) || !FMath::IsNearlyEqual(Head.Dimmer, Beside.Dimmer, Rounding))
			{
				return false;
			}
		}

		return FMath::IsNearlyEqual(One.Show.Clock.Seconds, Other.Show.Clock.Seconds, Rounding) && FMath::IsNearlyEqual(One.Show.Clock.Beat, Other.Show.Clock.Beat, Rounding) && One.Show.Clock.Act == Other.Show.Clock.Act &&
			   One.Show.Screens.Look == Other.Show.Screens.Look;
	}

	/**
	 * Longer than a rail takes to any height these Specs ask of it, 4 m at half a metre a second at most, seconds.
	 */
	constexpr double TravelSeconds = 12.0;

	/**
	 * Has a desk play on for a while, seconds, sixty frames to each.
	 */
	void PlayOn(FDesk& Desk, const double Seconds)
	{
		for (int32 Drawn = 0; Drawn < FMath::RoundToInt32(60.0 * Seconds); ++Drawn)
		{
			Desk.Advance(1.0 / 60.0);
		}
	}

	/**
	 * A plain picture on every LED panel that crosses in over eight beats from where its crossing starts.
	 */
	FPerihelionScreens CrossingIn(const EPerihelionScreenCrossingStart Start)
	{
		FPerihelionScreenUse Use;
		FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
		Layer.Name = TEXT("Plain");
		Layer.Generator = EPerihelionScreenGenerator::Gradient;
		Layer.Beats = 0.0;
		Use.Crossing.Kind = EPerihelionScreenCrossingKind::Cross;
		Use.Crossing.Beats = 8.0;
		Use.Crossing.Start = Start;

		return {{Use}};
	}

	/**
	 * A phaser that has the first head's light on for four beats and out for four.
	 */
	FPerihelionFixtures Blinking()
	{
		FPerihelionFixture Head;
		Head.Id = 0;
		FPerihelionNumberPhaser& Phaser = Head.Parameters.Dimmer.Phaser;
		Phaser.Beats = 8.0;
		Phaser.Steps.SetNum(2);
		Phaser.Steps[0].Value = 1.0;
		Phaser.Steps[0].Transition = 0.0;
		Phaser.Steps[1].Transition = 0.0;

		return {{Head}};
	}
}

void FPlaybackSpec::Define()
{
	It(TEXT("gives one frame for one moment, however many threads ask a source at once"), [this]() {
		const TSharedRef<const IScoreSource> Small = MakeShared<FSmallScore>();
		constexpr int32 StepCount = 300;

		for (const TSharedRef<const IPlaybackSource>& Source : TArray<TSharedRef<const IPlaybackSource>>{Score::BuiltIn(), Small, MakeShared<FOpeningSource>(Score::BuiltIn()), MakeShared<FOpeningSource>(Small)})
		{
			TArray<FShowFrame> AtOnce;
			AtOnce.SetNum(StepCount);
			ParallelFor(StepCount, [&AtOnce, &Source](const int32 Step) {
				AtOnce[Step] = Score::FrameFrom(Source->StateAt(Step * 0.1));
			});
			int32 Alike = 0;

			for (int32 Step = 0; Step < StepCount; ++Step)
			{
				Alike += AreAlike(AtOnce[Step], Score::FrameFrom(Source->StateAt(Step * 0.1))) ? 1 : 0;
			}

			TestEqual(TEXT("Frames alike to the bit"), Alike, StepCount);
		}
	});

	It(TEXT("says of every state what played it, and takes one nothing played for the built-in score's"), [this]() {
		const TSharedRef<const IScoreSource> Small = MakeShared<FSmallScore>();

		TestTrue(TEXT("The small score's"), &IPlaybackSource::Of(Small->StateAt(1.0)) == &Small.Get());
		TestTrue(TEXT("Nothing's"), &IPlaybackSource::Of(FShowState()) == &Score::BuiltIn().Get());
	});

	It(TEXT("shows another score's rig, act and pictures"), [this]() {
		const TUniquePtr<FDesk> Desk = DeskAt(5.5);
		// The rails set out as the act began, and are still on their way.
		PlayOn(*Desk, TravelSeconds);
		const FShowFrame Frame = Desk->Frame();

		TestEqual(TEXT("The heads' light"), Desk->Targets().Fixtures[0].Dimmer, 0.5, 1e-9);
		TestEqual(TEXT("The rails' height, m"), Frame.Rails[0].Height, 13.0, 1e-3);
		TestEqual(TEXT("The act"), Desk->State().Act, 1);
		TestEqual(TEXT("The tempo"), Desk->State().Tempo, 120.0);
		const FLinearColor Light = Frame.Picture.Mean();
		TestTrue(FString::Printf(TEXT("The screens are green, %s"), *Light.ToString()), Light.G > 0.1f && Light.R < 0.01f && Light.B < 0.01f);
		TestEqual(TEXT("One picture on them"), ScreenPictures::DrawingOf(Frame).Uses.Num(), 1);
	});

	It(TEXT("goes round after the score's own length"), [this]() {
		TestEqual(TEXT("A moment past the end, s"), DeskAt(13.0)->Seconds(), 2.0, 1e-9);

		const TUniquePtr<FDesk> Desk = DeskAt(10.75);
		Desk->SetTransport({.bIsPlaying = true});
		Desk->Advance(0.5);

		TestEqual(TEXT("Played over the end, s"), Desk->Seconds(), 0.25, 1e-9);
	});

	It(TEXT("jumps between the score's own acts, and from the last to the first"), [this]() {
		const TUniquePtr<FDesk> Desk = DeskAt(1.0);

		for (const double Entry : {5.25, 8.25, 1.25})
		{
			Desk->NextAct();
			TestEqual(TEXT("Into the act, s"), Desk->Seconds(), Entry, 1e-9);
		}

		Desk->SetTransport({.Seconds = 4.0, .bIsPlaying = false});
		Desk->NextAct();
		TestEqual(TEXT("From an act's first moment, s"), Desk->Seconds(), 8.25, 1e-9);
	});

	It(TEXT("lays held values over whatever plays, the heads on a held truss as they hang there"), [this]() {
		const TUniquePtr<FDesk> Desk = DeskAt(5.5);
		const int32 Head = HeadOnRail(3);
		FPerihelionFixture Lit;
		Lit.Id = Head;
		Lit.Parameters.Dimmer = FPerihelionNumbers::Hard(0.9);
		Desk->SetFixtures(FPerihelionFixtures{{Lit}});
		FPerihelionTrusses Trusses;
		FPerihelionTruss& Rail = Trusses.Rails.AddDefaulted_GetRef();
		Rail.Index = 3;
		Rail.Parameters.Height = 9.0;
		Desk->SetTrusses(Trusses);
		PlayOn(*Desk, TravelSeconds);

		TestEqual(TEXT("The held light"), Desk->Targets().Fixtures[Head].Dimmer, 0.9, 1e-9);
		TestEqual(TEXT("The head on the held rail aims from there"), Desk->Targets().Fixtures[Head].Tilt, 9.0, 1e-9);
		TestEqual(TEXT("Another rail's from where the score hangs it"), Desk->Targets().Fixtures[HeadOnRail(2)].Tilt, 13.0, 1e-9);

		Desk->SetTransport({.Seconds = 8.0, .bIsPlaying = false});
		TestEqual(TEXT("Under the held light the gobo waits"), Desk->Targets().Fixtures[Head].RotatingGobo, 1);
		TestEqual(TEXT("Another head's turns with the act"), Desk->Targets().Fixtures[HeadOnRail(2)].RotatingGobo, 2);
	});

	It(TEXT("has the opening lead into whatever score plays"), [this]() {
		FDesk Desk(MakeShared<FSmallScore>());
		Desk.StartShow({.OpeningSeconds = 0.0});

		TestTrue(TEXT("The opening plays"), Desk.State().Phase == EPerihelionPhase::Opening);
		TestEqual(TEXT("The baffles as the score begins with them"), Desk.Targets().Show.BafflesDown, 0.25, 1e-9);
		TestEqual(TEXT("What moves without a cue runs up to the first beat, s"), Desk.AmbientSeconds(), -Opening::LengthSeconds, 1e-9);

		Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds - 0.01});
		TestEqual(TEXT("The rails come to its first pose, m"), Desk.Targets().Rails[0].Height, 12.0, 0.01);
		TestEqual(TEXT("The heads to its first marks"), Desk.Targets().Fixtures[HeadOnRail(0)].Tilt, 12.0, 0.01);

		Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds + 1.0});
		TestEqual(TEXT("The hit rings on in its show, whose beat is its own"), Desk.State().Beat, 2.0, 1e-9);
		TestTrue(TEXT("The audience still comes out of the opening"), Desk.Targets().Crowd.StoodBeats > 0);

		Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds + 5.5});
		TestEqual(TEXT("Rung out it is its own show, s"), Desk.Seconds(), 5.5, 1e-9);
		TestEqual(TEXT("With its own light"), Desk.Targets().Fixtures[0].Dimmer, 0.5, 1e-9);
	});

	Describe(TEXT("A score of any length"), [this]() {
		It(TEXT("plays to its end on the desk's steps and begins again on them"), [this]() {
			for (const auto& [Seconds, Steps] : {TPair<double, int32>(211.37, 9301), TPair<double, int32>(900.0, 39600)})
			{
				// Acts that end long before the music does.
				const TSharedRef<const FSmallScore> Long = MakeShared<FSmallScore>(FMusic({{.Beat = 0.0, .Tempo = 128.0}}, {{.Beats = 64, .PhraseBeats = 16}, {.Beats = 32, .PhraseBeats = 16}}, Seconds));
				TestEqual(FString::Printf(TEXT("The length of %.2f s, on a step"), Seconds), Long->LengthSeconds(), Steps / 44.0);

				int32 OffStep = 0;

				for (int32 Step = 0; Step < Steps; ++Step)
				{
					OffStep += Long->Wrapped((Step + Steps) / 44.0) == Step / 44.0 && Long->Wrapped((Step - Steps) / 44.0) == Step / 44.0 ? 0 : 1;
				}

				TestEqual(TEXT("Steps of the rounds before and after that lie off the first's"), OffStep, 0);

				FDesk Desk(Long);
				Desk.SetTransport({.Seconds = (Steps - 44) / 44.0});
				PlayOn(Desk, 0.5);
				TestEqual(TEXT("Half a second before its end the last act plays"), Desk.State().Act, 1);
				PlayOn(Desk, 0.5 + TravelSeconds);
				TestEqual(TEXT("In the next round, once the rails hang as it begins, s"), Desk.Seconds(), TravelSeconds, 1e-9);

				FDesk Jumped(Long);
				Jumped.SetTransport({.Seconds = Desk.Seconds()});
				TestTrue(TEXT("It shows there what a jump there shows"), AreAlike(Desk.Targets(), Jumped.Targets()));
			}
		});
	});

	Describe(TEXT("A score played to a track"), [this]() {
		It(TEXT("goes round within the track's length, which the show's own moments are counted by"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			Desk.PlayScore(Short, 25.3);
			TestEqual(TEXT("How long the show lasts, up to the end of a step, s"), Desk.State().LengthSeconds, 1114.0 / 44.0, 1e-9);

			for (const double Seconds : {3.0, 12.0, 24.5})
			{
				const TUniquePtr<FDesk> Alone = DeskAt(FMath::Fmod(Seconds, 11.0));
				Desk.SetTransport({.Seconds = Seconds, .bIsPlaying = false});
				TestEqual(TEXT("Where the show stands, s"), Desk.State().Seconds, Seconds, 1e-9);
				TestTrue(FString::Printf(TEXT("At %.1f s it shows what the score shows at its own moment"), Seconds), AreNearlyAlike(Desk.Targets(), Alone->Targets()));
			}
		});

		It(TEXT("plays over the end of a round as a score does that begins again"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>(ShortMusic(), FSmallScoreExtras{.ShotBeats = 6.0});
			FDesk Desk(Short);
			Desk.PlayScore(Short, 60.0);
			FDesk Alone(Short);
			Desk.SetTransport({.Seconds = 10.0});
			Alone.SetTransport({.Seconds = 10.0});

			for (int32 Look = 0; Look < 5; ++Look)
			{
				PlayOn(Desk, 0.5);
				PlayOn(Alone, 0.5);
				TestTrue(FString::Printf(TEXT("Alike after %.1f s"), 0.5 * (Look + 1)), AreNearlyAlike(Desk.Targets(), Alone.Targets()) && AreNearlyAlike(Desk.Frame(), Alone.Frame()));
			}

			TestEqual(TEXT("Where the show stands, s"), Desk.Seconds(), 12.5, 1e-9);
			TestEqual(TEXT("Where the score stands alone, s"), Alone.Seconds(), 1.5, 1e-9);
		});

		It(TEXT("jumps to the acts of every round, and from the last there is time for to the first"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			Desk.PlayScore(Short, 25.3);
			Desk.SetTransport({.Seconds = 8.0});

			for (const double Start : {11.0, 15.0, 18.0, 22.0, 0.0, 4.0})
			{
				Desk.NextAct();
				TestEqual(TEXT("A little into the next act, s"), Desk.Seconds(), Start + 1.25, 1e-9);
			}

			// The act at 22 s has only a second of this track left, less than its entry.
			Desk.PlayScore(Short, 23.0);
			Desk.SetTransport({.Seconds = 19.0});
			Desk.NextAct();
			TestEqual(TEXT("From the last act that is long enough to the first, s"), Desk.Seconds(), 1.25, 1e-9);
		});

		It(TEXT("is over with a shorter track where it has played further, and goes on in its score's round without one"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			Desk.PlayScore(Short, 60.0);
			Desk.SetTransport({.Seconds = 24.0});
			const FShowFrame Before = Desk.Targets();
			Desk.PlayScore(Short);
			TestEqual(TEXT("In the score's third round, s"), Desk.Seconds(), 2.0, 1e-9);
			TestTrue(TEXT("The light stays as it was"), AreNearlyAlike(Desk.Targets(), Before));
			TestEqual(TEXT("How long the show lasts, s"), Desk.State().LengthSeconds, 11.0, 1e-9);

			Desk.PlayScore(Short, 60.0);
			Desk.SetTransport({.Seconds = 40.0});
			Desk.PlayScore(Short, 25.0);
			TestTrue(TEXT("Over"), Desk.State().Phase == EPerihelionPhase::Over);
			// The heads are a step of their mechanics behind what they are asked for.
			PlayOn(Desk, 0.05);
			TestTrue(TEXT("Dark"), IsDark(Desk.Frame()));
		});
	});

	Describe(TEXT("The end of a show with a track"), [this]() {
		It(TEXT("leaves the stage dark and the transport standing, and no frame shows the beginning"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			// As long as two rounds, so that the score would begin again right at its end.
			Desk.PlayScore(Short, 22.0);
			Desk.SetTransport({.Seconds = 21.0});
			int32 Dark = 0;
			int32 Early = 0;

			for (int32 Drawn = 0; Drawn < 240; ++Drawn)
			{
				Desk.Advance(1.0 / 60.0);
				Dark += IsDark(Desk.Frame()) && IsDark(Desk.Targets()) ? 1 : 0;
				Early += Desk.Frame().Show.Clock.Beat < 19.5 || Desk.Frame().Show.Clock.Act != 2 ? 1 : 0;
			}

			// The heads are a step of their mechanics behind what they are asked for: two frames at most.
			TestTrue(FString::Printf(TEXT("%d frames are dark, of the 180 after its end"), Dark), Dark >= 178 && Dark <= 180);
			TestEqual(TEXT("Frames of the beginning"), Early, 0);
			const FPerihelionStageState State = Desk.State();
			TestTrue(TEXT("The state says that it is over"), State.Phase == EPerihelionPhase::Over);
			TestFalse(TEXT("It does not play"), State.bIsPlaying);
			TestEqual(TEXT("Where it stands, s"), State.Seconds, 22.0, 1e-9);
			TestFalse(TEXT("The desk moves no show"), Desk.IsShowMoving());
		});

		It(TEXT("puts out every light of the built-in show, whose last act burns brightest"), [this]() {
			FDesk Desk;
			Desk.PlayScore(Score::BuiltIn(), 90.0);
			Desk.SetTransport({.Seconds = 89.0});
			TestFalse(TEXT("Lit a second before"), IsDark(Desk.Frame()));
			PlayOn(Desk, 1.5);
			TestTrue(TEXT("Dark half a second after"), IsDark(Desk.Frame()));
		});

		It(TEXT("stands dark where it is jumped to, frozen or not"), [this]() {
			for (const double Length : {90.0, 150.0})
			{
				for (const bool bIsFrozen : {false, true})
				{
					FDesk Desk;
					Desk.PlayScore(Score::BuiltIn(), Length);
					Desk.SetTransport({.Seconds = 61.25, .bIsPlaying = false});
					Desk.SetTransport({.Seconds = Length, .bIsPlaying = false});

					if (bIsFrozen)
					{
						Desk.Freeze();
					}

					TestTrue(FString::Printf(TEXT("Dark at once, %.3f s long, %s"), Length, bIsFrozen ? TEXT("frozen") : TEXT("running")), IsDark(Desk.Frame()));
					PlayOn(Desk, 0.5);
					TestTrue(FString::Printf(TEXT("Dark later, %.3f s long, %s"), Length, bIsFrozen ? TEXT("frozen") : TEXT("running")), IsDark(Desk.Frame()));
				}
			}
		});

		It(TEXT("lets what was fired play out, and fires nothing more"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>(ShortMusic(), FSmallScoreExtras{.ShotBeats = 6.0});
			FDesk Desk(Short);
			Desk.PlayScore(Short, 22.0);
			Desk.SetTransport({.Seconds = 21.0});
			PlayOn(Desk, 0.9);
			double Age = Desk.Frame().Show.Effects.Devices.Confetti.Shot.SinceFiredSeconds;

			for (int32 Drawn = 0; Drawn < 240; ++Drawn)
			{
				Desk.Advance(1.0 / 60.0);
				const FEffectDevicesState Devices = Desk.Frame().Show.Effects.Devices;
				Age += 1.0 / 60.0;

				if (!FMath::IsNearlyEqual(Devices.Confetti.Shot.SinceFiredSeconds, Age, 1.0 / 44.0) || !FMath::IsNearlyEqual(Devices.Co2Jets[0].Shot.SinceFiredSeconds, Age, 1.0 / 44.0))
				{
					AddError(FString::Printf(TEXT("%.2f s after its last cue the confetti is %.2f s old and the jet %.2f s"), Age, Devices.Confetti.Shot.SinceFiredSeconds, Devices.Co2Jets[0].Shot.SinceFiredSeconds));
					break;
				}
			}
		});

		It(TEXT("brings the audience and the performer to rest"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			Desk.PlayScore(Short, 22.0);
			Desk.SetTransport({.Seconds = 21.0});
			PlayOn(Desk, 5.0);
			int32 Moved = 0;

			for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
			{
				const CrowdMotion::FTrackPose Pose = CrowdIn(Desk.Frame(), Track);
				const EPerihelionCrowdMotion Body = Pose.Layer(CrowdAssets::ELayer::Body).Motion;
				Moved += (Body == EPerihelionCrowdMotion::IdleSway || Body == EPerihelionCrowdMotion::HoldRail) && Pose.Layer(CrowdAssets::ELayer::Arms).Weight == 0.0 ? 0 : 1;
			}

			TestEqual(TEXT("Tracks of the crowd that do not stand"), Moved, 0);
			TestFalse(TEXT("The performer's hand is down"), IsHandUpIn(Desk.Frame()));
		});

		It(TEXT("plays on from a jump back, from the start where it is played, and from the first act where that is next"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();

			/**
			 * A desk whose show has been over for a second.
			 */
			const auto Over = [&Short]() {
				TUniquePtr<FDesk> Desk = MakeUnique<FDesk>(Short);
				Desk->SetFlashes({.bIsWarningGiven = true});
				Desk->PlayScore(Short, 22.0);
				Desk->SetTransport({.Seconds = 21.0});
				PlayOn(*Desk, 2.0);

				return Desk;
			};

			const TUniquePtr<FDesk> Back = Over();
			Back->SetTransport({.Seconds = 12.0});
			PlayOn(*Back, 1.0);
			TestEqual(TEXT("A second after a jump back to 12 s, s"), Back->State().Seconds, 13.0, 1e-9);
			TestTrue(TEXT("The show"), Back->State().Phase == EPerihelionPhase::Show);
			TestFalse(TEXT("Lit"), IsDark(Back->Frame()));

			const TUniquePtr<FDesk> Again = Over();
			TestTrue(TEXT("Played where it stands, it starts over"), Again->StartsOver({.bIsPlaying = true}));
			TestFalse(TEXT("Held there, it does not"), Again->StartsOver({.bIsPlaying = false}));
			TestFalse(TEXT("Nor where it is sent back"), Again->StartsOver({.Seconds = 12.0}));
			Again->SetTransport({.Seconds = 22.0, .bIsPlaying = true});
			TestTrue(TEXT("Sent to its end once more, it stays over"), Again->State().Phase == EPerihelionPhase::Over);
			TestFalse(TEXT("It starts over only where no moment is named"), Again->StartsOver({.Seconds = 22.0, .bIsPlaying = true}));
			Again->SetTransport({.bIsPlaying = false});
			TestTrue(TEXT("Held there, it stays over"), Again->State().Phase == EPerihelionPhase::Over);
			Again->SetTransport({.bIsPlaying = true});
			PlayOn(*Again, 1.0);
			TestEqual(TEXT("A second after it is played, s"), Again->State().Seconds, 1.0, 1e-9);

			const TUniquePtr<FDesk> Next = Over();
			Next->NextAct();
			TestEqual(TEXT("The next act, s"), Next->State().Seconds, 1.25, 1e-9);
			TestTrue(TEXT("It plays"), Next->State().bIsPlaying);
		});

		It(TEXT("is where a moment past it lies, and stays dark while another score and track are taken up"), [this]() {
			const TSharedRef<const IScoreSource> Short = MakeShared<FSmallScore>();
			FDesk Desk(Short);
			Desk.PlayScore(Short, 22.0);
			Desk.SetTransport({.Seconds = 30.0});
			TestTrue(TEXT("Over"), Desk.State().Phase == EPerihelionPhase::Over);
			PlayOn(Desk, 1.0);
			Desk.PlayScore(MakeShared<FSmallScore>(FastMusic()), 60.0);
			PlayOn(Desk, 1.0);
			TestTrue(TEXT("Over still"), Desk.State().Phase == EPerihelionPhase::Over);
			TestTrue(TEXT("Dark still"), IsDark(Desk.Frame()));
			TestEqual(TEXT("It stands at the other's end, s"), Desk.State().Seconds, 60.0, 1e-9);
			Desk.SetTransport({.bIsPlaying = true});
			PlayOn(Desk, 1.0);
			TestEqual(TEXT("The other plays from its start, s"), Desk.State().Seconds, 1.0, 1e-9);
			TestEqual(TEXT("In its tempo, BPM"), Desk.State().Tempo, 240.0, 1e-9);
		});
	});

	Describe(TEXT("Another score, once it takes over"), [this]() {
		It(TEXT("shows what a desk made with it shows, whether the show stands, plays or is frozen"), [this]() {
			const TSharedRef<const IScoreSource> Next = MakeShared<FSmallScore>(FastMusic(), FSmallScoreExtras{.ShotBeats = 6.0});

			for (const bool bIsPlaying : {false, true})
			{
				const TUniquePtr<FDesk> Desk = DeskAt(13.0, ChangingMusic());
				Desk->SetTransport({.bIsPlaying = bIsPlaying});
				PlayOn(*Desk, 1.51);
				Desk->PlayScore(Next);

				FDesk Made(Next);
				Made.SetTransport({.Seconds = Desk->Seconds(), .bIsPlaying = bIsPlaying});

				TestEqual(TEXT("The moment stays, s"), Desk->Seconds(), bIsPlaying ? 13.0 + 91.0 / 60.0 : 13.0, 1e-9);

				for (int32 Look = 0; Look < 4; ++Look)
				{
					TestTrue(FString::Printf(TEXT("Alike after %d looks, %s"), Look, bIsPlaying ? TEXT("playing") : TEXT("standing")), AreAlike(Desk->Frame(), Made.Frame()) && AreAlike(Desk->Targets(), Made.Targets()));
					TestTrue(TEXT("The next score plays"), &IPlaybackSource::Of(Desk->Targets().Show) == &Next.Get());
					TestEqual(TEXT("How long its first jet has fired, s"), Desk->DeviceFirings().FiringsOf(0).EarlierOnSeconds, Made.DeviceFirings().FiringsOf(0).EarlierOnSeconds, 1e-9);
					PlayOn(*Desk, 0.3);
					PlayOn(Made, 0.3);
				}
			}

			const TUniquePtr<FDesk> Frozen = DeskAt(13.0, ChangingMusic());
			Frozen->Freeze();
			Frozen->PlayScore(Next);
			FDesk Made(Next);
			Made.SetTransport({.Seconds = 13.0, .bIsPlaying = false});
			Made.Freeze();
			TestTrue(TEXT("Alike, frozen"), AreAlike(Frozen->Frame(), Made.Frame()));
			const uint64 Revision = Frozen->Revision();
			PlayOn(*Frozen, 0.5);
			TestTrue(TEXT("It stays frozen"), Frozen->Revision() == Revision);
		});

		It(TEXT("comes in under the opening, which plays on with its name and into it"), [this]() {
			const TSharedRef<const IScoreSource> Next = MakeShared<FSmallScore>(FastMusic());
			const TSharedRef<const FWallName> Name = MakeShared<FWallName>();

			// In the opening, and as its hit rings on in the show.
			for (const double Seconds : {10.0, Opening::LengthSeconds + 1.0})
			{
				FDesk Desk(MakeShared<FSmallScore>(ChangingMusic()));
				Desk.StartShow({.OpeningSeconds = Seconds});
				PlayOn(Desk, 0.5);
				const FShowMoment Before = Desk.Now();
				const uint32 Jumps = Desk.Jumps();
				Desk.PlayScore(Next);

				FDesk Made(Next);
				Made.StartShow({.OpeningSeconds = Before.OpeningSeconds});

				TestTrue(TEXT("The opening's moment stays"), Desk.Now().OpeningSeconds == Before.OpeningSeconds && Desk.Now().Seconds == Before.Seconds);
				TestTrue(TEXT("Its sound has nothing to follow"), Desk.Jumps() == Jumps);

				for (int32 Look = 0; Look < 3; ++Look)
				{
					TestTrue(FString::Printf(TEXT("Alike from %.1f s, look %d"), Seconds, Look), AreAlike(Desk.Frame(), Made.Frame()) && AreAlike(Desk.Targets(), Made.Targets()));
					PlayOn(Desk, 0.5);
					PlayOn(Made, 0.5);
				}
			}

			FPlayback Playback(MakeShared<FSmallScore>());
			Playback.NameOpening(Name);
			Playback.Play({.Score = Next});
			TestTrue(TEXT("The name stays"), Playback.OpeningName() == Name);
		});

		It(TEXT("goes to its end where it is over by the moment that plays"), [this]() {
			const TUniquePtr<FDesk> Desk = DeskAt(30.0, ChangingMusic());
			const uint32 Jumps = Desk->Jumps();
			Desk->PlayScore(MakeShared<FSmallScore>());

			TestEqual(TEXT("On its last step, s"), Desk->Seconds(), 11.0 - 1.0 / 44.0, 1e-9);
			TestEqual(TEXT("In its last act"), Desk->State().Act, 2);
			TestTrue(TEXT("What plays along follows"), Desk->Jumps() != Jumps);

			Desk->SetTransport({.bIsPlaying = true});
			PlayOn(*Desk, 1.0);
			TestEqual(TEXT("Played on it begins again, s"), Desk->Seconds(), 1.0 - 1.0 / 44.0, 1e-9);
		});

		It(TEXT("leaves what is held, the View and the flashes as they are"), [this]() {
			const TUniquePtr<FDesk> Desk = DeskAt(5.0, ChangingMusic());
			FPerihelionFixture Lit;
			Lit.Id = 0;
			Lit.Parameters.Dimmer = FPerihelionNumbers::Hard(0.9);
			Desk->SetFixtures({{Lit}});
			Desk->SetView({.View = EPerihelionView::Crane});
			FPerihelionFlashes Flashes;
			Flashes.bAreSoftened = true;
			Desk->SetFlashes(Flashes);
			const uint32 Jumps = Desk->Jumps();
			Desk->PlayScore(MakeShared<FSmallScore>());

			TestTrue(TEXT("What plays along plays on"), Desk->Jumps() == Jumps);
			TestEqual(TEXT("The held light wins"), Desk->Targets().Fixtures[0].Dimmer, 0.9, 1e-9);
			TestEqual(TEXT("Another head's is the next score's"), Desk->Targets().Fixtures[1].Dimmer, 5.0 / 11.0, 1e-9);
			TestTrue(TEXT("The View"), Desk->View().View == EPerihelionView::Crane);
			TestTrue(TEXT("Softened"), Desk->State().bAreFlashesSoftened);
		});

		It(TEXT("reads a held clock past its end as its last act, bar, phrase, beat and second, and keeps it"), [this]() {
			const TSharedRef<const IScoreSource> First = MakeShared<FSmallScore>(ChangingMusic());
			FDesk Desk(First);
			FPerihelionShowParameters Held;
			Held.Clock.Act = 63;
			Held.Clock.Bar = 1124;
			Held.Clock.Phrase = 4499;
			Held.Clock.PhraseBeat = 4500.0;
			Held.Clock.Beat = 4500.0;
			Held.Clock.Seconds = 900.0;
			Desk.SetShow(Held);

			/**
			 * Compares the clock the desk plays by to one.
			 */
			const auto TestClock = [this, &Desk](const TCHAR* const What, const FShowClock& Expected) {
				const FShowClock Clock = Desk.Targets().Show.Clock;
				TestEqual(FString::Printf(TEXT("%s: the act"), What), Clock.Act, Expected.Act);
				TestEqual(FString::Printf(TEXT("%s: the bar"), What), Clock.Bar, Expected.Bar);
				TestEqual(FString::Printf(TEXT("%s: the phrase"), What), Clock.Phrase, Expected.Phrase);
				TestEqual(FString::Printf(TEXT("%s: the beats into it"), What), Clock.PhraseBeat, Expected.PhraseBeat);
				TestEqual(FString::Printf(TEXT("%s: the beat"), What), Clock.Beat, Expected.Beat, 1e-9);
				TestEqual(FString::Printf(TEXT("%s: the second"), What), Clock.Seconds, Expected.Seconds, 1e-9);
				TestEqual(FString::Printf(TEXT("%s: the beat the performer moves on"), What), IPlaybackSource::Of(Desk.Targets().Show).Music().BeatAt(Clock.Seconds), Expected.Beat, 1e-9);
			};

			// Each a step before the end, where the music begins again, at its last tempo: 96, 240 and 128 beats a
			// minute. Phrases of 8 beats in acts of 24, 20 and 32: three, three and four.
			constexpr double Step = 1.0 / 44.0;
			TestClock(TEXT("Three acts"), {.Seconds = 36.0 - Step, .Beat = 76.0 - 1.6 * Step, .Bar = 18, .Phrase = 9, .PhraseBeat = 8.0, .Act = 2});
			Desk.PlayScore(MakeShared<FSmallScore>(FastMusic()));
			TestClock(TEXT("One act"), {.Seconds = 40.0 - Step, .Beat = 160.0 - 4.0 * Step, .Bar = 39, .Phrase = 4, .PhraseBeat = 32.0, .Act = 0});
			Desk.PlayScore(Score::BuiltIn());
			TestClock(TEXT("The built-in score"), {.Seconds = 90.0 - Step, .Beat = 192.0 - 128.0 / 60.0 * Step, .Bar = 47, .Phrase = 11, .PhraseBeat = 16.0, .Act = 5});
			Desk.PlayScore(First);
			TestClock(TEXT("The first again"), {.Seconds = 36.0 - Step, .Beat = 76.0 - 1.6 * Step, .Bar = 18, .Phrase = 9, .PhraseBeat = 8.0, .Act = 2});
		});

		It(TEXT("runs up to its moment with a crossing as far in as it is there, and with one that waits not begun"), [this]() {
			const TSharedRef<const IScoreSource> Next = MakeShared<FSmallScore>(FastMusic());

			for (const TPair<EPerihelionScreenCrossingStart, double>& Case : {TPair<EPerihelionScreenCrossingStart, double>(EPerihelionScreenCrossingStart::Now, 0.25), TPair<EPerihelionScreenCrossingStart, double>(EPerihelionScreenCrossingStart::Phrase, 0.0)})
			{
				FHeldScreens Screens(MakeShared<FSmallScore>(ChangingMusic()));
				Screens.Hold(CrossingIn(Case.Key), FScreenPresets(), 10.0);
				Screens.PlayOver(Next, 12.0, 20.0);
				Screens.RunUpTo(20.0);

				// The run-up to beat 20 begins before the music's start.
				for (const double Beat : {156.0, 0.0, 12.0, 20.0})
				{
					TestEqual(FString::Printf(TEXT("How far it is in on beat %.0f"), Beat), Screens.StatesAt(Beat)[0].Crossed, Case.Value, 1e-9);
				}

				Screens.RunUpTo(22.0);
				TestEqual(TEXT("On beat 19 on the way to beat 22"), Screens.StatesAt(19.0)[0].Crossed, Case.Value, 1e-9);
				TestEqual(TEXT("On beat 21"), Screens.StatesAt(21.0)[0].Crossed, Case.Value > 0.0 ? Case.Value + 0.125 : 0.0, 1e-9);

				Screens.RunUpTo({});
				TestEqual(TEXT("On beat 20, once the run-up has ended"), Screens.StatesAt(20.0)[0].Crossed, Case.Value, 1e-9);
				TestEqual(TEXT("On beat 12 a round later"), Screens.StatesAt(12.0)[0].Crossed, 1.0, 1e-9);
			}
		});

		It(TEXT("leaves a person's eye used to the show as it is, and not to a picture that has yet to come in"), [this]() {
			const TSharedRef<const IScoreSource> Next = MakeShared<FSmallScore>(FastMusic());
			const TUniquePtr<FDesk> Bare = DeskAt(5.0, ChangingMusic());
			Bare->PlayScore(Next);
			const TUniquePtr<FDesk> Desk = DeskAt(5.0, ChangingMusic());
			Desk->SetScreens(CrossingIn(EPerihelionScreenCrossingStart::Now));
			Desk->PlayScore(Next);
			TestTrue(TEXT("Every View is as far open as without it"), Desk->Frame().OpenStops == Bare->Frame().OpenStops);

			// Frozen, the desk runs up to its moment again with each command.
			for (FDesk* const Each : {Desk.Get(), Bare.Get()})
			{
				Each->Freeze();
				Each->SetFlashes({});
			}

			TestTrue(TEXT("And so once it is frozen and takes a command"), Desk->Frame().OpenStops == Bare->Frame().OpenStops);

			Desk->SetTransport({.Seconds = 15.0, .bIsPlaying = false});
			Bare->SetTransport({.Seconds = 15.0, .bIsPlaying = false});
			TestFalse(TEXT("And as far once it has been in for long"), Desk->Frame().OpenStops == Bare->Frame().OpenStops);
		});

		It(TEXT("leaves a crossing in that ends in a long frame over the end of its round"), [this]() {
			FPerihelionScreens Crossing = CrossingIn(EPerihelionScreenCrossingStart::Now);
			Crossing.Uses[0].Crossing.Beats = 24.0;
			FHeldScreens Screens(MakeShared<FSmallScore>(ChangingMusic()));
			Screens.Hold(Crossing, FScreenPresets(), 0.0);
			// A tenth in, it has 21.6 of the music's 22 beats to go.
			Screens.PlayOver(MakeShared<FSmallScore>(), 2.4, 5.0);

			for (const TPair<double, double>& Frame : {TPair<double, double>(11.0, 0.35), TPair<double, double>(4.5, 0.1 + 21.5 / 24.0), TPair<double, double>(5.5, 1.0), TPair<double, double>(10.0, 1.0)})
			{
				Screens.Settle(Frame.Key);
				TestEqual(FString::Printf(TEXT("How far it is in on beat %.1f"), Frame.Key), Screens.StatesAt(Frame.Key)[0].Crossed, Frame.Value, 1e-9);
			}
		});

		It(TEXT("brings in a crossing that is longer than it, over the rounds that takes"), [this]() {
			FPerihelionScreens Long = CrossingIn(EPerihelionScreenCrossingStart::Now);
			Long.Uses[0].Crossing.Beats = 64.0;
			const TUniquePtr<FDesk> Desk = DeskAt(5.0, ChangingMusic());
			Desk->SetScreens(Long);
			// Its 22 beats last eleven seconds, so the crossing takes three rounds.
			Desk->PlayScore(MakeShared<FSmallScore>());
			Desk->SetTransport({.bIsPlaying = true});

			for (const double Crossed : {0.25, 0.5, 0.75})
			{
				PlayOn(*Desk, 8.0);
				TestEqual(FString::Printf(TEXT("After %.0f s"), 32.0 * Crossed), Desk->State().Screens[0].Crossed, Crossed, 1e-6);
			}

			PlayOn(*Desk, 8.1);
			TestEqual(TEXT("At its end"), Desk->State().Screens[0].Crossed, 1.0);
			PlayOn(*Desk, 11.0);
			TestEqual(TEXT("A round later"), Desk->State().Screens[0].Crossed, 1.0);
		});

		It(TEXT("has a crossing and a held phaser go on by its beat"), [this]() {
			// Asked for on beat 10 and two of its eight beats in, on beat 12.
			const TUniquePtr<FDesk> Desk = DeskAt(5.0, ChangingMusic());
			Desk->SetScreens(CrossingIn(EPerihelionScreenCrossingStart::Now));
			Desk->SetFixtures(Blinking());
			Desk->SetTransport({.Seconds = 6.0, .bIsPlaying = false});
			TestEqual(TEXT("Before, a quarter in"), Desk->State().Screens[0].Crossed, 0.25, 1e-9);
			TestEqual(TEXT("The head is out on beat 12"), Desk->Targets().Fixtures[0].Dimmer, 0.0, 1e-9);

			Desk->PlayScore(MakeShared<FSmallScore>(FastMusic()));
			TestEqual(TEXT("As far in"), Desk->State().Screens[0].Crossed, 0.25, 1e-9);
			TestEqual(TEXT("The head is lit on beat 24"), Desk->Targets().Fixtures[0].Dimmer, 1.0, 1e-9);

			Desk->SetTransport({.Seconds = 6.5, .bIsPlaying = false});
			TestEqual(TEXT("Two beats of the new music on, half in"), Desk->State().Screens[0].Crossed, 0.5, 1e-9);
			Desk->SetTransport({.Seconds = 7.5, .bIsPlaying = false});
			TestEqual(TEXT("In after six"), Desk->State().Screens[0].Crossed, 1.0, 1e-9);
			TestEqual(TEXT("The head is out on beat 30"), Desk->Targets().Fixtures[0].Dimmer, 0.0, 1e-9);
		});

		It(TEXT("has a crossing that waits begin where its own phrase does"), [this]() {
			// Asked for at beat 41 of the first music, whose next phrase would begin on beat 44, at 20 s.
			const TUniquePtr<FDesk> Desk = DeskAt(18.875, ChangingMusic());
			Desk->SetScreens(CrossingIn(EPerihelionScreenCrossingStart::Phrase));
			Desk->PlayScore(MakeShared<FSmallScore>(FastMusic()));

			for (const TPair<double, double>& Moment : {TPair<double, double>(23.9, 0.0), TPair<double, double>(25.0, 0.5)})
			{
				Desk->SetTransport({.Seconds = Moment.Key, .bIsPlaying = false});
				TestEqual(FString::Printf(TEXT("How far it is in at %.1f s"), Moment.Key), Desk->State().Screens[0].Crossed, Moment.Value, 1e-9);
			}
		});

		It(TEXT("leaves nothing of the confetti and the shots of the one before"), [this]() {
			FDesk Desk(MakeShared<FSmallScore>(ChangingMusic(), FSmallScoreExtras{.ShotBeats = 6.0}));
			Desk.SetTransport({.Seconds = 5.0});
			PlayOn(Desk, 2.0);
			TestTrue(TEXT("Confetti lies there"), Desk.Frame().Show.Effects.Devices.Confetti.Shot.bHasFired);
			TestTrue(TEXT("The jet has fired"), Desk.DeviceFirings().FiringsOf(0).EarlierOnSeconds > 0.0);

			Desk.PlayScore(MakeShared<FSmallScore>(FastMusic()));
			const FEffectDevicesState Devices = Desk.Frame().Show.Effects.Devices;
			TestFalse(TEXT("Confetti after it"), Devices.Confetti.Shot.bHasFired || Devices.Confetti.Earlier.bHasFired);
			TestEqual(TEXT("How long the jet fired in the new show, s"), Desk.DeviceFirings().FiringsOf(0).EarlierOnSeconds, 0.0);
		});

		It(TEXT("lets a look ahead over the one before end, which holds on to that until then"), [this]() {
			const FEventRef HasBegun;
			const FEventRef MayGoOn;
			std::atomic<bool> bShouldHold = false;
			TSharedPtr<const IScoreSource> First = MakeShared<FSmallScore>(ChangingMusic(), FSmallScoreExtras{.OnPictures = [&HasBegun, &MayGoOn, &bShouldHold]() {
				if (!IsInGameThread() && bShouldHold.exchange(false))
				{
					HasBegun->Trigger();
					MayGoOn->Wait();
				}
			}});
			const TWeakPtr<const IScoreSource> Watched = First;
			FDesk Desk(First.ToSharedRef());
			First.Reset();
			Desk.SetTransport({.Seconds = 5.0});
			Desk.AwaitForecast();

			bShouldHold = true;
			Desk.SetScreens(CrossingIn(EPerihelionScreenCrossingStart::Now));
			HasBegun->Wait();
			const TSharedRef<const IScoreSource> Next = MakeShared<FSmallScore>(FastMusic());
			Desk.PlayScore(Next);
			PlayOn(Desk, 0.1);
			TestTrue(TEXT("The desk shows the next score"), &IPlaybackSource::Of(Desk.Frame().Show) == &Next.Get());
			TestTrue(TEXT("The look still has the first"), Watched.IsValid());

			MayGoOn->Trigger();
			Desk.AwaitForecast();
			TestFalse(TEXT("Anything has the first once the look has ended"), Watched.IsValid());
			TestTrue(TEXT("The forecast is the next score's"), Desk.State().FlashForecast != EPerihelionFlashForecast::Looking);
		});
	});

	Describe(TEXT("A score whose tempo changes under uneven acts"), [this]() {
		It(TEXT("has the crowd move on the beat each band of it hears, and jump in its loud act alone"), [this]() {
			const FShowFrame Quiet = DeskAt(17.0, ChangingMusic())->Targets();

			for (const int32 Track : {CrowdMotion::PhoneTracksPerBand, CrowdMotion::FirstRailTrack - 1})
			{
				const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
				const double Moved = CrowdIn(Quiet, Track).Layer(CrowdAssets::ELayer::PreviousBody).Beat;
				const bool bIsHalfTime = Character.bIsHalfTime && CrowdIn(Quiet, Track).Layer(CrowdAssets::ELayer::PreviousBody).Motion == EPerihelionCrowdMotion::Bounce;
				TestEqual(FString::Printf(TEXT("The beat track %d hears at 17 s"), Track), (bIsHalfTime ? 2.0 : 1.0) * Moved - Character.PhaseBeats, 36.0 - CrowdMotion::HearingDelay(Character.Band) * 160.0 / 60.0, 1e-9);
			}

			TestEqual(TEXT("Tracks that jump in the quiet act's drop, at 19 s"), JumpingIn(DeskAt(19.0, ChangingMusic())->Targets()), 0);
			const int32 Jumping = JumpingIn(DeskAt(22.0, ChangingMusic())->Targets());
			TestTrue(FString::Printf(TEXT("%d jump in the last act's first drop, at 22 s"), Jumping), Jumping > CrowdMotion::TrackCount / 2);
		});

		It(TEXT("has the performer cheer the acts it has cheered, from beat 12.4 of each to 22.3"), [this]() {
			for (const double Seconds : {8.0, 25.25, 29.125})
			{
				TestTrue(FString::Printf(TEXT("A hand up at %.3f s"), Seconds), IsHandUpIn(DeskAt(Seconds, ChangingMusic())->Targets()));
			}

			for (const double Seconds : {5.5, 17.5, 24.0, 30.375})
			{
				TestFalse(FString::Printf(TEXT("No hand up at %.3f s"), Seconds), IsHandUpIn(DeskAt(Seconds, ChangingMusic())->Targets()));
			}
		});

		It(TEXT("has the cameras open as far as its acts ask, and close before a brighter one begins"), [this]() {
			// The quiet act starts at 12 s and a hand takes three seconds over a stop.
			const FShowFrame Quiet = DeskAt(15.5, ChangingMusic())->Frame();

			TestEqual(TEXT("The floor's camera in the quiet act, stops"), OpenIn(Quiet, EPerihelionView::Floor), 1.0, 1e-9);
			TestEqual(TEXT("The hall's, stops"), OpenIn(Quiet, EPerihelionView::Hall), 0.5, 1e-9);
			TestEqual(TEXT("The floor's in the first act, stops"), OpenIn(DeskAt(11.0, ChangingMusic())->Frame(), EPerihelionView::Floor), 0.0, 1e-9);
			TestEqual(TEXT("Jumped to 3.8 s before the last act, stops"), OpenIn(DeskAt(16.2, ChangingMusic())->Frame(), EPerihelionView::Floor), 1.0, 1e-9);
			TestEqual(TEXT("Jumped to a second into its closing, stops"), OpenIn(DeskAt(17.25, ChangingMusic())->Frame(), EPerihelionView::Floor), 0.75, 0.02);

			const TUniquePtr<FDesk> Desk = DeskAt(16.0, ChangingMusic());
			Desk->SetTransport({.bIsPlaying = true});
			TestEqual(TEXT("Playing on from there, stops"), OpenIn(Desk->Frame(), EPerihelionView::Floor), 1.0, 1e-9);

			for (int32 Drawn = 0; Drawn < 4 * 60; ++Drawn)
			{
				Desk->Advance(1.0 / 60.0);
			}

			TestEqual(TEXT("Closed as the last act begins, stops"), OpenIn(Desk->Frame(), EPerihelionView::Floor), 0.0, 1e-3);
		});

		It(TEXT("has the Rides follow an act the desk holds, and the crowd and the performer the seconds"), [this]() {
			const int32 Jumping = JumpingIn(DeskAt(25.25, ChangingMusic())->Targets());
			const TUniquePtr<FDesk> Desk = DeskAt(5.0, ChangingMusic());
			FPerihelionShowParameters Held;
			Held.Clock.Act = 1;
			Desk->SetShow(Held);
			Desk->SetTransport({.Seconds = 25.25});

			TestEqual(TEXT("The floor's camera, stops"), OpenIn(Desk->Frame(), EPerihelionView::Floor), 1.0, 1e-9);
			TestEqual(TEXT("Tracks that jump"), JumpingIn(Desk->Targets()), Jumping);
			TestTrue(TEXT("The performer's hand is up"), IsHandUpIn(Desk->Targets()));

			Held.Clock.Act = 5;
			Desk->SetShow(Held);
			Desk->SetTransport({.Seconds = 15.5});

			TestEqual(TEXT("The floor's camera in an act the score does not have, stops"), OpenIn(Desk->Frame(), EPerihelionView::Floor), 0.0, 1e-9);
		});

		It(TEXT("has the audience stand through the beats the opening runs up over"), [this]() {
			FDesk Desk(MakeShared<FSmallScore>(ChangingMusic()));
			Desk.StartShow({.OpeningSeconds = 0.0});
			// The opening plays 26.25 s, so it begins at 9.75 s of the score's last round, on beat 19.5 of 76.
			TestEqual(TEXT("The beats it stands in the opening"), Desk.Targets().Crowd.StoodBeats, 57);

			Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds + 1.0});
			TestEqual(TEXT("The same as the hit rings on"), Desk.Targets().Crowd.StoodBeats, 57);

			FDesk Shorter(MakeShared<FSmallScore>());
			Shorter.StartShow({.OpeningSeconds = 0.0});
			TestEqual(TEXT("All of a score shorter than the opening"), Shorter.Targets().Crowd.StoodBeats, 22);

			Shorter.StartShow({.OpeningSeconds = Opening::LengthSeconds + 1.0});
			const FShowFrame Ringing = Shorter.Targets();
			const FMusic& Music = IPlaybackSource::Of(Ringing.Show).Music();
			TestFalse(TEXT("It waits through the show's first beat"), CrowdMotion::IsWaitingBeat(Music, 0, Ringing.Crowd));
			TestFalse(TEXT("Or the last the hit rings over"), CrowdMotion::IsWaitingBeat(Music, 7, Ringing.Crowd));
			TestTrue(TEXT("Those at the back still hear the beat before it"), CrowdMotion::IsWaitingBeat(Music, 21, Ringing.Crowd));
		});

		It(TEXT("has a held chase of the strobes count its spread in the beats of the moment"), [this]() {
			FPerihelionStrobe Chase;
			Chase.Parameters.SpreadAlong = 2.0;
			const TUniquePtr<FDesk> Desk = DeskAt(17.0, ChangingMusic());
			Desk->SetStrobes({{Chase}});

			TestEqual(TEXT("A beat at 160 a minute, s"), Desk->Targets().Strobes[0].BeatSeconds, 0.375, 1e-9);

			Desk->SetTransport({.Seconds = 5.0});
			TestEqual(TEXT("A beat at 120, s"), Desk->Targets().Strobes[0].BeatSeconds, 0.5, 1e-9);
		});

		It(TEXT("has a held picture wait for its phrases, which start with each act"), [this]() {
			FPerihelionScreenUse Use;
			FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
			Layer.Name = TEXT("Plain");
			Layer.Generator = EPerihelionScreenGenerator::Gradient;
			Layer.Beats = 0.0;
			Use.Crossing.Start = EPerihelionScreenCrossingStart::Phrase;

			// Asked at beat 41, in a phrase that the last act cuts short on beat 44, at 20 s.
			const TUniquePtr<FDesk> Desk = DeskAt(18.875, ChangingMusic());
			Desk->SetScreens({{Use}});

			for (const TPair<double, double>& Moment : {TPair<double, double>(19.9, 0.0), TPair<double, double>(20.1, 1.0)})
			{
				Desk->SetTransport({.Seconds = Moment.Key});
				const FPerihelionStageState State = Desk->State();

				if (TestEqual(TEXT("Pictures held"), State.Screens.Num(), 1))
				{
					TestEqual(FString::Printf(TEXT("How far it is in at %.1f s"), Moment.Key), State.Screens[0].Crossed, Moment.Value);
				}
			}
		});
	});
}

#endif
