#include "Misc/AutomationTest.h"

#include <atomic>

#include "Algo/AnyOf.h"
#include "PerihelionColorPresets.h"
#include "PerihelionRelease.h"
#include "PerihelionScreenDrawings.h"
#include "PerihelionScreenPresets.h"
#include "PerihelionScreens.h"
#include "Score/LoadedScore.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Stage/CommandFields.h"
#include "Stage/Desk.h"
#include "Stage/DrawingQueue.h"
#include "Stage/RigOrder.h"
#include "Tests/MostWithin.h"
#include "Tests/ScoreExamples.h"
#include "Tests/ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;
	using ScoreExamples::ClipOf;
	using ScoreExamples::FrameAtBeat;
	using ScoreExamples::LaneOf;

	/**
	 * As close as two colours are the same.
	 */
	constexpr float Close = 1e-4f;

	/**
	 * How many places of a panel are read each way where two frames' pictures are compared.
	 */
	constexpr int32 PlacesAlong = 9;

	/**
	 * The LED wall, by its place in `ScreenPanels::All()`.
	 */
	constexpr int32 Wall = 0;

	/**
	 * A wing.
	 */
	constexpr int32 Wing = 1;

	/**
	 * The entry of a picture in one colour on a group of panels, each with the whole of
	 * it. It stands still, and every place of a panel has a light of its own (`LightOf`).
	 */
	FString Plain(const TCHAR* const Surfaces, const FLinearColor& Color)
	{
		return FString::Printf(TEXT(R"({"Surfaces":"%s","Frame":"Panel","Layers":[{"Name":"Plain","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":%f,"G":%f,"B":%f}],"Contrast":{"Values":[0.25]}}]})"), Surfaces, Color.R, Color.G, Color.B);
	}

	/**
	 * What a Clip of the Screens has beside its place, its fades and its ID: how it comes in and its entries.
	 */
	FString Showing(const TCHAR* const Crossing, const FString& Entries, const FString& More = FString())
	{
		return FString::Printf(TEXT(R"("Crossing":"%s",%s"Entries":[%s])"), Crossing, *More, *Entries);
	}

	/**
	 * A Lane of a group of panels with some Clips.
	 */
	FString ScreensLane(const TCHAR* const Surfaces, const TCHAR* const Id, const TArray<FString>& Clips)
	{
		return LaneOf(FString::Printf(TEXT(R"("Screens","Surfaces":"%s")"), Surfaces), Id, Clips);
	}

	/**
	 * What a frame shows in the middle of a panel, or at another place of it.
	 */
	FLinearColor ShownBy(const FShowFrame& Frame, const int32 Panel, const FVector2D& Within = FVector2D(0.02, 0.03))
	{
		return ShownOnPanel::At(ScreenPictures::DrawingOf(Frame), Panel, Within);
	}

	/**
	 * The light of `Plain` at a place of a panel, as a share of its colour.
	 */
	float LightOf(const int32 Panel, const FVector2D& Within)
	{
		static const FShowFrame White = FrameAtBeat(*ScoreExamples::LoadLanes({ScreensLane(TEXT("All"), TEXT("white"), {ClipOf(TEXT("white"), 0.0, 32.0, 0.0, 0.0, Showing(TEXT("Cut"), Plain(TEXT("All"), FLinearColor::White)))})}), 4.0);

		return ShownBy(White, Panel, Within).R;
	}

	/**
	 * How far two frames' pictures are apart at most, over some places of every panel, a share of full white.
	 */
	float Apart(const FShowFrame& One, const FShowFrame& Other)
	{
		const FScreenDrawing First = ScreenPictures::DrawingOf(One);
		const FScreenDrawing Second = ScreenPictures::DrawingOf(Other);
		float Most = 0.0f;

		for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
		{
			for (int32 Place = 0; Place < PlacesAlong * PlacesAlong; ++Place)
			{
				const int32 Across = Place % PlacesAlong;
				const int32 Down = Place / PlacesAlong;
				const FVector2D Within((Across + 0.5) / PlacesAlong * 2.0 - 1.0, (Down + 0.5) / PlacesAlong * 2.0 - 1.0);
				const FLinearColor Difference = ShownOnPanel::At(First, Panel, Within) - ShownOnPanel::At(Second, Panel, Within);
				Most = FMath::Max(Most, FMath::Max3(FMath::Abs(Difference.R), FMath::Abs(Difference.G), FMath::Abs(Difference.B)));
			}
		}

		return Most;
	}

	/**
	 * Entries of the Screens and the group of panels their Lane is for.
	 */
	struct FAddressed
	{
		/**
		 * The group.
		 */
		const TCHAR* Surfaces;

		/**
		 * The entries.
		 */
		const TCHAR* Entries;
	};

	/**
	 * Entries for every group of panels, with all that a picture may have: a preset with overrides, layers that
	 * blend, a drawing, a mask, effects, phasers, colours by name, a frame and a fit, a selection and phases.
	 */
	constexpr FAddressed Addressed[] = {
		{.Surfaces = TEXT("Wall"), .Entries = TEXT(R"({"Surfaces":"Wall","Preset":"Rings","Overrides":[{"Name":"Base","Level":{"Values":[0.6]},"Effects":[{"Kind":"Echo","Count":{"Values":[3]}}]}]})")},
		{.Surfaces = TEXT("Wings"),
			.Entries =
				TEXT(R"({"Surfaces":"Wings","Frame":"Panel","PhaseAcross":180,"Layers":[{"Name":"Lines","Generator":"Lines","Beats":{"Beats":4},"Palette":[{"Preset":"Key"}]},{"Name":"Logo","Generator":"Drawing","Drawing":"Star","Blend":{"Blend":"Add"}}]})")},
		{.Surfaces = TEXT("Booth"), .Entries = TEXT(R"({"Surfaces":"Booth","Layers":[{"Name":"Warm","Generator":"Plasma","Level":{"Phaser":{"Beats":2,"Steps":[{"Value":0.2},{"Value":1}]}},"Effects":[{"Kind":"Split"}]}]})")},
		{.Surfaces = TEXT("Rails"),
			.Entries = TEXT(
				R"({"Surfaces":"Rails","Layers":[{"Name":"Back","Generator":"Aurora"}]},{"Surfaces":"Rails","Selection":{"Every":2},"Fit":"Stretch","Layers":[{"Name":"Front","Generator":"Gradient","Palette":[{"R":1,"G":0,"B":0},{"Preset":"Accent"}],"Mask":{"Drawing":"Star"}}]})")},
		{.Surfaces = TEXT("Battens"), .Entries = TEXT(R"({"Surfaces":"Battens","Frame":"Panel","bIsBackFlipped":false,"Layers":[{"Name":"Columns","Generator":"Columns"}]})")},
	};

	/**
	 * The Score of one Lane with one Clip that shows some entries from a beat on.
	 */
	TSharedRef<const FLoadedScore> ShowingFrom(const FAddressed& Entry, const double Start, const FString& More = FString())
	{
		return ScoreExamples::LoadLanes({ScreensLane(Entry.Surfaces, TEXT("only"), {ClipOf(TEXT("only"), Start, 16.0, 0.0, 0.0, Showing(TEXT("Cut"), Entry.Entries, More))})});
	}
}

/**
 * What the Clips of a loaded Score show on the Screens.
 */
BEGIN_DEFINE_SPEC(FScreenClipsSpec, "Perihelion.ScreenClips", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Tests the colour a panel shows at a place of it, before the light `Plain` has there.
 */
void TestShows(const FString& What, const FShowFrame& Frame, int32 Panel, const FLinearColor& Expected, const FVector2D& Within = FVector2D(0.02, 0.03));

END_DEFINE_SPEC(FScreenClipsSpec)

void FScreenClipsSpec::TestShows(const FString& What, const FShowFrame& Frame, const int32 Panel, const FLinearColor& Expected, const FVector2D& Within)
{
	const FLinearColor Shown = ShownBy(Frame, Panel, Within);
	const float Light = LightOf(Panel, Within);
	TestTrue(FString::Printf(TEXT("%s: the picture has light there, %f"), *What, Light), Light > 0.2f);
	TestTrue(FString::Printf(TEXT("%s: %s, and it is %s"), *What, *(Expected * Light).ToString(), *Shown.ToString()), FVector(Shown.R, Shown.G, Shown.B).Equals(FVector(Expected.R, Expected.G, Expected.B) * Light, Close));
}

void FScreenClipsSpec::Define()
{
	It(TEXT("show what a command with the same entries does, on every group of panels"), [this]() {
		const TSharedRef<const FLoadedScore> Dark = ScoreExamples::LoadLanes({});
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		FPerihelionScreenDrawings Star;
		Star.Drawings.Add(CommandFields::Read<FPerihelionScreenDrawing>(*Json->GetArrayField(TEXT("Drawings"))[0]->AsObject()));
		const std::atomic<bool> bIsGivenUp = false;
		const auto Built = FDrawingQueue::Build(Star, bIsGivenUp);

		for (const FAddressed& Entry : Addressed)
		{
			const TSharedRef<const FLoadedScore> Score = ShowingFrom(Entry, 0.0);

			for (const double Beat : {0.0, 3.3, 9.7})
			{
				FDesk Desk(Dark);
				Desk.SetColorPresets({.Presets = {CommandFields::Read<FPerihelionColorPreset>(*Json->GetArrayField(TEXT("ColourPresets"))[0]->AsObject())}});
				Desk.SetScreenPresets({.Presets = {CommandFields::Read<FPerihelionScreenPreset>(*Json->GetArrayField(TEXT("ScreenPresets"))[0]->AsObject())}});
				Desk.StoreScreenDrawings(Built.GetValue());
				Desk.SetTransport({.Seconds = Score->Music().SecondsAt(Beat), .bIsPlaying = false});
				const FShowFrame Before = Desk.Targets();
				Desk.SetScreens({.Uses = ScoreExamples::EntriesOf<FPerihelionScreenUse>(TEXT("[") + FString(Entry.Entries) + TEXT("]"))});

				const FShowFrame Shown = FrameAtBeat(*Score, Beat);
				const FString Where = FString::Printf(TEXT("%s at beat %g"), Entry.Surfaces, Beat);
				const float Off = Apart(Shown, Desk.Targets());
				TestTrue(FString::Printf(TEXT("%s: %f off"), *Where, Off), Off < Close);
				const float Lit = Apart(Shown, Before);
				TestTrue(FString::Printf(TEXT("%s: something shows, %f"), *Where, Lit), Lit > 0.02f);
			}
		}
	});

	It(TEXT("count their cycles and phasers from their start, the offset before that"), [this]() {
		for (const FAddressed& Entry : Addressed)
		{
			const FShowFrame First = FrameAtBeat(*ShowingFrom(Entry, 0.0), 6.3);
			const FShowFrame Moved = FrameAtBeat(*ShowingFrom(Entry, 5.0), 11.3);
			const FShowFrame Offset = FrameAtBeat(*ShowingFrom(Entry, 5.0, TEXT("\"OffsetBeats\":4,")), 7.3);
			TestTrue(FString::Printf(TEXT("%s: moved"), Entry.Surfaces), Apart(First, Moved) < 0.002f);
			TestTrue(FString::Printf(TEXT("%s: with an offset"), Entry.Surfaces), Apart(First, Offset) < 0.002f);
		}
	});

	It(TEXT("come in over what the Lanes below show by each Crossing, and go out to it as a fade"), [this]() {
		const FString Below = ScreensLane(TEXT("Wall"), TEXT("below"), {ClipOf(TEXT("red"), 0.0, 32.0, 0.0, 0.0, Showing(TEXT("Cut"), Plain(TEXT("Wall"), FLinearColor::Red)))});

		/**
		 * What the wall shows at a beat of a blue Clip that comes in over the
		 * red one from beat 8 for 4 beats and goes out from beat 16 for 8.
		 */
		const auto FrameOf = [&Below](const TCHAR* const Crossing, const double Beat) {
			const FString Above = ScreensLane(TEXT("Wall"), TEXT("above"), {ClipOf(TEXT("blue"), 8.0, 16.0, 4.0, 8.0, Showing(Crossing, Plain(TEXT("Wall"), FLinearColor::Blue)))});

			return FrameAtBeat(*ScoreExamples::LoadLanes({Below, Above}), Beat);
		};

		TestShows(TEXT("Cross, a quarter in"), FrameOf(TEXT("Cross"), 9.0), Wall, FLinearColor(0.75f, 0.0f, 0.25f));
		TestShows(TEXT("Dip, a quarter in"), FrameOf(TEXT("Dip"), 9.0), Wall, FLinearColor(0.5f, 0.0f, 0.0f));
		TestShows(TEXT("Dip, three quarters in"), FrameOf(TEXT("Dip"), 11.0), Wall, FLinearColor(0.0f, 0.0f, 0.5f));
		TestShows(TEXT("Wipe, on its left"), FrameOf(TEXT("Wipe"), 10.0), Wall, FLinearColor::Blue, FVector2D(-0.9, 0.0));
		TestShows(TEXT("Wipe, on its right"), FrameOf(TEXT("Wipe"), 10.0), Wall, FLinearColor::Red, FVector2D(0.9, 0.0));
		TestShows(TEXT("Iris, in its centre"), FrameOf(TEXT("Iris"), 10.0), Wall, FLinearColor::Blue);
		TestShows(TEXT("Iris, at its corner"), FrameOf(TEXT("Iris"), 10.0), Wall, FLinearColor::Red, FVector2D(0.99, 0.99));

		for (const TCHAR* const Crossing : {TEXT("Cross"), TEXT("Dip"), TEXT("Wipe"), TEXT("Iris")})
		{
			TestShows(FString(Crossing) + TEXT(", come in"), FrameOf(Crossing, 14.0), Wall, FLinearColor::Blue);
			TestShows(FString(Crossing) + TEXT(", a quarter out"), FrameOf(Crossing, 18.0), Wall, FLinearColor(0.25f, 0.0f, 0.75f));
			TestShows(FString(Crossing) + TEXT(", over"), FrameOf(Crossing, 25.0), Wall, FLinearColor::Red);
		}
	});

	It(TEXT("go over from the Clip before, whose picture goes out as a fade where it is alone"), [this]() {
		const FString Both = Plain(TEXT("Wings"), FLinearColor::Red);
		const TConstArrayView<FRigPlace> Wings = RigOrder::PanelsOf(EPerihelionScreenSurfaces::Wings);
		const int32 First = Wings[0].Id;
		const int32 Second = Wings[1].Id;
		// The second Clip has the first wing alone.
		const FString One = Plain(TEXT("Wings"), FLinearColor::Blue).Replace(TEXT("\"Layers\""), TEXT("\"Selection\":{\"Every\":39},\"Layers\""));
		const FString Green = ScreensLane(TEXT("Wings"), TEXT("below"), {ClipOf(TEXT("green"), 0.0, 32.0, 0.0, 0.0, Showing(TEXT("Cut"), Plain(TEXT("Wings"), FLinearColor::Green)))});
		const FString Lane = ScreensLane(TEXT("Wings"), TEXT("above"), {ClipOf(TEXT("red"), 0.0, 8.0, 0.0, 0.0, Showing(TEXT("Cut"), Both)), ClipOf(TEXT("blue"), 8.0, 8.0, 4.0, 0.0, Showing(TEXT("Dip"), One))});
		const FShowFrame Frame = FrameAtBeat(*ScoreExamples::LoadLanes({Green, Lane}), 9.0);
		TestShows(TEXT("The wing that both have"), Frame, First, FLinearColor(0.5f, 0.0f, 0.0f));
		TestShows(TEXT("A wing that the one before has alone"), Frame, Second, FLinearColor(0.75f, 0.25f, 0.0f));
		TestShows(TEXT("The same once it is out"), FrameAtBeat(*ScoreExamples::LoadLanes({Green, Lane}), 13.0), Second, FLinearColor::Green);
	});

	It(TEXT("bring in the pictures of a Look by the Crossing of its Clip, or by a cross where that has none"), [this]() {
		const FString Look = FString::Printf(TEXT(R"({"Name":"White","bIsChangedByHand":false,"Screens":[%s]})"), *Plain(TEXT("Wall"), FLinearColor::White));

		/**
		 * The wall a quarter in, where the Clip has this beside its Look.
		 */
		const auto FrameOf = [&Look](const TCHAR* const More) {
			return FrameAtBeat(*ScoreExamples::LoadLanes({LaneOf(TEXT("\"Looks\""), TEXT("looks"), {ClipOf(TEXT("white"), 4.0, 16.0, 4.0, 0.0, FString(More) + TEXT("\"Look\":\"White\""))})}, {Look}), 5.0);
		};

		TestShows(TEXT("None"), FrameOf(TEXT("")), Wall, FLinearColor(0.25f, 0.25f, 0.25f));
		TestShows(TEXT("A Dip"), FrameOf(TEXT("\"Crossing\":\"Dip\",")), Wall, FLinearColor::Black);
	});

	It(TEXT("answer the music with the light of the whole picture, over black"), [this]() {
		const FString Lanes[] = {ScreensLane(TEXT("Wall"), TEXT("below"), {ClipOf(TEXT("red"), 0.0, 32.0, 0.0, 0.0, Showing(TEXT("Cut"), Plain(TEXT("Wall"), FLinearColor::Red)))}),
			ScreensLane(TEXT("Wall"), TEXT("above"), {ClipOf(TEXT("blue"), 0.0, 32.0, 0.0, 0.0, Showing(TEXT("Cut"), Plain(TEXT("Wall"), FLinearColor::Blue), TEXT(R"("Reaction":{"Kind":"Energy","QuietLevel":0.5,"LoudLevel":0.5},)")))})};
		TestShows(TEXT("Half its light"), FrameAtBeat(*ScoreExamples::LoadLanes({Lanes[0], Lanes[1]}), 10.0), Wall, FLinearColor(0.0f, 0.0f, 0.5f));
	});

	It(TEXT("show the echoes of a drawing that the music steps on where it stood at each picture before"), [this]() {
		const FAddressed Stepping{.Surfaces = TEXT("Wall"),
			.Entries = TEXT(
				R"({"Surfaces":"Wall","Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Star","Beats":{"Beats":4},"PositionAcross":{"Phaser":{"Steps":[{"Value":-0.5},{"Value":0},{"Value":0.5}]}},"Effects":[{"Kind":"Echo","Count":{"Values":[3]},"Size":{"Values":[0.5]}}]}]})")};
		// A kick falls on every second beat, as far as two of the echo's pictures are apart.
		const TSharedRef<const FLoadedScore> Score = ShowingFrom(Stepping, 0.0, TEXT(R"("Reaction":{"Kind":"Step","Onset":"Kick"},)"));
		const TOptional<TArray<FPlayedUse>> Uses = Score->UsesAt(Score->StateAt(Score->Music().SecondsAt(5.0)).Clock);

		if (!TestTrue(TEXT("It shows"), Uses && Uses->Num() == 1))
		{
			return;
		}

		const FScreenLayer& Layer = (*Uses)[0].Use.Layers[0];

		if (TestEqual(TEXT("The pictures before"), Layer.DrawingBefore.Num(), 2))
		{
			TestEqual(TEXT("After two kicks"), Layer.Place.Position.X, 0.5, 1e-9);
			TestEqual(TEXT("After one"), Layer.DrawingBefore[0].Place.Position.X, 0.0, 1e-9);
			TestEqual(TEXT("After none"), Layer.DrawingBefore[1].Place.Position.X, -0.5, 1e-9);
		}
	});

	It(TEXT("lie under what the Programmer holds on a panel, and are back once that is released"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ShowingFrom({.Surfaces = TEXT("All"), .Entries = *Plain(TEXT("All"), FLinearColor::Red)}, 0.0);
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 3.0, .bIsPlaying = false});
		TestShows(TEXT("The Score's"), Desk.Frame(), Wall, FLinearColor::Red);
		Desk.SetScreens({.Uses = ScoreExamples::EntriesOf<FPerihelionScreenUse>(TEXT("[") + Plain(TEXT("Wall"), FLinearColor::Green) + TEXT("]"))});
		// A command is seen with the desk's next step.
		Desk.Advance(0.1);
		TestShows(TEXT("The Programmer's"), Desk.Frame(), Wall, FLinearColor::Green);
		TestShows(TEXT("The Score's beside it"), Desk.Frame(), Wing, FLinearColor::Red);
		Desk.Release({.Channels = {EPerihelionChannel::Screens}});
		Desk.Advance(0.1);
		TestShows(TEXT("The Score's again"), Desk.Frame(), Wall, FLinearColor::Red);
	});

	It(TEXT("light the room with what they show"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({ScreensLane(TEXT("Wall"), TEXT("wall"), {ClipOf(TEXT("red"), 4.0, 16.0, 4.0, 0.0, Showing(TEXT("Cross"), Plain(TEXT("Wall"), FLinearColor::Red)))})});
		FDesk Desk(Score);

		/**
		 * The light of the wall at a beat.
		 */
		const auto LightAt = [&Desk, &Score](const double Beat) {
			Desk.SetTransport({.Seconds = Score->Music().SecondsAt(Beat), .bIsPlaying = false});

			return Desk.Frame().Picture;
		};

		const FLinearColor Whole = LightAt(10.0).MeanOf(EPerihelionScreenSurfaces::Wall);
		TestTrue(TEXT("Red"), Whole.R > 0.1f && Whole.G < Close && Whole.B < Close);
		const FLinearColor HalfIn = LightAt(6.0).MeanOf(EPerihelionScreenSurfaces::Wall);
		TestTrue(FString::Printf(TEXT("Half of %s half way in, and it is %s"), *Whole.ToString(), *HalfIn.ToString()), FMath::IsNearlyEqual(HalfIn.R, 0.5f * Whole.R, 1e-3f));
		TestTrue(TEXT("None before it"), LightAt(2.0).Mean().Equals(FLinearColor::Black, Close));
	});

	It(TEXT("look the same whether they are played to or jumped to, in the middle of a Crossing too"), [this]() {
		constexpr int32 Moments = 24;
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		FDesk Played(Score);
		// No frame then falls on a step of the desk, where rounding alone says whether that has run.
		Played.SetTransport({.Seconds = 0.004, .bIsPlaying = true});
		FDesk Jumped(Score);
		int32 Crossing = 0;

		for (int32 Moment = 1; Moment <= Moments; ++Moment)
		{
			while (Played.Seconds() < Score->LengthSeconds() * Moment / (Moments + 1))
			{
				Played.Advance(1.0 / 60.0);
			}

			Jumped.SetTransport({.Seconds = Played.Seconds(), .bIsPlaying = false});
			const FShowFrame To = Played.Frame();
			const FShowFrame At = Jumped.Frame();
			const float Off = Apart(To, At);
			TestTrue(FString::Printf(TEXT("The pictures at %.3f s are %f apart"), Played.Seconds(), Off), Off < 1e-3f);
			TestTrue(FString::Printf(TEXT("Their light at %.3f s"), Played.Seconds()), To.Picture.Mean().Equals(At.Picture.Mean(), 1e-3f));
			Crossing += Algo::AnyOf(ScreenPictures::DrawingOf(At).Uses,
							[](const FScreenUseDrawing& Use) {
				return Use.Crossed < 1.0f;
			})
							? 1
							: 0;
		}

		TestTrue(FString::Printf(TEXT("%d of the moments lie in a Crossing or a fade"), Crossing), Crossing >= 4);
	});

	It(TEXT("flash no faster than the limit on flicker lets any light"), [this]() {
		// On and off eight times a second: the music has two beats in one.
		const FString Blinking = Plain(TEXT("All"), FLinearColor::White).Replace(TEXT("\"Contrast\""), TEXT(R"("Level":{"Phaser":{"Beats":0.25,"Steps":[{"Value":0,"Transition":0},{"Value":1,"Transition":0}]}},"Contrast")"));
		const TSharedRef<const FLoadedScore> Score = ShowingFrom({.Surfaces = TEXT("All"), .Entries = *Blinking}, 0.0);
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 0.004, .bIsPlaying = true});
		TArray<double> Seconds;
		TArray<double> Lights;
		bool bWasHeld = false;

		while (Desk.Seconds() < 7.5)
		{
			Desk.Advance(FDesk::MechanicsStepSeconds);
			Seconds.Add(Desk.Seconds());
			Lights.Add(Desk.Frame().Picture.MeanOf(EPerihelionScreenSurfaces::Wall).GetLuminance());
			bWasHeld |= Desk.State().bAreScreensHeldBack;
		}

		const double Half = 0.5 * FMath::Max(Lights);
		TArray<double> Flashes;

		for (int32 Step = 1; Step < Lights.Num(); ++Step)
		{
			if (Lights[Step - 1] < Half && Lights[Step] >= Half)
			{
				Flashes.Add(Seconds[Step]);
			}
		}

		TestTrue(FString::Printf(TEXT("%d flashes, %d in a second and %d in five at most"), Flashes.Num(), MostWithin(Flashes, 1.0), MostWithin(Flashes, 5.0)), Flashes.Num() > 5 && MostWithin(Flashes, 1.0) <= 3 && MostWithin(Flashes, 5.0) <= 11);
		TestTrue(TEXT("The Stage says that it held some back"), bWasHeld);
	});
}

#endif
