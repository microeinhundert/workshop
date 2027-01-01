#include "Misc/AutomationTest.h"

#include "Flash.h"
#include "PerihelionLasers.h"
#include "PerihelionPixelLines.h"
#include "PerihelionStrobes.h"
#include "PerihelionTrusses.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "Score/KeyLight.h"
#include "Score/LoadedScore.h"
#include "Stage/Desk.h"
#include "Stage/FlashCount.h"
#include "StrobeField.h"
#include "Tests/MostWithin.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;
	using ScoreExamples::ClipOf;
	using ScoreExamples::EntriesOf;
	using ScoreExamples::FrameAtBeat;
	using ScoreExamples::LaneOf;

	/**
	 * As close as two values are the same.
	 */
	constexpr double Close = 1e-6;

	/**
	 * What one entry sets, in a Lane that may hold it.
	 */
	struct FAddressed
	{
		/**
		 * The kind of the Lane, and the bank or the gap it is for.
		 */
		const TCHAR* Kind;

		/**
		 * The entries.
		 */
		const TCHAR* Entries;
	};

	/**
	 * Entries of every kind but heads, in each way one can name its lamps or trusses, with values, presets and phasers.
	 */
	constexpr FAddressed Addressed[] = {
		{.Kind = TEXT(R"("Lasers","Bank":"Low")"),
			.Entries =
				TEXT(R"([{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[0.2,1]},"Color":{"Values":[{"Preset":"Key"},{"Preset":"Accent"}]},"Pattern":{"Pattern":"Line"},"Beams":{"Values":[8]},"Width":{"Values":[40]},"Pan":{"Values":[-20,20]}}}])")},
		{.Kind = TEXT(R"("Lasers","Gap":4)"),
			.Entries = TEXT(R"([{"Gap":{"Gap":4},"Selection":{"Every":2},"Parameters":{"Level":{"Phaser":{"Beats":4,"Phases":[0,360],"Steps":[{"Value":0.1},{"Value":1}]}},"Tilt":{"Values":[10],"Swing":{"Beats":8,"Steps":[{"Value":-10},{"Value":10}]}}}}])")},
		{.Kind = TEXT(R"("Strobes")"), .Entries = TEXT(R"([{"Parameters":{"Intensity":{"Intensity":0.7},"Plates":{"Plates":0.4},"Color":{"Color":{"Preset":"Key"}}}}])")},
		{.Kind = TEXT(R"("Strobes")"),
			.Entries = TEXT(
				R"([{"Row":{"Row":1},"Parameters":{"Intensity":{"Intensity":1},"SpreadAlong":{"SpreadAlong":0.25}}},{"Column":{"Column":2},"Parameters":{"Plates":{"Plates":0.5}}},{"Index":{"Index":0},"Parameters":{"Intensity":{"Intensity":0.3},"Segments":{"Segments":15}}}])")},
		{.Kind = TEXT(R"("PixelLines")"),
			.Entries = TEXT(
				R"([{"Parameters":{"Level":{"Level":0.5},"Color":{"Color":{"Preset":"Accent"}}}},{"Line":{"Line":3},"Parameters":{"Level":{"Level":1}}},{"From":{"From":3},"To":{"To":9},"Parameters":{"Color":{"Color":{"R":1,"G":0,"B":0}},"Spacing":{"Spacing":6}}}])")},
		{.Kind = TEXT(R"("Rails")"), .Entries = TEXT(R"([{"Index":2,"Parameters":{"Height":{"Height":9},"Tilt":{"Tilt":6}}},{"Index":5,"Parameters":{"Height":{"Height":8}}}])")},
		{.Kind = TEXT(R"("Flown")"), .Entries = TEXT(R"([{"Index":1,"Parameters":{"Height":{"Height":11},"Travel":{"Travel":0.5}}}])")},
	};

	/**
	 * A frame with the clocks of its Strobes and Pixel lines at 0, which a command and a Clip start
	 * at other moments, and so with no time to a beat that a flash is spread over from there.
	 */
	FShowFrame WithoutClocks(FShowFrame Frame)
	{
		for (FStrobeState& Strobe : Frame.Strobes)
		{
			Strobe.SinceStart = 0.0;
			Strobe.BeatSeconds = 0.0;
		}

		for (FPixelTubeState& Tube : Frame.PixelTubes)
		{
			Tube.SinceStart = 0.0;
		}

		return Frame;
	}

	/**
	 * What a desk asks for with a command of the same entries over a Score without Clips.
	 */
	FShowFrame CommandedAt(const FAddressed& Entry, const double Seconds)
	{
		FDesk Desk(ScoreExamples::LoadLanes({}));
		Desk.SetTransport({.Seconds = Seconds, .bIsPlaying = false});
		const FString Kind(Entry.Kind);

		if (Kind.StartsWith(TEXT("\"Lasers\"")))
		{
			Desk.SetLasers({.Lasers = EntriesOf<FPerihelionLaser>(Entry.Entries)});
		}
		else if (Kind == TEXT("\"Strobes\""))
		{
			Desk.SetStrobes({.Strobes = EntriesOf<FPerihelionStrobe>(Entry.Entries)});
		}
		else if (Kind == TEXT("\"PixelLines\""))
		{
			Desk.SetPixelLines({.Lines = EntriesOf<FPerihelionPixelLine>(Entry.Entries)});
		}
		else if (Kind == TEXT("\"Rails\""))
		{
			Desk.SetTrusses({.Rails = EntriesOf<FPerihelionTruss>(Entry.Entries)});
		}
		else
		{
			Desk.SetTrusses({.Flown = EntriesOf<FPerihelionTruss>(Entry.Entries)});
		}

		return Desk.Targets();
	}

	/**
	 * Entries that light the low lasers at their full, in red.
	 */
	constexpr const TCHAR* LaserEntries = TEXT(R"([{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[1]},"Width":{"Values":[40]},"Beams":{"Values":[8]},"Color":{"Values":[{"R":1,"G":0,"B":0}]}}}])");

	/**
	 * Entries that flash every Strobe in red, twice a second.
	 */
	constexpr const TCHAR* StrobeEntries = TEXT(R"([{"Parameters":{"Intensity":{"Intensity":1},"Plates":{"Plates":0.6},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"SpreadAlong":{"SpreadAlong":0.25},"Color":{"Color":{"R":1,"G":0,"B":0}}}}])");

	/**
	 * Entries that send red runners down every Pixel line.
	 */
	constexpr const TCHAR* PixelLineEntries = TEXT(R"([{"Parameters":{"Level":{"Level":1},"Source":{"Source":"Runner"},"Spacing":{"Spacing":12},"Speed":{"Speed":10},"Color":{"Color":{"R":1,"G":0,"B":0}}}}])");

	/**
	 * Entries that send a rail away from where it rests.
	 */
	constexpr const TCHAR* RailEntries = TEXT(R"([{"Index":2,"Parameters":{"Height":{"Height":9}}}])");

	/**
	 * The Lanes of every kind but heads, each with one Clip with the same place and fades.
	 */
	TArray<FString> LanesWith(const double Start, const double Length, const double FadeIn, const double FadeOut, const FString& More = FString())
	{
		const TPair<const TCHAR*, const TCHAR*> Kinds[] = {{TEXT(R"("Lasers","Bank":"Low")"), LaserEntries}, {TEXT(R"("Strobes")"), StrobeEntries}, {TEXT(R"("PixelLines")"), PixelLineEntries}, {TEXT(R"("Rails")"), RailEntries}};
		TArray<FString> Lanes;

		for (const auto& [Kind, Entries] : Kinds)
		{
			const FString Id = FString::Printf(TEXT("only-%d"), Lanes.Num());
			const bool bIsLamp = Entries != RailEntries;
			Lanes.Add(LaneOf(Kind, *Id, {ClipOf(*Id, Start, Length, FadeIn, FadeOut, (bIsLamp ? More : FString()) + TEXT("\"Entries\":") + Entries)}));
		}

		return Lanes;
	}

	/**
	 * The light of the Strobes and the Pixel lines in a frame, each system's at full as 1.
	 */
	double RoomLightOf(const FShowFrame& Shown)
	{
		double Light = 0.0;

		for (const FStrobeState& Strobe : Shown.Strobes)
		{
			Light += StrobeField::ShareOf(StrobeField::ShownOf(Strobe));
		}

		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			Light += PixelLines::ShareOf(Shown, Line);
		}

		return Light;
	}

	/**
	 * When a room flashes that plays a Score from its start to its end, seconds: its light comes
	 * up by what the limit counts as a flash, after it went down by as much (`FFlashCount::Swing`).
	 */
	TArray<double> FlashesOf(FDesk& Desk, const double LengthSeconds)
	{
		TArray<double> Flashes;
		Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
		// The least light since it came down, or the most since it went up.
		double Turn = RoomLightOf(Desk.Frame());
		bool bIsUp = false;

		while (Desk.Seconds() < LengthSeconds - 0.1)
		{
			// A frame for each step of the desk, so a light that is switched is read when the limit counts it.
			Desk.Advance(FDesk::MechanicsStepSeconds);
			const FShowFrame Shown = Desk.Frame();
			const double Now = RoomLightOf(Shown);
			Turn = bIsUp ? FMath::Max(Turn, Now) : FMath::Min(Turn, Now);

			if (FMath::Abs(Now - Turn) < FFlashCount::Swing)
			{
				continue;
			}

			bIsUp = !bIsUp;
			Turn = Now;

			if (bIsUp)
			{
				// A Strobe begins its flash between two steps, and the limit counts it from there. Its
				// clock is the Show's, since its Clip starts with that.
				Flashes.Add(StrobeField::FlashIn(Shown.Strobes[0], 0, 0.0).BeganAt.Get(Desk.Seconds()));
			}
		}

		return Flashes;
	}

	/**
	 * A Strobe with nothing but what it is set to: without its clocks,
	 * its light and how much of its flash the limit has it show.
	 */
	FStrobeState SettingsOf(FStrobeState Strobe)
	{
		Strobe.Intensity = 0.0;
		Strobe.Plates = 0.0;
		Strobe.Color = FLinearColor::Black;
		Strobe.BeatSeconds = 0.0;
		Strobe.SinceStart = 0.0;
		Strobe.Flashed = 0.0;

		return Strobe;
	}

	/**
	 * The same of a Pixel tube.
	 */
	FPixelTubeState SettingsOf(FPixelTubeState Tube)
	{
		Tube.Level = 0.0;
		Tube.Color = FLinearColor::Black;
		Tube.SinceStart = 0.0;
		Tube.Passed = 0.0;

		return Tube;
	}

	/**
	 * The first projector of the low bank, by its place in the rig.
	 */
	constexpr int32 Low = 0;
}

/**
 * What the Clips of a loaded Score show on the lasers, the Strobes, the Pixel lines, the rails and the flown battens.
 */
BEGIN_DEFINE_SPEC(FRigClipsSpec, "Perihelion.RigClips", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FRigClipsSpec)

void FRigClipsSpec::Define()
{
	It(TEXT("show what a command with the same entries does, however these name their lamps and trusses"), [this]() {
		for (const FAddressed& Entry : Addressed)
		{
			const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(Entry.Kind, TEXT("only"), {ClipOf(TEXT("only"), 0.0, 32.0, 0.0, 0.0, FString(TEXT("\"Entries\":")) + Entry.Entries)})});
			const FShowFrame Rest = FrameAtBeat(*ScoreExamples::LoadLanes({}), 5.3);

			for (const double Beat : {0.0, 5.3, 18.9})
			{
				const FShowFrame Shown = WithoutClocks(FrameAtBeat(*Score, Beat));
				const FShowFrame Asked = WithoutClocks(CommandedAt(Entry, Score->Music().SecondsAt(Beat)));
				const FString Where = FString::Printf(TEXT("%s %s at beat %g"), Entry.Kind, Entry.Entries, Beat);
				TestTrue(Where + TEXT(": the lasers"), Shown.Lasers == Asked.Lasers);
				TestTrue(Where + TEXT(": the Strobes"), Shown.Strobes == Asked.Strobes);
				TestTrue(Where + TEXT(": the Pixel lines"), Shown.PixelTubes == Asked.PixelTubes);
				TestTrue(Where + TEXT(": the trusses"), Shown.Rails == Asked.Rails && Shown.Flown == Asked.Flown);
				TestFalse(Where + TEXT(": nothing is set"), Shown.Lasers == Rest.Lasers && Shown.Strobes == Rest.Strobes && Shown.PixelTubes == Rest.PixelTubes && Shown.Rails == Rest.Rails && Shown.Flown == Rest.Flown);
			}
		}
	});

	It(TEXT("fade in from what is below and out to it, the light and the trusses by share and the rest at once over darkness"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes(LanesWith(8.0, 16.0, 4.0, 8.0));
		const double Rest = RigLayout::RestState({ECarrierKind::Rail, 2}).Height;

		for (const TPair<double, double>& Moment : {TPair<double, double>(7.9, 0.0), {9.0, 0.25}, {11.0, 0.75}, {12.0, 1.0}, {16.0, 1.0}, {18.0, 0.75}, {22.0, 0.25}, {24.0, 0.0}})
		{
			const FShowFrame Frame = FrameAtBeat(*Score, Moment.Key);
			const double Share = Moment.Value;
			const FString At = FString::Printf(TEXT(" at beat %g"), Moment.Key);
			TestEqual(TEXT("A laser's level") + At, Frame.Lasers[Low].Level, Share, Close);
			TestEqual(TEXT("A Strobe's bar") + At, Frame.Strobes[0].Intensity, Share, Close);
			TestEqual(TEXT("Its plates") + At, Frame.Strobes[0].Plates, 0.6 * Share, Close);
			TestEqual(TEXT("A Pixel line's level") + At, Frame.PixelTubes[0].Level, Share, Close);
			TestEqual(TEXT("A rail's height, m,") + At, Frame.Rails[2].Height, FMath::Lerp(Rest, 9.0, Share), Close);

			if (Share > 0.0)
			{
				TestEqual(TEXT("A laser's width") + At, Frame.Lasers[Low].Width, 40.0, Close);
				TestTrue(TEXT("A Strobe flashes") + At, Frame.Strobes[0].Mode == EStrobeMode::Flash);
				TestTrue(TEXT("A runner runs in its colour") + At, Frame.PixelTubes[0].Source == EPixelLineSource::Runner && Frame.PixelTubes[0].Color == FLinearColor(1.0f, 0.0f, 0.0f));
			}
		}
	});

	It(TEXT("answer the music with their light alone"), [this]() {
		const FString Energy = TEXT(R"("Reaction":{"Kind":"Energy","QuietLevel":0.5,"LoudLevel":0.5},)");
		const FShowFrame Frame = FrameAtBeat(*ScoreExamples::LoadLanes(LanesWith(0.0, 32.0, 0.0, 0.0, Energy)), 10.0);
		TestEqual(TEXT("A laser's level"), Frame.Lasers[Low].Level, 0.5, Close);
		TestEqual(TEXT("Its width"), Frame.Lasers[Low].Width, 40.0, Close);
		TestEqual(TEXT("A Strobe's bar"), Frame.Strobes[0].Intensity, 0.5, Close);
		TestEqual(TEXT("Its plates"), Frame.Strobes[0].Plates, 0.3, Close);
		TestEqual(TEXT("Its rate"), Frame.Strobes[0].Rate, 2.0, Close);
		TestEqual(TEXT("A Pixel line's level"), Frame.PixelTubes[0].Level, 0.5, Close);
		TestEqual(TEXT("Its speed"), Frame.PixelTubes[0].Speed, 10.0, Close);
	});

	It(TEXT("count the flashes and the runners in seconds from the start of the Clip that sets them off, its offset before that"), [this]() {
		TArray<FString> Lanes = LanesWith(24.0, 16.0, 0.0, 0.0, TEXT("\"OffsetBeats\":4,"));
		// These set only light, so what runs below them runs on.
		Lanes.Add(LaneOf(TEXT("\"Strobes\""), TEXT("more-strobes"), {ClipOf(TEXT("more-strobes"), 30.0, 8.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":0.4}}}])"))}));
		Lanes.Add(LaneOf(TEXT("\"PixelLines\""), TEXT("more-lines"), {ClipOf(TEXT("more-lines"), 30.0, 8.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":0.4}}}])"))}));
		// The tempo changes on beat 32.
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes(Lanes, {}, TEXT("tempo-change"));
		const double Set = Score->Music().SecondsAt(20.0);

		for (const double Beat : {24.0, 29.0, 33.0, 37.5})
		{
			const FShowFrame Frame = FrameAtBeat(*Score, Beat);
			const double Since = Score->Music().SecondsAt(Beat) - Set;
			TestEqual(FString::Printf(TEXT("The Strobes' clock at beat %g, s"), Beat), Frame.Strobes[0].SinceStart, Since, Close);
			TestEqual(FString::Printf(TEXT("The runners' at beat %g, s"), Beat), Frame.PixelTubes[0].SinceStart, Since, Close);
			TestEqual(FString::Printf(TEXT("The Strobes' bar at beat %g"), Beat), Frame.Strobes[0].Intensity, Beat < 30.0 ? 1.0 : 0.4, Close);
		}
	});

	It(TEXT("have every row of the Strobes flash on the beat the spread gives it, over a change of tempo too"), [this]() {
		const FString Spread = TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05},"TailSeconds":{"TailSeconds":0},"SpreadAlong":{"SpreadAlong":3}}}])");
		// The tempo changes on beat 32, when the first rows have flashed and the last have not.
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(TEXT("\"Strobes\""), TEXT("spread"), {ClipOf(TEXT("spread"), 30.5, 8.0, 0.0, 0.0, Spread)})}, {}, TEXT("tempo-change"));

		for (int32 Row = 0; Row < StrobeRowCount; ++Row)
		{
			const int32 Strobe = Row * StrobeColumnCount;
			const double Due = Score->Music().SecondsAt(30.5 + 3.0 * Row / (StrobeRowCount - 1));

			for (const auto& [After, bIsLit] : {TPair<double, bool>(-0.01, false), {0.01, true}, {0.04, true}, {0.06, false}})
			{
				const FShowFrame Frame = Score::FrameFrom(Score->StateAt(Due + After));
				TestEqual(FString::Printf(TEXT("Row %d is lit %g s after its beat"), Row, After), Frame.Strobes[Strobe].Intensity * StrobeField::FlashIn(Frame.Strobes[Strobe], Strobe, 0.0).Light > 0.0, bIsLit);
			}
		}
	});

	It(TEXT("go on from the Clip before as its fade in does, and hand over the trusses so"), [this]() {
		const FString Lane =
			LaneOf(TEXT("\"Rails\""), TEXT("rails"), {ClipOf(TEXT("one"), 0.0, 8.0, 0.0, 0.0, FString(TEXT("\"Entries\":")) + RailEntries), ClipOf(TEXT("two"), 8.0, 8.0, 4.0, 0.0, TEXT(R"("Entries":[{"Index":2,"Parameters":{"Height":{"Height":7}}}])"))});
		const FString Lines = LaneOf(TEXT("\"PixelLines\""), TEXT("lines"),
			{ClipOf(TEXT("red"), 0.0, 8.0, 0.0, 0.0, FString(TEXT("\"Entries\":")) + PixelLineEntries), ClipOf(TEXT("blue"), 8.0, 8.0, 4.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":0.5},"Color":{"Color":{"R":0,"G":0,"B":1}}}}])"))});
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({Lane, Lines});
		const FShowFrame Half = FrameAtBeat(*Score, 10.0);
		TestEqual(TEXT("The rail half way, m"), Half.Rails[2].Height, 8.0, Close);
		TestEqual(TEXT("The lines' level half way"), Half.PixelTubes[0].Level, 0.75, Close);
		TestTrue(TEXT("Their colour is half way"), Half.PixelTubes[0].Color.Equals(FLinearColor(0.5f, 0.0f, 0.5f), 1e-5f));
		TestTrue(TEXT("What only the one before sets is over"), Half.PixelTubes[0].Source == EPixelLineSource::Plain);
		TestEqual(TEXT("The rail after it, m"), FrameAtBeat(*Score, 12.5).Rails[2].Height, 7.0, Close);
	});

	It(TEXT("play in a Look all that the Look sets"), [this]() {
		const FString Look =
			FString::Printf(TEXT(R"({"Name":"All","bIsChangedByHand":false,"Lasers":%s,"Strobes":%s,"PixelLines":%s,"Rails":%s,"Flown":[{"Index":0,"Parameters":{"Travel":{"Travel":0.5}}}]})"), LaserEntries, StrobeEntries, PixelLineEntries, RailEntries);
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(TEXT("\"Looks\""), TEXT("looks"), {ClipOf(TEXT("all"), 4.0, 16.0, 4.0, 0.0, TEXT("\"Look\":\"All\""))})}, {Look});
		const FShowFrame Half = FrameAtBeat(*Score, 6.0);
		const FShowFrame Alone = FrameAtBeat(*ScoreExamples::LoadLanes(LanesWith(4.0, 16.0, 4.0, 0.0)), 6.0);
		TestTrue(TEXT("The lasers"), Half.Lasers == Alone.Lasers);
		TestTrue(TEXT("The Strobes"), Half.Strobes == Alone.Strobes);
		TestTrue(TEXT("The Pixel lines"), Half.PixelTubes == Alone.PixelTubes);
		TestTrue(TEXT("The rails"), Half.Rails == Alone.Rails);
		TestEqual(TEXT("The flown batten half way there"), Half.Flown[0].Travel, FMath::Lerp(RigLayout::RestState({ECarrierKind::FlownBatten, 0}).Travel, 0.5, 0.5), Close);
	});

	It(TEXT("look the same whether they are played to or jumped to: lamps, flashes, runners and the trusses on their way"), [this]() {
		constexpr int32 Moments = 40;
		// The rail has far to go, and is on its way through many of the moments.
		TArray<FString> Lanes = LanesWith(6.0, 20.0, 2.0, 6.0);
		Lanes.Append({LaneOf(TEXT("\"Lasers\",\"Gap\":4"), TEXT("gap"), {ClipOf(TEXT("gap"), 28.0, 30.0, 0.0, 2.0, FString(TEXT("\"Entries\":")) + Addressed[1].Entries)}),
			LaneOf(TEXT("\"Flown\""), TEXT("flown"), {ClipOf(TEXT("flown"), 16.0, 20.0, 0.0, 0.0, FString(TEXT("\"Entries\":")) + Addressed[6].Entries)})});
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes(Lanes, {}, TEXT("tempo-change"));
		FDesk Played(Score);
		// No frame then falls on a step of the desk, where rounding alone says whether that has run.
		Played.SetTransport({.Seconds = 0.004, .bIsPlaying = true});
		FDesk Jumped(Score);
		double Travelled = 0.0;
		double Flown = 0.0;

		for (int32 Moment = 1; Moment <= Moments; ++Moment)
		{
			while (Played.Seconds() < Score->LengthSeconds() * Moment / (Moments + 1))
			{
				Played.Advance(1.0 / 60.0);
			}

			Jumped.SetTransport({.Seconds = Played.Seconds(), .bIsPlaying = false});
			const FShowFrame To = Played.Frame();
			const FShowFrame At = Jumped.Frame();
			const FString When = FString::Printf(TEXT(" at %.3f s"), Played.Seconds());
			TestTrue(TEXT("The lasers") + When, To.Lasers == At.Lasers);
			double Apart = 0.0;

			bool bAreSetAlike = true;

			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FStrobeState& One = To.Strobes[Strobe];
				const FStrobeState& Other = At.Strobes[Strobe];
				Apart = FMath::Max3(Apart, FMath::Abs(One.SinceStart - Other.SinceStart), FMath::Abs(One.BeatSeconds - Other.BeatSeconds));
				Apart = FMath::Max3(Apart, FMath::Abs(One.Intensity - Other.Intensity), FMath::Abs(One.Plates - Other.Plates));
				bAreSetAlike = bAreSetAlike && SettingsOf(One) == SettingsOf(Other) && One.Color.Equals(Other.Color, 1e-5f);
			}

			for (int32 Tube = 0; Tube < PixelTubeCount; ++Tube)
			{
				const FPixelTubeState& One = To.PixelTubes[Tube];
				const FPixelTubeState& Other = At.PixelTubes[Tube];
				Apart = FMath::Max3(Apart, FMath::Abs(One.SinceStart - Other.SinceStart), FMath::Abs(One.Level - Other.Level));
				bAreSetAlike = bAreSetAlike && SettingsOf(One) == SettingsOf(Other) && One.Color.Equals(Other.Color, 1e-5f);
			}

			TestTrue(FString::Printf(TEXT("The Strobes and the Pixel lines%s differ by %g"), *When, Apart), Apart < Close);
			// What the limit on flicker lets pass is left out: it
			// goes by what the room has shown, which a jump has not.
			TestTrue(TEXT("They are set alike") + When, bAreSetAlike);
			double Hung = 0.0;

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				Hung = FMath::Max3(Hung, FMath::Abs(To.Rails[Rail].Height - At.Rails[Rail].Height), FMath::Abs(To.Rails[Rail].Tilt - At.Rails[Rail].Tilt));
				Travelled = FMath::Max(Travelled, FMath::Abs(To.Rails[Rail].Height - Played.Targets().Rails[Rail].Height));
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				Hung = FMath::Max3(Hung, FMath::Abs(To.Flown[Batten].Height - At.Flown[Batten].Height), FMath::Abs(To.Flown[Batten].Tilt - At.Flown[Batten].Tilt));
				Flown = FMath::Max(Flown, FMath::Abs(To.Flown[Batten].Height - Played.Targets().Flown[Batten].Height));
			}

			TestTrue(FString::Printf(TEXT("The trusses%s hang %.4f apart"), *When, Hung), Hung < 0.002);
			double Aimed = 0.0;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				Aimed = FMath::Max3(Aimed, FMath::Abs(To.Fixtures[Id].Pan - At.Fixtures[Id].Pan), FMath::Abs(To.Fixtures[Id].Tilt - At.Fixtures[Id].Tilt));
			}

			TestTrue(FString::Printf(TEXT("The heads%s aim %.4f degrees apart"), *When, Aimed), Aimed < 0.01);
		}

		TestTrue(FString::Printf(TEXT("A rail was %.2f m from where it goes to"), Travelled), Travelled > 0.3);
		TestTrue(FString::Printf(TEXT("A batten was %.2f m from where it goes to"), Flown), Flown > 0.3);
	});

	It(TEXT("have the heads that light the performer aim from where their trusses hang, on the way too"), [this]() {
		const FString Far = TEXT(R"("Entries":[{"Index":0,"Parameters":{"Height":{"Height":6},"Tilt":{"Tilt":4}}},{"Index":1,"Parameters":{"Height":{"Height":6}}}])");
		FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flown\""), TEXT("flown"), {ClipOf(TEXT("flown"), 6.0, 8.0, 0.0, 0.0, Far)})}));
		Desk.SetTransport({.Seconds = 4.0, .bIsPlaying = true});

		for (const bool bIsPlayed : {false, true})
		{
			for (int32 Each = 0; Each < (bIsPlayed ? 40 : 0); ++Each)
			{
				Desk.Advance(1.0 / 60.0);
			}

			const FShowFrame Hung = Desk.Frame();
			const FShowFrame Asked = Desk.Targets();
			double Furthest = 0.0;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				const FRigFixture& Fixture = RigLayout::Fixtures()[Id];

				if (!Score::LightsThePerformer(Fixture))
				{
					continue;
				}

				const FTrussState Truss = RigLayout::CarrierState(Hung, Fixture.Carrier);
				const FFixtureState Aim = Score::SteadyKeyLightAt(Fixture, RigLayout::PlanPositionOf(Fixture, Truss), Truss.Tilt);
				Furthest = FMath::Max(Furthest, FMath::Abs(Truss.Height - RigLayout::CarrierState(Asked, Fixture.Carrier).Height));
				TestEqual(TEXT("Its tilt"), Asked.Fixtures[Id].Tilt, Aim.Tilt, 1e-6);
				TestEqual(TEXT("Its zoom"), Asked.Fixtures[Id].Zoom, Aim.Zoom, 1e-6);
			}

			TestTrue(FString::Printf(TEXT("A truss of theirs is %.2f m on its way"), Furthest), Furthest > 0.3);
		}
	});

	It(TEXT("stop where the transport holds, while a flash that has begun goes out and the runners run on"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes(LanesWith(4.0, 20.0, 0.0, 0.0));
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = Score->Music().SecondsAt(4.1), .bIsPlaying = true});
		Desk.Advance(1.0 / 60.0);
		Desk.SetTransport({.bIsPlaying = false});
		const FShowFrame Held = Desk.Frame();
		Desk.Advance(0.5);
		const FShowFrame Later = Desk.Frame();
		TestEqual(TEXT("The Strobes ran on, s"), Later.Strobes[0].SinceStart - Held.Strobes[0].SinceStart, 0.5, 0.03);
		TestEqual(TEXT("The runners ran on, s"), Later.PixelTubes[0].SinceStart - Held.PixelTubes[0].SinceStart, 0.5, 0.03);
		TestTrue(TEXT("The lasers stand"), Later.Lasers == Held.Lasers);
	});

	It(TEXT("flash no faster than the limit on flicker lets any light, and glow where the flashes are softened"), [this]() {
		const FString Strobing = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {ClipOf(TEXT("fast"), 0.0, 32.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3}}}])"))});
		TArray<FString> Switched;

		// On and off eight times a second: the music has two beats in one.
		for (int32 Clip = 0; Clip < 128; ++Clip)
		{
			Switched.Add(ClipOf(*FString::Printf(TEXT("on-%d"), Clip), Clip / 4.0, 0.125, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":1},"Color":{"Color":{"R":1,"G":1,"B":1}}}}])")));
		}

		for (const FString& Lane : {Strobing, LaneOf(TEXT("\"PixelLines\""), TEXT("lines"), Switched)})
		{
			const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({Lane});
			FDesk Desk(Score);
			const TArray<double> Flashes = FlashesOf(Desk, Score->LengthSeconds());
			TestTrue(FString::Printf(TEXT("%d flashes, %d in a second and %d in five at most"), Flashes.Num(), MostWithin(Flashes, 1.0), MostWithin(Flashes, 5.0)), Flashes.Num() > 10 && MostWithin(Flashes, 1.0) <= 3 && MostWithin(Flashes, 5.0) <= 11);
			TestTrue(TEXT("The Stage says that it held some back"), Desk.State().FlashesHeldBack > 0);

			FDesk Soft(Score);
			Soft.SetFlashes({.bAreSoftened = true});
			TestEqual(TEXT("Flashes where they are softened"), FlashesOf(Soft, Score->LengthSeconds()).Num(), 0);
			Soft.SetTransport({.Seconds = 8.0, .bIsPlaying = true});
			double Most = 0.0;

			for (int32 Step = 0; Step < 44; ++Step)
			{
				Soft.Advance(FDesk::MechanicsStepSeconds);
				Most = FMath::Max(Most, RoomLightOf(Soft.Frame()));
			}

			TestTrue(FString::Printf(TEXT("They glow, %f at most"), Most), Most > 0.01 && Most < FFlashCount::Swing);
		}
	});

	It(TEXT("glow evenly where the flashes are softened and every beat strikes the Strobes, which ring out before the next"), [this]() {
		const TSharedRef<FJsonObject> Music = ScoreExamples::Json(TEXT("short.music.json"));
		TArray<FString> Kicks;

		for (int32 Beat = 0; Beat < 30; ++Beat)
		{
			Kicks.Add(FString::Printf(TEXT(R"({"Kind":"Kick","Seconds":%g,"Strength":1})"), 0.5 * Beat));
		}

		ScoreExamples::Set(Music, TEXT("Onsets"), FString::Printf(TEXT("[%s]"), *FString::Join(Kicks, TEXT(","))));
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		const FString Striking = TEXT(R"("Reaction":{"Kind":"Strike","Onset":"Kick","RingBeats":0.5},"Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])");
		ScoreExamples::Set(Json, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *LaneOf(TEXT("\"Strobes\""), TEXT("struck"), {ClipOf(TEXT("struck"), 0.0, 32.0, 0.0, 0.0, Striking)})));
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::Load(Music, Json);

		for (const bool bIsSoftened : {false, true})
		{
			FDesk Desk(Score);
			Desk.SetFlashes({.bAreSoftened = bIsSoftened});
			Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
			double Least = 1.0;
			double Most = 0.0;

			while (Desk.Seconds() < 10.0)
			{
				Desk.Advance(FDesk::MechanicsStepSeconds);

				// By then the glow has swelled.
				if (Desk.Seconds() > 2.0)
				{
					const double Light = RoomLightOf(Desk.Frame());
					Least = FMath::Min(Least, Light);
					Most = FMath::Max(Most, Light);
				}
			}

			const FString What = FString::Printf(TEXT("%s, %f to %f of full"), bIsSoftened ? TEXT("Softened") : TEXT("As they are"), Least, Most);
			TestTrue(What, bIsSoftened ? Most < 0.06 && Most - Least < 0.005 && Least > 0.03 : Least < 0.01 && Most > 0.8);
		}
	});
}

#endif
