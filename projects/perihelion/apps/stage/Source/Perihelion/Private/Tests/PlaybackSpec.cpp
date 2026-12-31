#include "Misc/AutomationTest.h"

#include "Async/ParallelFor.h"

#include "RigLayout.h"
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
	 * A score of eleven seconds in three acts of unequal length. Everything it shows tells its moment: the heads'
	 * light comes up with it, their gobo is its act's number and their tilt the height they hang at.
	 */
	class FSmallScore final : public IScoreSource
	{
	public:
		/**
		 * How long it plays, seconds.
		 */
		static constexpr double Length = 11.0;

		/**
		 * The act at a moment, seconds.
		 */
		static int32 ActAt(const double Seconds)
		{
			return (Seconds >= 4.0 ? 1 : 0) + (Seconds >= 7.0 ? 1 : 0);
		}

		/**
		 * Its eleven seconds.
		 */
		double LengthSeconds() const override
		{
			return Length;
		}

		/**
		 * Its three acts, each of another length.
		 */
		TConstArrayView<double> ActStarts() const override
		{
			static constexpr double Starts[] = {0.0, 4.0, 7.0};

			return Starts;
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
				Head.Dimmer = Frame.Show.Clock.Seconds / Length;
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
		 * Its state, at 120 beats a minute.
		 */
		FShowState MakeState(const double Seconds) const override
		{
			FShowState State;
			State.Clock.Seconds = Seconds;
			State.Clock.Beat = 2.0 * Seconds;
			State.Clock.Tempo = 120.0;
			State.Clock.Act = ActAt(Seconds);
			State.Palette.Primary = FLinearColor::Green;
			State.Screens.Primary = State.Palette.Primary;
			State.BafflesDown = 0.25;

			return State;
		}
	};

	/**
	 * A desk that plays the small score, standing at a moment, seconds.
	 */
	TUniquePtr<FDesk> DeskAt(const double Seconds)
	{
		TUniquePtr<FDesk> Desk = MakeUnique<FDesk>(MakeShared<FSmallScore>());
		Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = false});

		return Desk;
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
}

#endif
