#include "Misc/AutomationTest.h"

#include "Documents/MusicReader.h"
#include "Documents/ScoreReader.h"
#include "Score/LoadedScore.h"
#include "Stage/Desk.h"
#include "Stage/FlashReview.h"
#include "Stage/FlashReviewer.h"
#include "Stage/ShowSteps.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;
	using ScoreExamples::ClipOf;
	using ScoreExamples::LaneOf;

	/**
	 * How many beats the Score of the examples has whose Lanes are changed here.
	 */
	constexpr int32 ScoreBeats = 32;

	/**
	 * How many a long one has: eight minutes at 120 beats a minute.
	 */
	constexpr int32 LongBeats = 960;

	/**
	 * What lights all Strobes for a flash of a twentieth of a second, over and over at a rate.
	 */
	FString FlashingAt(const double Rate)
	{
		return FString::Printf(TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":%f},"FlashSeconds":{"FlashSeconds":0.05}}}])"), Rate);
	}

	/**
	 * What shows white on every LED panel.
	 */
	constexpr const TCHAR* FullWhite = TEXT(R"("Crossing":"Cut","Entries":[{"Surfaces":"All","Frame":"Panel","Layers":[{"Name":"White","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":1,"G":1,"B":1}],"Contrast":{"Values":[0.25]}}]}])");

	/**
	 * The kind of a Lane for the Strobes.
	 */
	constexpr const TCHAR* Strobes = TEXT("\"Strobes\"");

	/**
	 * The kind of one for the heads of the rear truss.
	 */
	constexpr const TCHAR* Heads = TEXT(R"("Fixtures","Group":"RearTruss")");

	/**
	 * What has an entry of such a Lane take them all.
	 */
	constexpr const TCHAR* AllOfThem = TEXT(R"("Group":{"Group":"RearTruss"},)");

	/**
	 * The kind of one for all LED panels.
	 */
	constexpr const TCHAR* Screens = TEXT(R"("Screens","Surfaces":"All")");

	/**
	 * A music at a tempo with a kick on some beats.
	 */
	TSharedRef<FJsonObject> MusicOf(const double Tempo, const TArray<double>& Kicks = {}, const int32 Beats = ScoreBeats)
	{
		const double BeatSeconds = 60.0 / Tempo;
		const TSharedRef<FJsonObject> Music = ScoreExamples::Json(TEXT("short.music.json"));
		TArray<FString> Onsets;

		for (const double Beat : Kicks)
		{
			Onsets.Add(FString::Printf(TEXT(R"({"Kind":"Kick","Seconds":%.9f,"Strength":1})"), Beat * BeatSeconds));
		}

		ScoreExamples::Set(Music, TEXT("LengthSeconds"), FString::SanitizeFloat(Beats * BeatSeconds));
		ScoreExamples::Set(Music, TEXT("Grid"), FString::Printf(TEXT(R"({"Anchors":[{"Beat":0,"Seconds":0}],"Tempo":%f})"), Tempo));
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

		return ScoreExamples::Load(Music, Score);
	}

	/**
	 * The versions of a Score over one music, as the stage reads them one after the other.
	 */
	class FVersions
	{
	public:
		/**
		 * None yet over a music.
		 */
		explicit FVersions(const TSharedRef<FJsonObject>& InMusic) : Music(MakeShared<const FMeasuredMusic>(MusicReader::Read(ScoreExamples::BytesOf(InMusic)).StealValue()))
		{
		}

		/**
		 * The next one.
		 */
		TSharedRef<const FLoadedScore> Next(const TSharedRef<FJsonObject>& Json)
		{
			TValueOrError<FScoreDocument, FRefusal> Document = ScoreReader::Read(ScoreExamples::BytesOf(Json), *Music, Kept);
			checkf(Document.HasValue(), TEXT("%s"), *Document.GetError().Message);

			return MakeShared<const FLoadedScore>(Music, Document.StealValue());
		}

	private:
		/**
		 * The music.
		 */
		TSharedRef<const FMeasuredMusic> Music;

		/**
		 * What was made ready of the last one.
		 */
		ScoreReader::FKept Kept;
	};

	/**
	 * A Lane with a short Clip every so many beats from one on, each with an ID of its own. The Score's second
	 * half stays dark, so that none of its flashes counts for a desk that goes from the end to the start.
	 */
	FString Repeated(const TCHAR* const Kind, const TCHAR* const Id, const double From, const double Every, const double Length, const TCHAR* const Content)
	{
		const int32 Count = FMath::FloorToInt32((ScoreBeats / 2.0 - Length - From) / Every) + 1;
		TArray<FString> Clips;

		for (int32 Index = 0; Index < Count; ++Index)
		{
			Clips.Add(ClipOf(*FString::Printf(TEXT("%s-%d"), Id, Index), From + Index * Every, Length, 0.0, 0.0, Content));
		}

		return LaneOf(Kind, Id, Clips);
	}

	/**
	 * A Score looked over from its start.
	 */
	TSharedRef<FFlashReview> Looked(const TSharedRef<const FLoadedScore>& Score, const FFlashReview* const Before = nullptr)
	{
		const TSharedRef<FFlashReview> Review = MakeShared<FFlashReview>(Score);
		Review->Run(Before, std::atomic<bool>(false));

		return Review;
	}

	/**
	 * The steps a desk leaves flashes out at as it plays a Score from its start to its end. It comes to the
	 * start from the dark, as a show does: where it stands there first, the light of the first step is no flash.
	 */
	TArray<int32> LeftOutByDesk(const TSharedRef<const FLoadedScore>& Score)
	{
		const int32 Steps = ShowSteps::From(Score->LengthSeconds());
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = Score->LengthSeconds() - 0.5, .bIsPlaying = true});
		Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
		TArray<int32> Left;
		int32 Before = Desk.State().FlashesHeldBack;

		for (int32 Step = 1; Step < Steps; ++Step)
		{
			Desk.Advance(FDesk::MechanicsStepSeconds);

			if (const int32 Count = Desk.State().FlashesHeldBack; Count > Before)
			{
				Left.Add(ShowSteps::Nearest(Desk.Seconds()));
				Before = Count;
			}
		}

		return Left;
	}

	/**
	 * The steps of what a review found.
	 */
	TArray<int32> StepsOf(const FFlashReview& Review)
	{
		TArray<int32> Steps;
		Algo::Transform(Review.LeftOut(), Steps, &FFlashReview::FLeftOut::Step);

		return Steps;
	}

	/**
	 * Numbers as text.
	 */
	template <typename NumberType> FString Listed(const TArray<NumberType>& Numbers)
	{
		return FString::JoinBy(Numbers, TEXT(" "), [](const NumberType Number) {
			return FString::SanitizeFloat(static_cast<double>(Number), 0);
		});
	}

	/**
	 * What a review answers as text, a line for the flashes of the same Clips.
	 */
	FString Told(const FFlashReview& Review)
	{
		return FString::JoinBy(Review.ByClips(), TEXT("\n"), [](const FPerihelionFlashesOfClips& Each) {
			return FString::Printf(TEXT("%s after %s: %s"), *FString::Join(Each.Clips, TEXT("+")), *FString::Join(Each.TooSoonAfter, TEXT("+")), *Listed(Each.Beats));
		});
	}
}

/**
 * Which flashes of a Score the limit on flicker leaves out, told before they are played.
 */
BEGIN_DEFINE_SPEC(FFlashReviewSpec, "Perihelion.FlashReview", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFlashReviewSpec)

void FFlashReviewSpec::Define()
{
	It(TEXT("names the flashes that the desk leaves out as it plays the Score, at the same steps"), [this]() {
		/**
		 * A Score whose Strobes are struck on every beat at a tempo.
		 */
		const auto OnEveryBeat = [](const double Tempo) {
			TArray<double> Beats;

			for (int32 Beat = 0; Beat < ScoreBeats / 2; ++Beat)
			{
				Beats.Add(Beat);
			}

			return ScoreOf(
				{LaneOf(Strobes, TEXT("strobes"), {ClipOf(TEXT("struck"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Reaction":{"Kind":"Strike","Onset":"Kick","RingBeats":0.5},"Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"))})}, MusicOf(Tempo, Beats));
		};

		for (const auto& [Name, Score] : {TPair<const TCHAR*, TSharedRef<const FLoadedScore>>(TEXT("A flash on every beat at 128 a minute"), ScoreOf({Repeated(Strobes, TEXT("flash"), 0.0, 1.0, 0.5, *FlashingAt(0.0))}, MusicOf(128.0))),
				 {TEXT("A flash on every beat at 150 a minute"), ScoreOf({Repeated(Strobes, TEXT("flash"), 0.0, 1.0, 0.5, *FlashingAt(0.0))}, MusicOf(150.0))}, {TEXT("A strike on every beat at 128 a minute"), OnEveryBeat(128.0)},
				 {TEXT("A strike on every beat at 200 a minute"), OnEveryBeat(200.0)}, {TEXT("Three flashes a second"), ScoreOf({LaneOf(Strobes, TEXT("strobes"), {ClipOf(TEXT("fast"), 2.0, 8.0, 0.0, 0.0, FlashingAt(3.0))})}, MusicOf(128.0))},
				 {TEXT("A white wall on every half beat"), ScoreOf({Repeated(Screens, TEXT("white"), 0.0, 0.5, 0.25, FullWhite)}, MusicOf(120.0))}, {TEXT("The first example"), ScoreExamples::LoadPair(TEXT("short"))},
				 {TEXT("The one whose tempo changes"), ScoreExamples::LoadPair(TEXT("tempo-change"))}, {TEXT("The one with the moments"), ScoreExamples::LoadPair(TEXT("moments"))}})
		{
			const TSharedRef<FFlashReview> Review = Looked(Score);
			TestEqual(Name, Listed(StepsOf(*Review)), Listed(LeftOutByDesk(Score)));
			AddInfo(FString::Printf(TEXT("%s:\n%s"), Name, *Told(*Review)));

			for (const FFlashReview::FLeftOut& Flash : Review->LeftOut())
			{
				const double Apart = Score->Music().SecondsAt(Flash.Beat) - ShowSteps::MomentOf(Flash.Step);
				TestTrue(FString::Printf(TEXT("%s, the beat %g of step %d"), Name, Flash.Beat, Flash.Step), FMath::Abs(Apart) <= FDesk::MechanicsStepSeconds + 1e-3);
				TestTrue(FString::Printf(TEXT("%s, a Clip at beat %g"), Name, Flash.Beat), !Flash.Clips.IsEmpty());
			}
		}
	});

	It(TEXT("names both Clips of two Lanes that flash too often only together, on their beats"), [this]() {
		const FString On = Repeated(Strobes, TEXT("on"), 0.0, 1.0, 0.25, *FlashingAt(0.0));
		const FString Off = Repeated(Screens, TEXT("off"), 0.5, 1.0, 0.25, FullWhite);
		const TSharedRef<FJsonObject> Music = MusicOf(100.0);
		TestEqual(TEXT("One alone"), Told(*Looked(ScoreOf({On}, Music))), FString());
		TestEqual(TEXT("The other alone"), Told(*Looked(ScoreOf({Off}, Music))), FString());

		const TArray<FPerihelionFlashesOfClips> Together = Looked(ScoreOf({On, Off}, Music))->ByClips();
		TestTrue(TEXT("Some are left out"), !Together.IsEmpty());

		for (const FPerihelionFlashesOfClips& Each : Together)
		{
			const FString What = FString::Printf(TEXT("%s after %s at %s"), *FString::Join(Each.Clips, TEXT("+")), *FString::Join(Each.TooSoonAfter, TEXT("+")), *Listed(Each.Beats));
			const bool bIsOff = Each.Clips.Num() == 1 && Each.Clips[0].StartsWith(TEXT("off"));
			TestEqual(What + TEXT(", how many Clips"), Each.Clips.Num(), 1);
			TestTrue(What, Each.TooSoonAfter.ContainsByPredicate([bIsOff](const FString& Id) {
				return Id.StartsWith(bIsOff ? TEXT("on") : TEXT("off"));
			}));

			for (const double Beat : Each.Beats)
			{
				const double Own = FCString::Atod(*Each.Clips[0].RightChop(bIsOff ? 4 : 3)) + (bIsOff ? 0.5 : 0.0);
				TestTrue(FString::Printf(TEXT("%s, whose Clip starts at %g"), *What, Own), Beat >= Own - 1e-3 && Beat < Own + 0.05);
			}
		}
	});

	It(TEXT("names all Clips that flash at one moment"), [this]() {
		const TSharedRef<FFlashReview> Review = Looked(ScoreOf({Repeated(Strobes, TEXT("bars"), 0.0, 0.5, 0.25, *FlashingAt(0.0)), Repeated(Screens, TEXT("walls"), 0.0, 0.5, 0.25, FullWhite)}, MusicOf(120.0)));
		TestTrue(TEXT("Some are left out"), !Review->LeftOut().IsEmpty());

		for (const FPerihelionFlashesOfClips& Each : Review->ByClips())
		{
			TArray<FString> Clips = Each.Clips;
			Clips.Sort();
			const FString Number = Clips[0].RightChop(5);
			TestEqual(TEXT("The Clips"), FString::Join(Clips, TEXT("+")), FString::Printf(TEXT("bars-%s+walls-%s"), *Number, *Number));
		}
	});

	It(TEXT("names the Clip that brings the light and the one that has it flash, and none of a light that stands"), [this]() {
		const FString Level = ClipOf(TEXT("level"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"));
		const FString Mode = ClipOf(TEXT("mode"), 8.0, 16.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.03}}}])"));
		const TSharedRef<FFlashReview> Review = Looked(ScoreOf({LaneOf(Screens, TEXT("still"), {ClipOf(TEXT("still"), 0.0, ScoreBeats, 0.0, 0.0, FullWhite)}), LaneOf(Strobes, TEXT("level"), {Level}), LaneOf(Strobes, TEXT("mode"), {Mode})}, MusicOf(120.0)));
		const TArray<FPerihelionFlashesOfClips> Found = Review->ByClips();

		if (TestTrue(TEXT("Some are left out"), !Found.IsEmpty()))
		{
			TArray<FString> Clips = Found[0].Clips;
			Clips.Sort();
			TestEqual(TEXT("The Clips"), FString::Join(Clips, TEXT("+")), FString(TEXT("level+mode")));
		}
	});

	It(TEXT("names each Clip without which the light would not flash, and no other"), [this]() {
		/**
		 * Some Lanes, and the Clips that make their flashes, in the order of their names; of a row of Clips its name.
		 */
		struct FCase
		{
			/**
			 * What is special about it.
			 */
			const TCHAR* Name;

			/**
			 * The Lanes, the lowest first.
			 */
			TArray<FString> Lanes;

			/**
			 * The Clips.
			 */
			const TCHAR* Whose;
		};

		/**
		 * A Lane with one Clip that plays from a beat on, or from the start, until the Score's end.
		 */
		const auto Long = [](const TCHAR* const Kind, const TCHAR* const Id, const TCHAR* const Parameters, const double From = 0.0, const double FadeIn = 0.0) {
			return LaneOf(Kind, Id, {ClipOf(Id, From, ScoreBeats - From, FadeIn, 0.0, FString::Printf(TEXT(R"("Entries":[{%s"Parameters":{%s}}])"), FCString::Strcmp(Kind, Heads) == 0 ? AllOfThem : TEXT(""), Parameters))});
		};

		/**
		 * A Lane with a Clip on every half beat that plays for a quarter of one.
		 */
		const auto Short = [](const TCHAR* const Kind, const TCHAR* const Id, const TCHAR* const Parameters) {
			return Repeated(Kind, Id, 0.0, 0.5, 0.25, *FString::Printf(TEXT(R"("Entries":[{%s"Parameters":{%s}}])"), FCString::Strcmp(Kind, Heads) == 0 ? AllOfThem : TEXT(""), Parameters));
		};

		constexpr const TCHAR* Lines = TEXT("\"PixelLines\"");
		constexpr const TCHAR* Full = TEXT(R"("Intensity":{"Intensity":1})");
		constexpr const TCHAR* Flashing = TEXT(R"("Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.03})");
		constexpr const TCHAR* Blue = TEXT(R"("Color":{"Color":{"R":0,"G":0,"B":1}})");
		constexpr const TCHAR* White = TEXT(R"("Color":{"Color":{"R":1,"G":1,"B":1}})");
		constexpr const TCHAR* LineLevel = TEXT(R"("Level":{"Level":1})");
		const FString Front = LaneOf(Lines, TEXT("front"), {ClipOf(TEXT("front"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":43},"Parameters":{"Level":{"Level":1}}}])"))});
		const FString BlueFront = ClipOf(TEXT("blue"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":60},"Parameters":{"Level":{"Level":1},"Color":{"Color":{"R":0,"G":0,"B":1}}}}])"));
		// White on one part of it and then on the other, by turns from one strike to the next.
		TArray<FString> Whites;

		for (int32 Half = 0; Half < ScoreBeats; ++Half)
		{
			const double From = Half % 2 == 0 ? 0.0 : 30.0;
			Whites.Add(ClipOf(*FString::Printf(TEXT("white-%d"), Half), 0.5 * Half, 0.5, 0.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"From":{"From":%f},"To":{"To":%f},"Parameters":{%s}}])"), From, From + 30.0, White)));
		}

		constexpr const TCHAR* Even = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":67},"Parameters":{"Level":{"Level":1}}}])");
		constexpr const TCHAR* Run = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":67},"Parameters":{"Source":{"Source":"Runner"},"Spacing":{"Spacing":12},"Speed":{"Speed":25}}}])");
		constexpr const TCHAR* Runners = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":67},"Parameters":{"Level":{"Level":1},"Source":{"Source":"Runner"},"Spacing":{"Spacing":12},"Speed":{"Speed":25}}}])");
		constexpr const TCHAR* ShortRunners = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":67},"Parameters":{"Level":{"Level":1},"Source":{"Source":"Runner"},"Length":{"Length":4},"Spacing":{"Spacing":12},"Speed":{"Speed":25}}}])");
		constexpr const TCHAR* RunnersAll = TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":1},"Source":{"Source":"Runner"},"Length":{"Length":4},"Spacing":{"Spacing":40},"Speed":{"Speed":25}}}])");
		constexpr const TCHAR* EvenAll = TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":1}}}])");
		constexpr const TCHAR* HalfAll = TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":0.5}}}])");
		constexpr const TCHAR* DarkAll = TEXT(R"("Entries":[{"Parameters":{"Level":{"Level":0}}}])");
		constexpr const TCHAR* LeftMore = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":33},"Parameters":{"Level":{"Level":1}}},{"From":{"From":33},"To":{"To":66},"Parameters":{"Level":{"Level":0.2}}}])");
		constexpr const TCHAR* RightMore = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":33},"Parameters":{"Level":{"Level":0.2}}},{"From":{"From":33},"To":{"To":66},"Parameters":{"Level":{"Level":1}}}])");

		/**
		 * A Lane with two Clips by turns, a quarter of a beat each and without a
		 * gap, the second of which fades in, and the first too where it says so.
		 */
		const auto ByTurns = [](const TCHAR* const Kind, const TCHAR* const First, const TCHAR* const Firsts, const TCHAR* const Second, const TCHAR* const Seconds, const double FadeIn, const double FirstFadeIn = 0.0) {
			TArray<FString> Clips;

			for (int32 Quarter = 0; Quarter < ScoreBeats * 2; ++Quarter)
			{
				const bool bIsFirst = Quarter % 2 == 0;
				Clips.Add(ClipOf(*FString::Printf(TEXT("%s-%d"), bIsFirst ? First : Second, Quarter), 0.25 * Quarter, 0.25, bIsFirst ? FirstFadeIn : FadeIn, 0.0, bIsFirst ? Firsts : Seconds));
			}

			return LaneOf(Kind, *FString::Printf(TEXT("%s-lane"), First), Clips);
		};

		TArray<FString> Slow;

		for (int32 Half = 0; Half < ScoreBeats; ++Half)
		{
			Slow.Add(ClipOf(*FString::Printf(TEXT("blackout-%d"), Half), 0.5 * Half, 0.22, 0.0, 0.0, DarkAll));
			Slow.Add(ClipOf(*FString::Printf(TEXT("drop-%d"), Half), 0.5 * Half + 0.225, 0.275, 0.275, 0.0, EvenAll));
		}

		const FString TurnedHeads = FString::Printf(TEXT(R"("Entries":[{%s"Parameters":{"Pan":{"Values":[30]}}}])"), AllOfThem);
		const FString DarkHeads = FString::Printf(TEXT(R"("Entries":[{%s"Parameters":{"Dimmer":{"Values":[0]}}}])"), AllOfThem);

		// Half of every line at half its level, and at full on every half beat for as long as the strikes are.
		TArray<FString> Rising;

		for (int32 Half = 0; Half < ScoreBeats; ++Half)
		{
			for (const bool bIsFull : {true, false})
			{
				Rising.Add(ClipOf(*FString::Printf(TEXT("rising-%d-%d"), Half, bIsFull ? 1 : 0), 0.5 * Half + (bIsFull ? 0.0 : 0.25), 0.25, 0.0, 0.0,
					FString::Printf(TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":43},"Parameters":{"Level":{"Level":%f}}}])"), bIsFull ? 1.0 : 0.5)));
			}
		}

		constexpr const TCHAR* Running = TEXT(R"("Entries":[{"From":{"From":0},"To":{"To":67},"Parameters":{"Level":{"Level":1},"Source":{"Source":"Runner"},"Spacing":{"Spacing":12},"Speed":{"Speed":25}}}])");
		const FString Wall = LaneOf(Screens, TEXT("wall"), {ClipOf(TEXT("wall"), 0.0, ScoreBeats, 0.0, 0.0, FullWhite)});

		/**
		 * The same for a part of every line, from one metre along it up to another.
		 */
		const auto Part = [](const TCHAR* const Id, const double From, const double To, const TCHAR* const Parameters) {
			return Repeated(Lines, Id, 0.0, 0.5, 0.25, *FString::Printf(TEXT(R"("Entries":[{"From":{"From":%f},"To":{"To":%f},"Parameters":{%s}}])"), From, To, Parameters));
		};

		const FString BlueLight = FString::Printf(TEXT("%s,%s"), LineLevel, Blue);

		const FCase Cases[] = {
			{TEXT("The mode below the level"), {Long(Strobes, TEXT("mode"), Flashing, 8.0), Long(Strobes, TEXT("level"), Full)}, TEXT("level+mode")},
			{TEXT("A mode that fades in"), {Long(Strobes, TEXT("level"), Full), Long(Strobes, TEXT("mode"), Flashing, 8.0, 8.0)}, TEXT("level+mode")},
			{TEXT("A mode over another"), {Long(Strobes, TEXT("level"), Full), Long(Strobes, TEXT("covered"), TEXT(R"("Mode":{"Mode":"Flash"},"Rate":{"Rate":1})"), 8.0), Long(Strobes, TEXT("mode"), Flashing, 8.0)}, TEXT("level+mode")},
			// Eight a second, so that several are left out in a row.
			{TEXT("Flashes that glow on"),
				{Long(Strobes, TEXT("level"), Full), Repeated(Strobes, TEXT("mode"), 0.0, 0.25, 0.25, TEXT(R"("Entries":[{"Parameters":{"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.03},"TailSeconds":{"TailSeconds":0.15}}}])"))},
				TEXT("level+mode")},
			{TEXT("A rate over the mode"), {Long(Strobes, TEXT("mode"), TEXT(R"("Mode":{"Mode":"Flash"},"FlashSeconds":{"FlashSeconds":0.03})"), 8.0), Long(Strobes, TEXT("level"), TEXT(R"("Intensity":{"Intensity":1},"Rate":{"Rate":3})"))}, TEXT("level+mode")},
			{TEXT("A steady mode over strikes"), {Short(Strobes, TEXT("struck"), Full), Long(Strobes, TEXT("steady"), TEXT(R"("Mode":{"Mode":"Steady"})"))}, TEXT("struck")},
			// The plates at full are a ninth of the field's light, so they flash the room by themselves.
			{TEXT("The plates below the bar"), {Short(Strobes, TEXT("plates"), TEXT(R"("Plates":{"Plates":1})")), Long(Strobes, TEXT("faint"), TEXT(R"("Intensity":{"Intensity":0.2})"))}, TEXT("plates")},
			{TEXT("White over a blue light"), {Long(Lines, TEXT("blue"), *BlueLight), Short(Lines, TEXT("white"), White)}, TEXT("blue+white")},
			{TEXT("White over a blue below the level"), {Long(Lines, TEXT("blue"), Blue), Short(Lines, TEXT("white"), White), Long(Lines, TEXT("level"), LineLevel)}, TEXT("blue+level+white")},
			{TEXT("A level over a colour"), {Long(Lines, TEXT("wash"), TEXT(R"("Color":{"Color":{"R":0.5,"G":1,"B":1}})")), Short(Lines, TEXT("struck"), LineLevel)}, TEXT("struck")},
			{TEXT("A level under a colour"), {Short(Lines, TEXT("struck"), LineLevel), Long(Lines, TEXT("wash"), TEXT(R"("Color":{"Color":{"R":0.5,"G":1,"B":1}})"))}, TEXT("struck")},
			{TEXT("Two halves of a line over a fainter one"), {Long(Lines, TEXT("wash"), TEXT(R"("Level":{"Level":0.5})")), Part(TEXT("front"), 0.0, 43.0, LineLevel), Part(TEXT("back"), 43.0, 87.0, LineLevel)}, TEXT("back+front")},
			{TEXT("A half of a line that takes over from a standing one"), {Front, Part(TEXT("same"), 0.0, 43.0, LineLevel), Part(TEXT("back"), 43.0, 87.0, LineLevel)}, TEXT("back")},
			{TEXT("A strike over one that brightens with it, beside another"), {Part(TEXT("covered"), 0.0, 43.0, LineLevel), Part(TEXT("struck"), 0.0, 43.0, LineLevel), Part(TEXT("back"), 43.0, 87.0, LineLevel)}, TEXT("back+struck")},
			{TEXT("A level that a strike covers as it rises"), {LaneOf(Lines, TEXT("rising"), Rising), Part(TEXT("struck"), 0.0, 43.0, LineLevel), Part(TEXT("back"), 43.0, 65.0, LineLevel)}, TEXT("back+struck")},
			{TEXT("A strike beside light that runs along the line"), {LaneOf(Lines, TEXT("runner"), {ClipOf(TEXT("runner"), 0.0, ScoreBeats, 0.0, 0.0, Running)}), Part(TEXT("struck"), 67.0, 87.0, LineLevel)}, TEXT("struck")},
			{TEXT("White that goes from one part of a blue line to another, beside a strike"), {LaneOf(Lines, TEXT("blue"), {BlueFront}), LaneOf(Lines, TEXT("white"), Whites), Part(TEXT("back"), 60.0, 87.0, LineLevel)}, TEXT("back+blue+white")},
			{TEXT("A strike beside a level that another Lane runs along the line"),
				{LaneOf(Lines, TEXT("even"), {ClipOf(TEXT("even"), 0.0, ScoreBeats, 0.0, 0.0, Even)}), LaneOf(Lines, TEXT("runner"), {ClipOf(TEXT("runner"), 0.0, ScoreBeats, 0.0, 0.0, Run)}), Part(TEXT("struck"), 67.0, 87.0, LineLevel)}, TEXT("struck")},
			{TEXT("A dark Clip that ends where one that moves the heads starts"), {Long(Heads, TEXT("lit"), TEXT(R"("Dimmer":{"Values":[1]})")), ByTurns(Heads, TEXT("dark"), *DarkHeads, TEXT("turned"), *TurnedHeads, 0.0)}, TEXT("dark+lit")},
			{TEXT("Flashes that die away into a dark Clip"),
				{LaneOf(Strobes, TEXT("dying"),
					{ClipOf(TEXT("flashing"), 8.0, 1.0, 0.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},%s}}])"), Flashing)),
						ClipOf(TEXT("dark"), 9.0, 12.0, 10.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":0}}}])"))})},
				TEXT("flashing")},
			{TEXT("A steady Clip that fades into flashes"),
				{LaneOf(Strobes, TEXT("rising"),
					{ClipOf(TEXT("steady"), 0.0, 4.0, 0.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"Parameters":{%s}}])"), Full)),
						ClipOf(TEXT("flashing"), 4.0, 20.0, 8.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"Parameters":{%s,%s}}])"), Full, Flashing))})},
				TEXT("flashing")},
			{TEXT("A strike beside an even line that fades into runners"),
				{LaneOf(Lines, TEXT("fading"), {ClipOf(TEXT("even"), 0.0, 1.0, 0.0, 0.0, Even), ClipOf(TEXT("runner"), 1.0, ScoreBeats - 1.0, 24.0, 0.0, Runners)}), Part(TEXT("struck"), 67.0, 87.0, LineLevel)}, TEXT("struck")},
			{TEXT("A dark Clip that fades into one that moves the heads"), {Long(Heads, TEXT("lit"), TEXT(R"("Dimmer":{"Values":[1]})")), ByTurns(Heads, TEXT("dark"), *DarkHeads, TEXT("turned"), *TurnedHeads, 0.15)}, TEXT("dark+lit")},
			{TEXT("A strike beside runners that fade into shorter ones"),
				{LaneOf(Lines, TEXT("fading"), {ClipOf(TEXT("long"), 0.0, 1.0, 0.0, 0.0, Runners), ClipOf(TEXT("short"), 1.0, ScoreBeats - 1.0, 24.0, 0.0, ShortRunners)}), Part(TEXT("struck"), 67.0, 87.0, LineLevel)}, TEXT("struck")},
			{TEXT("Runners that fade into an even line"), {ByTurns(Lines, TEXT("runner"), RunnersAll, TEXT("even"), EvenAll, 0.1)}, TEXT("even")},
			{TEXT("A dark Clip that fades into a bright one over a wash"), {Long(Lines, TEXT("wash"), TEXT(R"("Level":{"Level":0.4})")), ByTurns(Lines, TEXT("dark"), DarkAll, TEXT("full"), EvenAll, 0.15)}, TEXT("full")},
			{TEXT("A strike beside light that fades from one half to the other"), {ByTurns(Lines, TEXT("left"), LeftMore, TEXT("right"), RightMore, 0.25, 0.25), Part(TEXT("struck"), 67.0, 87.0, LineLevel)}, TEXT("struck")},
			{TEXT("A bright Clip that fades in as the light below goes"), {ByTurns(Lines, TEXT("wash"), HalfAll, TEXT("gone"), DarkAll, 0.0), ByTurns(Lines, TEXT("blackout"), DarkAll, TEXT("drop"), EvenAll, 0.05)}, TEXT("drop")},
			{TEXT("A dark Clip that ends just before one that fades in slowly"), {Long(Lines, TEXT("wash"), TEXT(R"("Level":{"Level":0.5})")), LaneOf(Lines, TEXT("slow"), Slow)}, TEXT("blackout+wash")},
			{TEXT("A fifth of a line that shows the wall"), {Wall, Part(TEXT("showing"), 0.0, 17.0, TEXT(R"("Level":{"Level":1},"Source":{"Source":"Screens"})")), Part(TEXT("plain"), 17.0, 87.0, LineLevel)}, TEXT("plain+showing")},
			{TEXT("A shutter that opens below the dimmer"), {Long(Heads, TEXT("closed"), TEXT(R"("Shutter":{"Values":[0]})")), Short(Heads, TEXT("open"), TEXT(R"("Shutter":{"Values":[1]})")), Long(Heads, TEXT("dimmer"), TEXT(R"("Dimmer":{"Values":[1]})"))},
				TEXT("closed+dimmer+open")},
		};

		for (const FCase& Case : Cases)
		{
			const TArray<FPerihelionFlashesOfClips> Found = Looked(ScoreOf(Case.Lanes, MusicOf(120.0)))->ByClips();
			TestTrue(FString::Printf(TEXT("%s: some are left out"), Case.Name), !Found.IsEmpty());

			for (const FPerihelionFlashesOfClips& Each : Found)
			{
				TArray<FString> Names;

				for (const FString& Clip : Each.Clips)
				{
					int32 End = Clip.Len();
					Clip.FindChar(TEXT('-'), End);
					Names.Add(Clip.Left(End == INDEX_NONE ? Clip.Len() : End));
				}

				Names.Sort();
				TestEqual(Case.Name, FString::Join(Names, TEXT("+")), FString(Case.Whose));
			}
		}
	});

	It(TEXT("names the Clip that flashes at the beat, and not the one before it on its Lane"), [this]() {
		const FString Level = LaneOf(Strobes, TEXT("level"), {ClipOf(TEXT("level"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"))});
		const FString Flashes = Repeated(Strobes, TEXT("mode"), 0.0, 0.25, 0.25, TEXT(R"("Entries":[{"Parameters":{"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.03},"TailSeconds":{"TailSeconds":0.15}}}])"));
		const TArray<FPerihelionFlashesOfClips> Found = Looked(ScoreOf({Level, Flashes}, MusicOf(120.0)))->ByClips();
		TestTrue(TEXT("Some are left out"), Found.Num() > 2);

		for (const FPerihelionFlashesOfClips& Each : Found)
		{
			const FString Flash = FString::Printf(TEXT("mode-%d"), FMath::RoundToInt32(4.0 * Each.Beats[0]));
			TestTrue(FString::Printf(TEXT("At beat %.3f: %s"), Each.Beats[0], *FString::Join(Each.Clips, TEXT("+"))), Each.Beats.Num() == 1 && Each.Clips.Num() == 2 && Each.Clips.Contains(TEXT("level")) && Each.Clips.Contains(Flash));
		}
	});

	It(TEXT("names the Clip whose light the limit made wait, and not one that changes as it comes"), [this]() {
		// The walls strike, and a light that is switched on a fifth of a second later waits
		// for its turn. The walls that strike right after that come too soon after it.
		const FString Walls = LaneOf(Screens, TEXT("walls"), {ClipOf(TEXT("first"), 8.0, 0.25, 0.0, 0.0, FullWhite), ClipOf(TEXT("second"), 9.0, 0.25, 0.0, 0.0, FullWhite)});
		const FString Switched = LaneOf(Strobes, TEXT("switched"), {ClipOf(TEXT("switched"), 8.4, 0.4, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"))});
		const FString Rising = LaneOf(Strobes, TEXT("rising"), {ClipOf(TEXT("rising"), 8.0, 8.0, 8.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Plates":{"Plates":1}}}])"))});

		/**
		 * A Clip that lights a part of every line from a beat to shortly before the second strike.
		 */
		const auto Part = [](const TCHAR* const Id, const double Beat, const double From, const double To) {
			return LaneOf(TEXT("\"PixelLines\""), Id, {ClipOf(Id, Beat, 8.9 - Beat, 0.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"From":{"From":%f},"To":{"To":%f},"Parameters":{"Level":{"Level":1}}}])"), From, To))});
		};

		/**
		 * The Clips that the second strike comes too soon after, beside some Lanes.
		 */
		const auto Before = [this, &Walls](const TArray<FString>& Lanes) {
			TArray<FString> All = {Walls};
			All.Append(Lanes);
			TArray<FString> After;

			for (const FPerihelionFlashesOfClips& Each : Looked(ScoreOf(All, MusicOf(120.0)))->ByClips())
			{
				if (Each.Clips.Contains(TEXT("second")))
				{
					After.Append(Each.TooSoonAfter);
				}
			}

			After.Sort();

			return FString::Join(After, TEXT("+"));
		};

		TestEqual(TEXT("A light beside which another rises"), Before({Switched, Rising}), FString(TEXT("switched")));
		// The second part starts in the step that lets the first one pass.
		TestEqual(TEXT("A part of the lines that waits until another comes"), Before({Part(TEXT("waiting"), 8.33, 0.0, 35.0), Part(TEXT("coming"), 8.67, 35.0, 87.0)}), FString(TEXT("coming+waiting")));
	});

	It(TEXT("gives the beat of the Clips it names, whatever else brightens in the meantime"), [this]() {
		// Heads that open over two seconds each time rise by a hair at every step of them.
		const FString Opening = LaneOf(TEXT(R"("Fixtures","Group":"RearTruss")"), TEXT("opening"),
			{ClipOf(TEXT("opening"), 0.0, ScoreBeats, 0.0, 0.0, TEXT(R"("Entries":[{"Group":{"Group":"RearTruss"},"Parameters":{"Dimmer":{"Values":[1]},"ShutterMode":{"ShutterMode":"PulseOpen"},"StrobeRate":{"Values":[0.5]}}}])"))});
		const FString Flashes = Repeated(Strobes, TEXT("flash"), 0.0, 0.5, 0.25, *FlashingAt(0.0));
		const TSharedRef<FFlashReview> Review = Looked(ScoreOf({Opening, Flashes}, MusicOf(120.0)));
		int32 Flashing = 0;

		for (const FFlashReview::FLeftOut& Flash : Review->LeftOut())
		{
			if (Flash.Clips.Num() == 1 && Flash.Clips[0].StartsWith(TEXT("flash-")))
			{
				const double Starts = FCString::Atod(*Flash.Clips[0].RightChop(6)) * 0.5;
				TestTrue(FString::Printf(TEXT("%s, which starts at %g, flashes at %g"), *Flash.Clips[0], Starts, Flash.Beat), Flash.Beat >= Starts - 1e-3 && Flash.Beat < Starts + 0.25);
				++Flashing;
			}
		}

		TestTrue(TEXT("Some are of the flashes alone"), Flashing > 0);
	});

	It(TEXT("names the Clip of the flames that would light the room right after a flash"), [this]() {
		// They take a fifth of a second to rise, so they are a flash of their own after one that is over by then.
		const FString Flames = LaneOf(TEXT("\"Flames\""), TEXT("flames"), {TEXT(R"({"Id":"burst","bIsChangedByHand":false,"StartBeat":4,"LengthBeats":1})")});
		const TSharedRef<const FLoadedScore> Score = ScoreOf({LaneOf(Strobes, TEXT("flash"), {ClipOf(TEXT("flash"), 4.0, 0.25, 0.0, 0.0, FlashingAt(0.0))}), Flames}, MusicOf(120.0));
		const TSharedRef<FFlashReview> Review = Looked(Score);
		TestEqual(TEXT("The steps"), Listed(StepsOf(*Review)), Listed(LeftOutByDesk(Score)));
		const TArray<FPerihelionFlashesOfClips> Found = Review->ByClips();

		if (TestEqual(TEXT("How many are left out"), Found.Num(), 1))
		{
			TestEqual(TEXT("Whose"), FString::Join(Found[0].Clips, TEXT("+")), FString(TEXT("burst")));
			TestEqual(TEXT("After whose"), FString::Join(Found[0].TooSoonAfter, TEXT("+")), FString(TEXT("flash")));
		}
	});

	It(TEXT("finds nothing in a Score within the limit"), [this]() {
		const TSharedRef<FFlashReview> Review = Looked(ScoreOf({Repeated(Strobes, TEXT("flash"), 0.0, 1.0, 0.5, *FlashingAt(0.0)), LaneOf(Screens, TEXT("still"), {ClipOf(TEXT("still"), 0.0, ScoreBeats, 0.0, 0.0, FullWhite)})}, MusicOf(120.0)));
		TestEqual(TEXT("The answer"), Told(*Review), FString());
	});

	It(TEXT("finds the same after a change as anew, and plays only what the change reaches"), [this]() {
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		// Eight minutes, with four busy bars in every 36.
		const TSharedRef<FJsonObject> Music = MusicOf(120.0, {}, LongBeats);
		TArray<FString> Busy;

		for (int32 Bar = 0; Bar < LongBeats / 4; Bar += 36)
		{
			Busy.Add(ClipOf(*FString::Printf(TEXT("busy-%d"), Bar), 4.0 * Bar, 16.0, 0.0, 0.0, FlashingAt(3.0)));
		}

		ScoreExamples::Set(Json, TEXT("ByHand"), FString());
		ScoreExamples::Set(Json, TEXT("Acts[0].Beats"), FString::FromInt(LongBeats - 16));
		ScoreExamples::Set(
			Json, TEXT("Lanes"), FString::Printf(TEXT("[%s,%s]"), *LaneOf(Strobes, TEXT("busy"), Busy), *LaneOf(Screens, TEXT("white"), {ClipOf(TEXT("white"), 400.0, 0.25, 0.0, 0.0, FullWhite), ClipOf(TEXT("later"), 700.0, 0.25, 0.0, 0.0, FullWhite)})));
		FVersions Versions(Music);
		TSharedRef<FFlashReview> Before = Looked(Versions.Next(Json));
		TestEqual(TEXT("The steps of the first"), Before->StepsPlayed(), ShowSteps::From(Before->Score()->LengthSeconds()));
		TestTrue(TEXT("Some are left out"), Before->LeftOut().Num() > 20);

		const FString Moved = ClipOf(TEXT("white"), 401.0, 0.25, 0.0, 0.0, FullWhite);
		const FString Slower = ClipOf(TEXT("busy-36"), 144.0, 16.0, 0.0, 0.0, FlashingAt(2.5));

		for (const auto& [Name, Path, Text, MostSeconds] : {TTuple<const TCHAR*, const TCHAR*, FString, double>(TEXT("Nothing"), TEXT("Lanes[1].Id"), TEXT("\"white\""), 0.0), {TEXT("A Clip that moved by a beat"), TEXT("Lanes[1].Clips[0]"), Moved, 170.0},
				 {TEXT("One that flashes slower"), TEXT("Lanes[0].Clips[1]"), Slower, 160.0}, {TEXT("One that is gone"), TEXT("Lanes[1].Clips[1]"), FString(), 170.0}, {TEXT("The first of a Lane that is gone"), TEXT("Lanes[0].Clips[0]"), FString(), 90.0},
				 {TEXT("The colours of an Act"), TEXT("Acts[0].Palette.Primary"), TEXT(R"({"R":1,"G":0,"B":0})"), 480.0}})
		{
			ScoreExamples::Set(Json, Path, Text);
			const TSharedRef<const FLoadedScore> Score = Versions.Next(Json);
			const TSharedRef<FFlashReview> After = Looked(Score, &*Before);
			TestEqual(FString::Printf(TEXT("%s: what is found"), Name), Told(*After), Told(*Looked(Score)));
			const double Seconds = After->StepsPlayed() / ShowSteps::ASecond;
			TestTrue(FString::Printf(TEXT("%s: %.1f s are played"), Name, Seconds), Seconds <= MostSeconds);
			AddInfo(FString::Printf(TEXT("%s: %.1f s are played"), Name, Seconds));
			Before = After;
		}
	});

	It(TEXT("looks over a Score of 15 minutes with 3,500 Clips while the desk goes on as fast as before"), [this]() {
		const auto [Music, Json] = ScoreExamples::Longest();
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::Load(Music, Json);
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 419.0, .bIsPlaying = true});
		Desk.AwaitForecast();

		/**
		 * The time a step of the desk takes with its frame, ms: the least of some tries, since
		 * a machine that is busy with other parts of the tests can only make one look dearer.
		 */
		const auto StepTakes = [&Desk](const int32 Tries) {
			constexpr int32 Steps = 60;
			double Least = MAX_dbl;

			for (int32 Try = 0; Try < Tries; ++Try)
			{
				const double Start = FPlatformTime::Seconds();

				for (int32 Taken = 0; Taken < Steps; ++Taken)
				{
					Desk.Advance(1.0 / 60.0);
					Desk.Frame();
				}

				Least = FMath::Min(Least, (FPlatformTime::Seconds() - Start) * 1000.0 / Steps);
			}

			return Least;
		};
		const double Alone = StepTakes(5);
		const double Start = FPlatformTime::Seconds();
		FFlashReviewer Reviewer;
		Reviewer.Follow(Score);
		const double Took = (FPlatformTime::Seconds() - Start) * 1000.0;
		const double Beside = StepTakes(5);
		TestTrue(TEXT("It is still looking"), Reviewer.IsLooking());
		TestTrue(TEXT("It names nothing until it has looked"), !Reviewer.Review().IsValid());
		Reviewer.Wait();
		Desk.SetStrobes({.Strobes = {FPerihelionStrobe()}});
		TestTrue(TEXT("The forecast is looking"), Desk.State().FlashForecast == EPerihelionFlashForecast::Looking);
		const double Foretelling = StepTakes(1);
		TestTrue(FString::Printf(TEXT("A step takes %.2f ms beside a forecast"), Foretelling), Foretelling < 3.0);
		AddInfo(
			FString::Printf(TEXT("A step takes %.2f ms alone and %.2f ms beside the look, which takes %.1f s and was asked for in %.2f ms; %d flashes are left out"), Alone, Beside, FPlatformTime::Seconds() - Start, Took, Reviewer.Review()->LeftOut().Num()));
		TestTrue(FString::Printf(TEXT("A step takes %.2f ms beside the look"), Beside), Beside < 3.0);
		TestTrue(FString::Printf(TEXT("Asking for it takes %.2f ms"), Took), Took < 1.0);
	});

	It(TEXT("looks over the Score that plays alone, and begins again with the next"), [this]() {
		const TSharedRef<FJsonObject> Music = MusicOf(120.0);
		const TSharedRef<const FLoadedScore> Busy = ScoreOf({LaneOf(Strobes, TEXT("busy"), {ClipOf(TEXT("busy"), 0.0, 24.0, 0.0, 0.0, FlashingAt(3.0))})}, Music);
		const TSharedRef<const FLoadedScore> Calm = ScoreOf({LaneOf(Screens, TEXT("calm"), {ClipOf(TEXT("calm"), 0.0, 8.0, 0.0, 0.0, FullWhite)})}, Music);
		FFlashReviewer Reviewer;
		TestFalse(TEXT("It looks at nothing at first"), Reviewer.IsLooking());
		Reviewer.Follow(Calm);
		Reviewer.Follow(Busy);
		Reviewer.Wait();
		TestTrue(TEXT("It has looked at the last"), !Reviewer.IsLooking() && Reviewer.Review()->Score() == Busy && !Reviewer.Review()->LeftOut().IsEmpty());
		const TSharedPtr<const FFlashReview> Found = Reviewer.Review();
		Reviewer.Follow(Busy);
		TestTrue(TEXT("The same Score is not looked at again"), Reviewer.Review() == Found);
		Reviewer.Follow(Calm);
		Reviewer.Wait();
		TestTrue(TEXT("The next one's answer"), Reviewer.Review()->LeftOut().IsEmpty());
		Reviewer.Follow(Busy);
		Reviewer.Await();
		Reviewer.Wait();
		const bool bStopped = Reviewer.IsLooking();
		const bool bNames = Reviewer.Review().IsValid();
		Reviewer.Follow(Busy);
		Reviewer.Wait();
		TestFalse(TEXT("While it waits it names nothing"), bNames);
		TestTrue(TEXT("One that was stopped has the same answer once it has gone on"), bStopped && Reviewer.Review() && Told(*Reviewer.Review()) == Told(*Found));
		Reviewer.Follow(nullptr);
		TestTrue(TEXT("Without a Score there is nothing"), !Reviewer.IsLooking() && !Reviewer.Review());
	});

	It(TEXT("foretells what becomes of a command's flashes among those that Clips have yet to play"), [this]() {
		const FString Calm = LaneOf(Screens, TEXT("calm"), {ClipOf(TEXT("calm"), 0.0, ScoreBeats, 0.0, 0.0, FullWhite)});
		const FString Blinking = Repeated(Screens, TEXT("white"), 0.0, 1.0, 0.25, FullWhite);
		FPerihelionStrobes Command;
		FPerihelionStrobe& Entry = Command.Strobes.AddDefaulted_GetRef();
		Entry.Parameters.Intensity = 1.0;
		Entry.Parameters.Mode = EPerihelionStrobeMode::Flash;
		Entry.Parameters.Rate = 1.5;
		Entry.Parameters.FlashSeconds = 0.05;

		for (const auto& [Name, Lane, bIsHeldBack] : {TTuple<const TCHAR*, FString, bool>(TEXT("Over a picture that stands"), Calm, false), {TEXT("Over panels that blink twice a second"), Blinking, true}})
		{
			FDesk Desk(ScoreOf({Lane}, MusicOf(120.0)));
			Desk.SetTransport({.Seconds = 2.1, .bIsPlaying = true});
			Desk.AwaitForecast();
			TestTrue(FString::Printf(TEXT("%s: the Score alone"), Name), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);
			TestTrue(FString::Printf(TEXT("%s: looking"), Name), Desk.SetStrobes(Command) == EPerihelionFlashForecast::Looking);
			Desk.AwaitForecast();
			TestTrue(FString::Printf(TEXT("%s: the forecast"), Name), Desk.State().FlashForecast == (bIsHeldBack ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack));

			for (int32 Step = 0; Step < 300; ++Step)
			{
				Desk.Advance(1.0 / 60.0);
			}

			TestEqual(FString::Printf(TEXT("%s: what the desk leaves out"), Name), Desk.State().FlashesHeldBack > 0, bIsHeldBack);
		}
	});
}

#endif
