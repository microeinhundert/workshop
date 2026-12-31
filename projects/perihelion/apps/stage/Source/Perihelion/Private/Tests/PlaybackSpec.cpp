#include "Misc/AutomationTest.h"

#include "Async/ParallelFor.h"

#include "Crowd/CrowdMotion.h"
#include "Performer/PerformerMotion.h"
#include "RigLayout.h"
#include "Score/Music.h"
#include "Score/Opening.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Screens/ScreenMoment.h"
#include "Screens/ScreenPictures.h"
#include "Stage/Desk.h"
#include "Stage/Playback.h"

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
		return FMusic({{.Beat = 0.0, .Tempo = 120.0}}, {{.Beats = 8}, {.Beats = 6}, {.Beats = 8}}, 8);
	}

	/**
	 * Thirty-six seconds in phrases of eight beats and three acts that start at 0, 12 and 20 s, on the beats 0, 24 and
	 * 44: a loud one, a quiet one that no performer cheers and the cameras open for, and the loudest. Its tempo is 120
	 * beats a minute, from beat 28, at 14 s, 160, and from beat 60, at 26 s, 96.
	 */
	FMusic ChangingMusic()
	{
		return FMusic({{.Beat = 0.0, .Tempo = 120.0}, {.Beat = 28.0, .Tempo = 160.0}, {.Beat = 60.0, .Tempo = 96.0}},
			{
				{.Beats = 24, .Energy = 0.6, .DropLift = 0.2, .bOpensWithFlames = true, .bIsCheered = true},
				{.Beats = 20, .Energy = 0.3, .DropLift = 0.1, .WallRide = 1.0, .AudienceRide = 0.5},
				{.Beats = 32, .Energy = 0.75, .DropLift = 0.2, .bIsCheered = true},
			},
			8);
	}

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
		explicit FSmallScore(FMusic InPlayed = ShortMusic()) : Played(MoveTemp(InPlayed))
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

			return State;
		}

	private:
		/**
		 * The music.
		 */
		const FMusic Played;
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
		TestEqual(TEXT("What moves without a cue runs up to the score's end, s"), Desk.AmbientSeconds(), 6.75, 1e-9);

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
