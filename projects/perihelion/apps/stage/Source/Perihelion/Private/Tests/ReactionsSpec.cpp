#include "Misc/AutomationTest.h"

#include "Score/LoadedScore.h"
#include "Screens/ScreenPictures.h"
#include "Stage/Desk.h"
#include "Stage/NamedPlaces.h"
#include "Tests/ScoreExamples.h"
#include "Tests/ShownOnPanel.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;
	using ScoreExamples::ClipOf;
	using ScoreExamples::LaneOf;

	/**
	 * As close as two lights are the same.
	 */
	constexpr double Close = 1e-5;

	/**
	 * The tempo of most of the music here, beats a minute, so that a beat lasts half a second.
	 */
	constexpr double Tempo = 120.0;

	/**
	 * How many beats the Score of the examples has whose Lanes are changed here.
	 */
	constexpr double ScoreBeats = 32.0;

	/**
	 * A sound of the music, by the beat it falls on.
	 */
	struct FSound
	{
		/**
		 * Its kind, as the format names it.
		 */
		const TCHAR* Kind;

		/**
		 * The beat.
		 */
		double Beat = 0.0;

		/**
		 * How strong it is, 0 to 1.
		 */
		double Strength = 1.0;
	};

	/**
	 * One sound of each kind, none of them on a beat, so far apart that one has rung out before the next.
	 */
	const TArray<FSound> OneOfEach = {{.Kind = TEXT("Kick"), .Beat = 5.3}, {.Kind = TEXT("Snare"), .Beat = 9.6, .Strength = 0.5}, {.Kind = TEXT("Hat"), .Beat = 13.7, .Strength = 0.8}, {.Kind = TEXT("Other"), .Beat = 17.2, .Strength = 0.6}};

	/**
	 * A kind of Lane that carries light, with a Clip that lights its lamps at their full.
	 */
	struct FLit
	{
		/**
		 * What is lit, for the words of a test.
		 */
		const TCHAR* Name;

		/**
		 * The kind of the Lane, and the group it is for.
		 */
		const TCHAR* Kind;

		/**
		 * What its Clip has beside its place and its reaction.
		 */
		const TCHAR* Content;

		/**
		 * The same with a light that goes through three steps; null for lamps that have no phasers.
		 */
		const TCHAR* Stepping;

		/**
		 * The light of one of its lamps in a frame, a share of its full.
		 */
		double (*LightOf)(const FShowFrame& Frame);
	};

	/**
	 * The light of the first head of the apron, its dimmer.
	 */
	double HeadLight(const FShowFrame& Frame)
	{
		static const int32 Head = NamedPlaces::HeadsOf({.Group = EPerihelionFixtureGroup::Apron})[0].Id;

		return Frame.Fixtures[Head].Dimmer;
	}

	/**
	 * What a frame shows of a white picture in the middle of the LED wall.
	 */
	double WallLight(const FShowFrame& Frame)
	{
		return ShownOnPanel::At(ScreenPictures::DrawingOf(Frame), 0, FVector2D(0.02, 0.03)).R;
	}

	double PictureLight(const FShowFrame& Frame);

	/**
	 * What a Clip has that shows white on every LED panel, each place of it with a light of its own that stands still.
	 */
	constexpr const TCHAR* WhitePicture = TEXT(R"("Crossing":"Cross","Entries":[{"Surfaces":"All","Frame":"Panel","Layers":[{"Name":"Plain","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":1,"G":1,"B":1}],"Contrast":{"Values":[0.25]}}]}])");

	/**
	 * The Looks that `Lit` names.
	 */
	const TArray<FString> Looks = {
		TEXT(R"({"Name":"Full","bIsChangedByHand":false,"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Values":[1]}}}]})"),
		TEXT(R"({"Name":"Stepping","bIsChangedByHand":false,"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Phaser":{"Steps":[{"Value":0.2},{"Value":0.5},{"Value":1}]}}}}]})"),
	};

	/**
	 * All of them.
	 */
	const FLit Lit[] = {
		{.Name = TEXT("The heads"),
			.Kind = TEXT(R"("Fixtures","Group":"Apron")"),
			.Content = TEXT(R"("Entries":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Values":[1]}}}])"),
			.Stepping = TEXT(R"("Entries":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Phaser":{"Steps":[{"Value":0.2},{"Value":0.5},{"Value":1}]}}}}])"),
			.LightOf = &HeadLight},
		{.Name = TEXT("The lasers"),
			.Kind = TEXT(R"("Lasers","Bank":"Low")"),
			.Content = TEXT(R"("Entries":[{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[1]}}}])"),
			.Stepping = TEXT(R"("Entries":[{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Phaser":{"Steps":[{"Value":0.2},{"Value":0.5},{"Value":1}]}}}}])"),
			.LightOf =
				[](const FShowFrame& Frame) {
		return static_cast<double>(Frame.Lasers[0].Level);
	}},
		{.Name = TEXT("The bars of the Strobes"),
			.Kind = TEXT("\"Strobes\""),
			.Content = TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"),
			.Stepping = nullptr,
			.LightOf =
				[](const FShowFrame& Frame) {
		return static_cast<double>(Frame.Strobes[0].Intensity);
	}},
		{.Name = TEXT("The plates of the Strobes"),
			.Kind = TEXT("\"Strobes\""),
			.Content = TEXT(R"("Entries":[{"Parameters":{"Plates":{"Plates":1}}}])"),
			.Stepping = nullptr,
			.LightOf =
				[](const FShowFrame& Frame) {
		return static_cast<double>(Frame.Strobes[0].Plates);
	}},
		{.Name = TEXT("The Pixel lines"),
			.Kind = TEXT("\"PixelLines\""),
			.Content = TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":1},"Color":{"Color":{"R":1,"G":1,"B":1}}}}])"),
			.Stepping = nullptr,
			.LightOf =
				[](const FShowFrame& Frame) {
		return static_cast<double>(Frame.PixelTubes[0].Level);
	}},
		{.Name = TEXT("The Screens"),
			.Kind = TEXT(R"("Screens","Surfaces":"All")"),
			.Content = WhitePicture,
			.Stepping = TEXT(
				R"("Crossing":"Cross","Entries":[{"Surfaces":"All","Frame":"Panel","Layers":[{"Name":"Plain","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":1,"G":1,"B":1}],"Contrast":{"Values":[0.25]},"Level":{"Phaser":{"Steps":[{"Value":0.2},{"Value":0.5},{"Value":1}]}}}]}])"),
			.LightOf = &PictureLight},
		{.Name = TEXT("A Look"), .Kind = TEXT("\"Looks\""), .Content = TEXT("\"Look\":\"Full\""), .Stepping = TEXT("\"Look\":\"Stepping\""), .LightOf = &HeadLight},
	};

	/**
	 * A music at a tempo with these sounds, whose energy rises evenly from none at its start to all at its end.
	 */
	TSharedRef<FJsonObject> MusicOf(const TArray<FSound>& Sounds, const double AtTempo = Tempo)
	{
		const double BeatSeconds = 60.0 / AtTempo;
		const TSharedRef<FJsonObject> Music = ScoreExamples::Json(TEXT("short.music.json"));
		TArray<FString> Onsets;

		for (const FSound& Sound : Sounds)
		{
			Onsets.Add(FString::Printf(TEXT(R"({"Kind":"%s","Seconds":%.9f,"Strength":%f})"), Sound.Kind, Sound.Beat * BeatSeconds, Sound.Strength));
		}

		ScoreExamples::Set(Music, TEXT("LengthSeconds"), FString::SanitizeFloat(ScoreBeats * BeatSeconds));
		ScoreExamples::Set(Music, TEXT("Grid"), FString::Printf(TEXT(R"({"Anchors":[{"Beat":0,"Seconds":0}],"Tempo":%f})"), AtTempo));
		ScoreExamples::Set(Music, TEXT("Energy"), TEXT("[0,1]"));
		ScoreExamples::Set(Music, TEXT("Onsets"), FString::Printf(TEXT("[%s]"), *FString::Join(Onsets, TEXT(","))));

		return Music;
	}

	/**
	 * The Score of the examples with these Lanes in place of its own, over a music.
	 */
	TSharedRef<const FLoadedScore> ScoreOf(const TArray<FString>& Lanes, const TSharedRef<FJsonObject>& Music)
	{
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("short.score.json"));
		ScoreExamples::Set(Score, TEXT("ByHand"), FString());
		ScoreExamples::Set(Score, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *FString::Join(Lanes, TEXT(","))));
		ScoreExamples::Set(Score, TEXT("Looks"), FString::Printf(TEXT("[%s]"), *FString::Join(Looks, TEXT(","))));

		return ScoreExamples::Load(Music, Score);
	}

	/**
	 * A Lane with one Clip from the start to the end of the Score, which answers the music.
	 */
	FString Answering(const FLit& Kind, const TCHAR* const Content, const FString& Reaction)
	{
		return LaneOf(Kind.Kind, TEXT("only"), {ClipOf(TEXT("only"), 0.0, ScoreBeats, 0.0, 0.0, FString::Printf(TEXT(R"("Reaction":%s,%s)"), *Reaction, Content))});
	}

	/**
	 * A strike on the sounds of a kind, which rings out over two beats.
	 */
	FString StrikeOn(const TCHAR* const Kind)
	{
		return FString::Printf(TEXT(R"({"Kind":"Strike","Onset":"%s","RingBeats":2})"), Kind);
	}

	/**
	 * What a Score asks for at a beat, its pictures with it.
	 */
	FShowFrame AskedAt(const TSharedRef<const FLoadedScore>& Score, const double Beat)
	{
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = Score->Music().SecondsAt(Beat), .bIsPlaying = false});

		return Desk.Targets();
	}

	/**
	 * The light of a picture on the LED wall, a share of what the same has at its full.
	 */
	double PictureLight(const FShowFrame& Frame)
	{
		static const double Full = WallLight(AskedAt(ScoreExamples::LoadLanes({LaneOf(TEXT(R"("Screens","Surfaces":"All")"), TEXT("white"), {ClipOf(TEXT("white"), 0.0, ScoreBeats, 0.0, 0.0, WhitePicture)})}), 4.0));

		return WallLight(Frame) / Full;
	}
}

/**
 * How the Clips of a loaded Score answer the sounds and the energy of its music, on every kind of Lane with light.
 */
BEGIN_DEFINE_SPEC(FReactionsSpec, "Perihelion.Reactions", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FReactionsSpec)

void FReactionsSpec::Define()
{
	It(TEXT("strike on every sound of their kind as hard as it is and on no other, and ring out"), [this]() {
		for (const FLit& Kind : Lit)
		{
			for (const FSound& Heard : OneOfEach)
			{
				const TSharedRef<const FLoadedScore> Score = ScoreOf({Answering(Kind, Kind.Content, StrikeOn(Heard.Kind))}, MusicOf(OneOfEach));

				for (const FSound& Sound : OneOfEach)
				{
					const double Full = Sound.Kind == Heard.Kind ? Sound.Strength : 0.0;

					for (const auto& [After, Share] : {TPair<double, double>(-0.01, 0.0), {0.001, 0.9995}, {0.5, 0.75}, {1.0, 0.5}, {1.5, 0.25}, {2.01, 0.0}})
					{
						TestEqual(FString::Printf(TEXT("%s that strike on a %s, %g beats after a %s"), Kind.Name, Heard.Kind, After, Sound.Kind), Kind.LightOf(AskedAt(Score, Sound.Beat + After)), Full * Share, Close);
					}
				}
			}
		}
	});

	It(TEXT("step on at every sound of their kind and at no other"), [this]() {
		for (const FLit& Kind : Lit)
		{
			if (!Kind.Stepping)
			{
				continue;
			}

			for (const FSound& Heard : OneOfEach)
			{
				TArray<FSound> Twice = OneOfEach;
				Twice.Add({.Kind = Heard.Kind, .Beat = 21.4});
				const TSharedRef<const FLoadedScore> Score = ScoreOf({Answering(Kind, Kind.Stepping, FString::Printf(TEXT(R"({"Kind":"Step","Onset":"%s"})"), Heard.Kind))}, MusicOf(Twice));
				double Light = 0.2;

				for (const FSound& Sound : Twice)
				{
					const FString Where = FString::Printf(TEXT("%s that step on a %s, at the %s on beat %g"), Kind.Name, Heard.Kind, Sound.Kind, Sound.Beat);
					TestEqual(Where + TEXT(", before it"), Kind.LightOf(AskedAt(Score, Sound.Beat - 0.01)), Light, Close);

					if (Sound.Kind == Heard.Kind)
					{
						Light = Light < 0.5 ? 0.5 : 1.0;
					}

					TestEqual(Where + TEXT(", after it"), Kind.LightOf(AskedAt(Score, Sound.Beat + 0.01)), Light, Close);
				}
			}
		}
	});

	It(TEXT("follow the energy of the music between the two levels they give"), [this]() {
		for (const FLit& Kind : Lit)
		{
			const TSharedRef<const FLoadedScore> Score = ScoreOf({Answering(Kind, Kind.Content, TEXT(R"({"Kind":"Energy","QuietLevel":0.2,"LoudLevel":1})"))}, MusicOf(OneOfEach));

			for (const auto& [Beat, Light] : {TPair<double, double>(0.0, 0.2), {8.0, 0.4}, {16.0, 0.6}, {26.0, 0.85}})
			{
				TestEqual(FString::Printf(TEXT("%s at beat %g"), Kind.Name, Beat), Kind.LightOf(AskedAt(Score, Beat)), Light, Close);
			}
		}
	});

	It(TEXT("light up with the first step of the desk after a sound, and never before it, at any tempo and in the middle of a beat"), [this]() {
		constexpr double Struck = 5.37;
		constexpr double FrameSeconds = 1.0 / 60.0;
		// A frame that falls on the sound may come out a rounding beside it.
		constexpr double Rounding = 1e-6;

		for (const double AtTempo : {71.0, 120.0, 174.0})
		{
			for (const FLit& Kind : Lit)
			{
				const TSharedRef<const FLoadedScore> Score = ScoreOf({Answering(Kind, Kind.Content, StrikeOn(TEXT("Snare")))}, MusicOf({{.Kind = TEXT("Snare"), .Beat = Struck}}, AtTempo));
				const double Onset = Score->Music().SecondsAt(Struck);

				// The frames of a screen fall anywhere between the steps of the desk.
				for (const double Shift : {0.0, 0.003, 0.0071, 0.0112, 0.0149})
				{
					FDesk Desk(Score);
					Desk.SetTransport({.Seconds = Onset - 0.5 + Shift, .bIsPlaying = true});
					double Light = 0.0;

					// The dimmer of a head then takes its own time to the full, as the real one does.
					while (Light <= 0.0 && Desk.Seconds() < Onset + 0.2)
					{
						Desk.Advance(FrameSeconds);
						Light = Kind.LightOf(Desk.Frame());
					}

					const double Late = Desk.Seconds() - Onset;
					TestTrue(FString::Printf(TEXT("%s at %g beats a minute, %.1f ms after the sound"), Kind.Name, AtTempo, Late * 1000.0), Light > 0.0 && Late >= -Rounding && Late < FrameSeconds + FDesk::MechanicsStepSeconds);
				}
			}
		}
	});

	It(TEXT("stay as their values say where the music has no sound of their kind, and are dark where only their own span has none"), [this]() {
		for (const FLit& Kind : Lit)
		{
			const FString Lane = Answering(Kind, Kind.Content, StrikeOn(TEXT("Hat")));
			TestEqual(FString::Printf(TEXT("%s without a sound in the music"), Kind.Name), Kind.LightOf(AskedAt(ScoreOf({Lane}, MusicOf({{.Kind = TEXT("Kick"), .Beat = 4.0}})), 7.0)), 1.0, Close);
			TestEqual(FString::Printf(TEXT("%s without one since"), Kind.Name), Kind.LightOf(AskedAt(ScoreOf({Lane}, MusicOf({{.Kind = TEXT("Hat"), .Beat = 1.0}})), 7.0)), 0.0, Close);

			if (Kind.Stepping)
			{
				TestEqual(FString::Printf(TEXT("%s that never step"), Kind.Name), Kind.LightOf(AskedAt(ScoreOf({Answering(Kind, Kind.Stepping, TEXT(R"({"Kind":"Step","Onset":"Hat"})"))}, MusicOf({})), 7.0)), 0.2, Close);
			}
		}
	});

	It(TEXT("answer a sound that is moved or taken away at once, while the show plays"), [this]() {
		for (const FLit& Kind : Lit)
		{
			const FString Lane = Answering(Kind, Kind.Content, StrikeOn(TEXT("Kick")));
			const TSharedRef<const FLoadedScore> Early = ScoreOf({Lane}, MusicOf({{.Kind = TEXT("Kick"), .Beat = 1.0}, {.Kind = TEXT("Kick"), .Beat = 7.8}}));
			const TSharedRef<const FLoadedScore> Later = ScoreOf({Lane}, MusicOf({{.Kind = TEXT("Kick"), .Beat = 1.0}, {.Kind = TEXT("Kick"), .Beat = 7.0}}));
			const TSharedRef<const FLoadedScore> Gone = ScoreOf({Lane}, MusicOf({{.Kind = TEXT("Kick"), .Beat = 1.0}}));
			FDesk Desk(Early);
			Desk.SetTransport({.Seconds = Early->Music().SecondsAt(7.5), .bIsPlaying = true});

			/**
			 * Expects a light with the desk's next step after it was given a Score.
			 */
			const auto TestNext = [this, &Desk, &Kind](const TCHAR* const When, const TSharedRef<const FLoadedScore>& Score, const double Light) {
				Desk.PlayScore(Score);
				Desk.Advance(FDesk::MechanicsStepSeconds);
				TestEqual(FString::Printf(TEXT("%s %s"), Kind.Name, When), Kind.LightOf(Desk.Frame()), Light, 0.05);
			};

			TestNext(TEXT("before the sound"), Early, 0.0);
			TestNext(TEXT("once it is moved to half a beat ago"), Later, 0.72);
			TestNext(TEXT("once it is gone"), Gone, 0.0);
		}
	});

	It(TEXT("look the same whether a moment is played to or jumped to"), [this]() {
		TArray<FString> Lanes;
		// Two Lanes of the Strobes light their two kinds of lamps, and a Look lies over the heads of the first.
		const TCHAR* const Reactions[] = {TEXT(R"({"Kind":"Step","Onset":"Hat"})"), TEXT(R"({"Kind":"Step","Onset":"Kick"})"), TEXT(R"({"Kind":"Strike","Onset":"Snare","RingBeats":1.5})"), TEXT(R"({"Kind":"Energy","QuietLevel":0.1,"LoudLevel":0.9})"),
			TEXT(R"({"Kind":"Strike","Onset":"Kick","RingBeats":3})"), TEXT(R"({"Kind":"Strike","Onset":"Other","RingBeats":4})")};

		for (int32 Index = 0; Index < UE_ARRAY_COUNT(Reactions); ++Index)
		{
			const FLit& Kind = Lit[Index];
			const FString Id = FString::Printf(TEXT("lane-%d"), Index);
			const bool bSteps = FStringView(Reactions[Index]).Contains(TEXT("Step"));
			Lanes.Add(LaneOf(Kind.Kind, *Id, {ClipOf(*Id, 1.0, 30.0, 2.0, 3.0, FString::Printf(TEXT(R"("Reaction":%s,%s)"), Reactions[Index], bSteps ? Kind.Stepping : Kind.Content))}));
		}

		const TSharedRef<const FLoadedScore> Score = ScoreOf(Lanes, MusicOf(OneOfEach));
		FDesk Played(Score);
		// No frame then falls on a step of the desk, where rounding alone says whether that has run.
		Played.SetTransport({.Seconds = 0.004, .bIsPlaying = true});
		FDesk Jumped(Score);
		TArray<double> Most;
		Most.SetNumZeroed(UE_ARRAY_COUNT(Reactions));

		for (int32 Frame = 0; Frame < 900; ++Frame)
		{
			Played.Advance(1.0 / 60.0);

			if (Frame % 13 != 0)
			{
				continue;
			}

			Jumped.SetTransport({.Seconds = Played.Seconds(), .bIsPlaying = false});
			const FShowFrame To = Played.Targets();
			const FShowFrame At = Jumped.Targets();

			for (int32 Index = 0; Index < UE_ARRAY_COUNT(Reactions); ++Index)
			{
				const double Light = Lit[Index].LightOf(To);
				Most[Index] = FMath::Max(Most[Index], Light);
				TestEqual(FString::Printf(TEXT("%s at %.3f s"), Lit[Index].Name, Played.Seconds()), Light, Lit[Index].LightOf(At), Close);
			}
		}

		TestTrue(TEXT("Every kind was lit"), FMath::Min(Most) > 0.3);
	});
}

#endif
