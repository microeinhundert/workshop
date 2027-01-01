#include "Misc/AutomationTest.h"

#include "Documents/ScoreReader.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the document of a Score is read, over the examples of the format
 * (`packages/score/examples`): taken whole, or refused whole by the path of a field.
 */
BEGIN_DEFINE_SPEC(FScoreReaderSpec, "Perihelion.ScoreReader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The music of a Track at one tempo, beats a minute: that of the short example where none is given.
 */
static Perihelion::FMeasuredMusic MusicOf(const FString& Track, const double Tempo = 120.0)
{
	return Perihelion::FMeasuredMusic({.Track = Track, .LengthSeconds = 16.0, .Anchors = {{.Beat = 0.0, .Seconds = 0.0}}, .Tempo = Tempo, .Energy = {0.5, 0.5}});
}

/**
 * What the reader makes of a Score, for the Track that it names or another.
 */
static TValueOrError<Perihelion::FScoreDocument, Perihelion::FRefusal> Reading(const TSharedRef<FJsonObject>& Json, const FString& Track = FString())
{
	return Perihelion::ScoreReader::Read(Perihelion::ScoreExamples::BytesOf(Json), MusicOf(Track.IsEmpty() ? Json->GetStringField(TEXT("Track")) : Track));
}

/**
 * Tests that the short example with a value changed is refused at a field, with a message that holds some words.
 */
void TestBreaks(const TCHAR* const Path, const TCHAR* const Text, const TCHAR* const Field, const TCHAR* const Says)
{
	const TSharedRef<FJsonObject> Json = Perihelion::ScoreExamples::Json(TEXT("short.score.json"));
	Perihelion::ScoreExamples::Set(Json, Path, Text);
	const auto Read = Reading(Json);

	if (TestTrue(FString::Printf(TEXT("%s of %s is refused"), Path, Text), Read.HasError()))
	{
		TestEqual(FString::Printf(TEXT("%s of %s, at"), Path, Text), Read.GetError().Field.Get(FString()), FString(Field));
		TestTrue(FString::Printf(TEXT("%s says %s"), *Read.GetError().Message, Says), Read.GetError().Message.Contains(Says));
	}
}

END_DEFINE_SPEC(FScoreReaderSpec)

void FScoreReaderSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads every example, with its Acts and the Lanes that play heads"), [this]() {
		for (const TCHAR* const Pair : ScoreExamples::Pairs)
		{
			const auto Read = Reading(ScoreExamples::Json(FString(Pair) + TEXT(".score.json")));
			TestTrue(FString::Printf(TEXT("%s: %s"), Pair, Read.HasError() ? *Read.GetError().Message : TEXT("read")), Read.HasValue());
		}

		const auto Read = Reading(ScoreExamples::Json(TEXT("short.score.json")));

		if (!Read.HasValue())
		{
			return;
		}

		const FScoreDocument& Score = Read.GetValue();
		TestEqual(TEXT("Its Acts"), Score.Acts.Num(), 2);
		TestTrue(TEXT("The chorus is cheered"), Score.Acts[1].bIsCheered);
		TestEqual(TEXT("The chorus' ride of the wall"), Score.Acts[1].WallRide, 0.5);
		TestEqual(TEXT("The verse's ride of the audience"), Score.Acts[0].AudienceRide, 0.5);
		TestTrue(TEXT("The chorus opens with flames, the verse does not"), Score.Acts[1].FlamePhrases == TArray<int32>{0} && Score.Acts[0].FlamePhrases.IsEmpty());
		TestEqual(TEXT("The chorus' palette comes in on its beat"), Score.Palettes[1].Beat, 16.0);
		TestEqual(TEXT("The Lanes of the apron, the back row and the Looks"), Score.Heads.Num(), 3);
	});

	It(TEXT("refuses another version for that alone, whatever else is wrong"), [this]() {
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		ScoreExamples::Set(Json, TEXT("Version"), TEXT("2"));
		ScoreExamples::Set(Json, TEXT("Lanes"), TEXT("true"));
		const auto Read = Reading(Json);
		TestTrue(TEXT("Refused for its version"), Read.HasError() && Read.GetError().Field == FString(TEXT("Version")) && Read.GetError().Message.Contains(TEXT("(version-first)")));
	});

	It(TEXT("refuses a field that is unknown, missing, of another type or outside its range"), [this]() {
		TestBreaks(TEXT("Loops"), TEXT("true"), TEXT("Loops"), TEXT("(known-fields)"));
		TestBreaks(TEXT("Lanes[0].Clips[0].Fade"), TEXT("1"), TEXT("Lanes[0].Clips[0].Fade"), TEXT("(known-fields)"));
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmr"), TEXT("{\"Values\":[1]}"), TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmr"), TEXT("(known-fields)"));
		TestBreaks(TEXT("Lanes[0].Clips[0].StartBeat"), TEXT(""), TEXT("Lanes[0].Clips[0].StartBeat"), TEXT("missing"));
		TestBreaks(TEXT("Acts[0].Energy"), TEXT("\"loud\""), TEXT("Acts[0].Energy"), TEXT("not a number"));
		TestBreaks(TEXT("Acts[1].Energy"), TEXT("1.5"), TEXT("Acts[1].Energy"), TEXT("outside"));
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmer.Values[0]"), TEXT("1.5"), TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmer.Values[0]"), TEXT("outside"));
		TestBreaks(TEXT("Lanes[1].Kind"), TEXT("\"fixtures\""), TEXT("Lanes[1].Kind"), TEXT("not one of"));
	});

	It(TEXT("refuses Clips that overlap, leave their Show or fade longer than they last"), [this]() {
		TestBreaks(TEXT("Lanes[0].Clips[1].StartBeat"), TEXT("15"), TEXT("Lanes[0].Clips[1].StartBeat"), TEXT("(clips-in-order)"));
		TestBreaks(TEXT("Lanes[0].Clips[1].LengthBeats"), TEXT("17"), TEXT("Lanes[0].Clips[1].LengthBeats"), TEXT("(clip-in-show)"));
		TestBreaks(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("17"), TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("(fades-in-clip)"));
	});

	It(TEXT("refuses a name that nothing it brings has, and one it brings twice"), [this]() {
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Color.Values[0].Preset"), TEXT("\"Snow\""), TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Color.Values[0].Preset"), TEXT("(known-names)"));
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[1].Position"), TEXT("\"Roof\""), TEXT("Lanes[0].Clips[0].Entries[1].Position"), TEXT("(known-names)"));
		TestBreaks(TEXT("Lanes[9].Clips[0].Look"), TEXT("\"Question\""), TEXT("Lanes[9].Clips[0].Look"), TEXT("(known-names)"));
		TestBreaks(TEXT("Lanes[8].Clips[0].Entries[0].Preset"), TEXT("\"Squares\""), TEXT("Lanes[8].Clips[0].Entries[0].Preset"), TEXT("(known-names)"));
		TestBreaks(TEXT("Lanes[8].Clips[1].Entries[0].Layers[0].Drawing"), TEXT("\"Moon\""), TEXT("Lanes[8].Clips[1].Entries[0].Layers[0].Drawing"), TEXT("(known-names)"));
		TestBreaks(TEXT("ColourPresets[1]"), TEXT("{\"Name\":\"ice\",\"Color\":{\"R\":1,\"G\":1,\"B\":1}}"), TEXT("ColourPresets[1].Name"), TEXT("(one-name-once)"));
	});

	It(TEXT("refuses the other rules of the format where they are broken"), [this]() {
		TestBreaks(TEXT("Acts[0].Drop.Beat"), TEXT("16"), TEXT("Acts[0].Drop.Beat"), TEXT("(drop-in-phrase)"));
		TestBreaks(TEXT("Acts[0].Drop.Lift"), TEXT("0.7"), TEXT("Acts[0].Drop.Lift"), TEXT("(drop-lift)"));
		TestBreaks(TEXT("Acts[1].Id"), TEXT("\"verse\""), TEXT("Acts[1].Id"), TEXT("(one-act-id)"));
		TestBreaks(TEXT("Lanes[1].Id"), TEXT("\"apron\""), TEXT("Lanes[1].Id"), TEXT("(one-lane-id)"));
		TestBreaks(TEXT("Lanes[0].Clips[1].Id"), TEXT("\"apron-wash\""), TEXT("Lanes[0].Clips[1].Id"), TEXT("(one-clip-id)"));
		TestBreaks(TEXT("Lanes[1].Clips[0].Entries[0].Group.Group"), TEXT("\"Apron\""), TEXT("Lanes[1].Clips[0].Entries[0].Group"), TEXT("(lane-group)"));
		TestBreaks(TEXT("Lanes[8].Clips[0].Entries[0].Surfaces"), TEXT("\"Wings\""), TEXT("Lanes[8].Clips[0].Entries[0].Surfaces"), TEXT("(lane-group)"));
		TestBreaks(TEXT("Lanes[4].Gap"), TEXT("2"), TEXT("Lanes[4].Bank"), TEXT("(laser-lane)"));
		TestBreaks(TEXT("Lanes[1].KeptEmpty[0].LengthBeats"), TEXT("9"), TEXT("Lanes[1].KeptEmpty[0]"), TEXT("(kept-empty-in-order)"));
		TestBreaks(TEXT("Positions[0].Entries[0].Parameters.Dimmer"), TEXT("{\"Values\":[1]}"), TEXT("Positions[0].Entries[0].Parameters.Dimmer"), TEXT("(position-is-still)"));
		TestBreaks(TEXT("ByHand.Changed.ColourPresets[0]"), TEXT("\"Snow\""), TEXT("ByHand.Changed.ColourPresets[0]"), TEXT("(changed-names-are-there)"));
		TestBreaks(TEXT("Lanes[1].Clips[0].Entries[0].Parameters.Dimmer.Phaser.Beats"), TEXT("70000"), TEXT("Lanes[1].Clips[0].Entries[0].Parameters.Dimmer.Phaser.Beats"), TEXT("small-numbers"));
	});

	It(TEXT("refuses what only the rig can tell: a head past its group, a selection that picks none, a drawing that is none"), [this]() {
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[2].Index.Index"), TEXT("55"), TEXT("Lanes[0].Clips[0].Entries[2].Index"), TEXT("55"));
		TestBreaks(TEXT("Lanes[0].Clips[0].Entries[1].Index"), TEXT("55"), TEXT("Lanes[0].Clips[0].Entries[1].Index"), TEXT("55"));
		TestBreaks(TEXT("Lanes[0].Clips[1].Entries[0].Selection.Offset"), TEXT("60"), TEXT("Lanes[0].Clips[1].Entries[0].Selection.Offset"), TEXT("55"));
		TestBreaks(TEXT("Drawings[0].Svg"), TEXT("\"<svg\""), TEXT("Drawings[0].Svg"), TEXT(""));
	});

	It(TEXT("refuses pictures of several Clips that are too many together on a panel, those of a Look and of a crossing with them"), [this]() {
		using ScoreExamples::ClipOf;
		using ScoreExamples::LaneOf;

		/**
		 * The entries of one picture for some panels: four layers, each drawn so many times a texel by its echoes.
		 */
		const auto Drawing = [](const TCHAR* const Surfaces, const int32 Echoes) {
			TArray<FString> Layers;

			for (const TCHAR* const Name : {TEXT("Back"), TEXT("Middle"), TEXT("Front"), TEXT("Top")})
			{
				Layers.Add(FString::Printf(TEXT(R"({"Name":"%s","Generator":"Gradient","Effects":[{"Kind":"Echo","Count":{"Values":[%d]}}]})"), Name, Echoes));
			}

			return FString::Printf(TEXT(R"([{"Surfaces":"%s","Layers":[%s]}])"), Surfaces, *FString::Join(Layers, TEXT(",")));
		};

		/**
		 * Why the short example with these Lanes alone and a Look of
		 * 16 pictures on the wall is refused; empty where it is taken.
		 */
		const auto RefusalOf = [&Drawing](const TArray<FString>& Lanes) {
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
			ScoreExamples::Set(Json, TEXT("ByHand"), FString());
			ScoreExamples::Set(Json, TEXT("Lanes"), TEXT("[") + FString::Join(Lanes, TEXT(",")) + TEXT("]"));
			ScoreExamples::Set(Json, TEXT("Looks"), FString::Printf(TEXT(R"([{"Name":"Dear","bIsChangedByHand":false,"Screens":%s}])"), *Drawing(TEXT("Wall"), 4)));
			const auto Read = Reading(Json);

			return Read.HasError() ? Read.GetError().Field.Get(FString()) + TEXT(": ") + Read.GetError().Message : FString();
		};

		/**
		 * A Clip of 16 pictures for some panels.
		 */
		const auto Dear = [&Drawing](const TCHAR* const Id, const TCHAR* const Surfaces, const double Start, const double FadeIn) {
			return ClipOf(Id, Start, 8.0, FadeIn, 0.0, FString(TEXT("\"Crossing\":\"Cross\",\"Entries\":")) + Drawing(Surfaces, 4));
		};
		const FString All = TEXT(R"("Screens","Surfaces":"All")");
		const FString Wall = TEXT(R"("Screens","Surfaces":"Wall")");
		const FString Wings = TEXT(R"("Screens","Surfaces":"Wings")");

		TestEqual(TEXT("One is taken"), RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 4.0)})}), FString());
		TestEqual(TEXT("Two on other panels"), RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 4.0)}), LaneOf(Wings, TEXT("two"), {Dear(TEXT("b"), TEXT("Wings"), 0.0, 4.0)})}), FString());
		TestEqual(TEXT("Two one after the other"), RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 4.0)}), LaneOf(Wall, TEXT("two"), {Dear(TEXT("b"), TEXT("Wall"), 8.0, 4.0)})}), FString());
		// 1.1 + 2.2 is a little more than 3.3, so for that little the first does not quite cover the second.
		TestEqual(TEXT("One that begins on the beat another has come in on, which covers it"), RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 3.3, 0.0)}), LaneOf(Wall, TEXT("two"), {Dear(TEXT("b"), TEXT("Wall"), 1.1, 2.2)})}), FString());
		TestEqual(TEXT("One that covers the other whole"), RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 0.0)}), LaneOf(Wall, TEXT("two"), {Dear(TEXT("b"), TEXT("Wall"), 0.0, 0.0)})}), FString());

		const FString Together = RefusalOf({LaneOf(All, TEXT("one"), {Dear(TEXT("a"), TEXT("All"), 0.0, 0.0)}), LaneOf(Wall, TEXT("two"), {Dear(TEXT("b"), TEXT("Wall"), 6.0, 4.0)})});
		TestTrue(Together, Together.StartsWith(TEXT("Lanes[1].Clips[0]: ")) && Together.Contains(TEXT("draws 32 pictures a texel together with Lanes[0].Clips[0] on a panel from beat 6 on")) && Together.Contains(TEXT("24 at most")) &&
							   Together.Contains(TEXT("(picture-budget)")));
		const FString Crossing = RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 0.0), Dear(TEXT("b"), TEXT("Wall"), 8.0, 4.0)})});
		TestTrue(Crossing, Crossing.StartsWith(TEXT("Lanes[0].Clips[1]: ")) && Crossing.Contains(TEXT("(picture-budget)")));
		const FString Look =
			RefusalOf({LaneOf(Wall, TEXT("one"), {Dear(TEXT("a"), TEXT("Wall"), 0.0, 0.0)}), LaneOf(TEXT("\"Strobes\""), TEXT("none"), {}), LaneOf(TEXT("\"Looks\""), TEXT("looks"), {ClipOf(TEXT("b"), 4.0, 8.0, 2.0, 0.0, TEXT("\"Look\":\"Dear\""))})});
		TestTrue(Look, Look.StartsWith(TEXT("Lanes[2].Clips[0]: ")) && Look.Contains(TEXT("(picture-budget)")));
		// One Clip that is too dear in itself is refused as a command is.
		const FString Alone = RefusalOf({LaneOf(Wall, TEXT("one"), {ClipOf(TEXT("a"), 0.0, 8.0, 0.0, 0.0, FString(TEXT("\"Crossing\":\"Cut\",\"Entries\":")) + Drawing(TEXT("Wall"), 8))})});
		TestTrue(Alone, Alone.StartsWith(TEXT("Lanes[0].Clips[0].Entries[0]")) && Alone.Contains(TEXT("24")));
	});

	It(TEXT("refuses a shot that lasts longer than its device can run, in seconds of the music"), [this]() {
		TestBreaks(TEXT("Lanes[10].Clips[0].LengthBeats"), TEXT("2.1"), TEXT("Lanes[10].Clips[0].LengthBeats"), TEXT("has the Flames run for 1.05 s at the tempo of the music, and they can for 1 s at most (stage-refuses)"));

		// A minute of two seconds to the bar, in which each device can run for as long as it can and no longer.
		for (const auto& [Lane, Beats] : {TTuple<int32, double>{12, 90.0}, {13, 60.0}, {14, 30.0}})
		{
			const FString Path = FString::Printf(TEXT("Lanes[%d].Clips[0].LengthBeats"), Lane);
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
			ScoreExamples::Set(Json, TEXT("Acts[1].Beats"), TEXT("160"));
			ScoreExamples::Set(Json, Path, FString::SanitizeFloat(Beats));
			const auto Longest = Reading(Json);
			TestTrue(FString::Printf(TEXT("%s of %g is taken: %s"), *Path, Beats, Longest.HasError() ? *Longest.GetError().Message : TEXT("yes")), Longest.HasValue());
			ScoreExamples::Set(Json, Path, FString::SanitizeFloat(Beats + 0.5));
			const auto Longer = Reading(Json);
			TestTrue(FString::Printf(TEXT("%s of %g is refused"), *Path, Beats + 0.5), Longer.HasError() && Longer.GetError().Field == Path && Longer.GetError().Message.Contains(TEXT("(stage-refuses)")));
		}
	});

	It(TEXT("refuses shots that leave their device no rest: Clips that touch count as one, and a smoke machine heats up in between"), [this]() {
		/**
		 * A Lane of an effect with two Clips.
		 */
		const auto Twice = [](const TCHAR* const Kind, const TCHAR* const First, const TCHAR* const Second) {
			return FString::Printf(TEXT(R"({"Kind":"%s","Id":"effect","Clips":[{"Id":"one","bIsChangedByHand":false,%s},{"Id":"two","bIsChangedByHand":false,%s}]})"), Kind, First, Second);
		};

		/**
		 * Why a Score of 160 beats, two to the second, is refused for a Lane; empty where it is not.
		 */
		const auto RefusalOf = [](const FString& Lane) {
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
			ScoreExamples::Set(Json, TEXT("Acts[1].Beats"), TEXT("160"));
			ScoreExamples::Set(Json, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *Lane));
			const auto Read = Reading(Json);

			return Read.HasError() ? Read.GetError().Field.Get(FString()) + TEXT(": ") + Read.GetError().Message : FString();
		};

		const FString Burning = RefusalOf(Twice(TEXT("Flames"), TEXT(R"("StartBeat":4,"LengthBeats":1.5)"), TEXT(R"("StartBeat":5.5,"LengthBeats":1)")));
		TestTrue(Burning, Burning.StartsWith(TEXT("Lanes[0].Clips[1].LengthBeats: ")) && Burning.Contains(TEXT("run for 1.25 s, with the Clips it follows on from,")) && Burning.Contains(TEXT("(stage-refuses)")));
		TestEqual(TEXT("Flames that go out in between"), RefusalOf(Twice(TEXT("Flames"), TEXT(R"("StartBeat":4,"LengthBeats":1.5)"), TEXT(R"("StartBeat":6,"LengthBeats":1)"))), FString());
		TestEqual(TEXT("Other jets"), RefusalOf(Twice(TEXT("Jets"), TEXT(R"("StartBeat":0,"LengthBeats":60,"JetMask":3)"), TEXT(R"("StartBeat":60,"LengthBeats":60,"JetMask":12)"))), FString());
		const FString Blasting = RefusalOf(Twice(TEXT("Jets"), TEXT(R"("StartBeat":0,"LengthBeats":60,"JetMask":3)"), TEXT(R"("StartBeat":60,"LengthBeats":60,"JetMask":6)")));
		TestTrue(Blasting, Blasting.Contains(TEXT("run for 60 s")));
		TestEqual(TEXT("No jet"), RefusalOf(Twice(TEXT("Jets"), TEXT(R"("StartBeat":0,"LengthBeats":120,"JetMask":0)"), TEXT(R"("StartBeat":120,"LengthBeats":8,"JetMask":1)"))), FString());

		for (const TCHAR* const Smoke : {TEXT("SmokeColumns"), TEXT("SmokeBed")})
		{
			const FString Cold = RefusalOf(Twice(Smoke, TEXT(R"("StartBeat":0,"LengthBeats":8)"), TEXT(R"("StartBeat":127,"LengthBeats":8)")));
			TestTrue(Cold, Cold.StartsWith(TEXT("Lanes[0].Clips[1].StartBeat: ")) && Cold.Contains(TEXT("again 59.5 s after they stopped, and they need 60 s to heat up (stage-refuses)")));
			TestEqual(TEXT("A minute after"), RefusalOf(Twice(Smoke, TEXT(R"("StartBeat":0,"LengthBeats":8)"), TEXT(R"("StartBeat":128,"LengthBeats":8)"))), FString());
		}
	});

	It(TEXT("refuses a Score over the music of another Track"), [this]() {
		const auto Read = Reading(ScoreExamples::Json(TEXT("short.score.json")), FString::ChrN(64, TEXT('a')));
		TestTrue(TEXT("Refused for its Track"), Read.HasError() && Read.GetError().Field == FString(TEXT("Track")) && Read.GetError().Message.Contains(TEXT("(same-track)")));
	});

	Describe(TEXT("The next version of a Score"), [this]() {
		/**
		 * What the Clips have made ready on each part of the rig.
		 */
		const auto SetsIn = [](const FScoreDocument& Score) {
			TArray<const void*> Sets;

			/**
			 * Adds what the Clips of some Lanes set.
			 */
			const auto Add = [&Sets](const auto& Lanes) {
				for (const auto& Lane : Lanes)
				{
					for (const auto& Clip : Lane)
					{
						Sets.Add(Clip.Sets.Get());
					}
				}
			};
			Add(Score.Heads);
			Add(Score.Lasers);
			Add(Score.Strobes);
			Add(Score.PixelTubes);
			Add(Score.Trusses);
			Add(Score.Screens);

			return Sets;
		};

		/**
		 * How much of what the Clips of the short example set on a part of
		 * the rig is taken over as it is once a value of it is changed.
		 */
		const auto TakenOver = [this, SetsIn](const TCHAR* const Path, const TCHAR* const Text) {
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
			const FMeasuredMusic Music = MusicOf(Json->GetStringField(TEXT("Track")));
			ScoreReader::FKept Kept;
			const auto Before = ScoreReader::Read(ScoreExamples::BytesOf(Json), Music, Kept);
			ScoreExamples::Set(Json, Path, Text);
			const auto After = ScoreReader::Read(ScoreExamples::BytesOf(Json), Music, Kept);

			if (!TestTrue(FString::Printf(TEXT("%s of %s is taken"), Path, Text), Before.HasValue() && After.HasValue()))
			{
				return 0;
			}

			const TArray<const void*> Old = SetsIn(Before.GetValue());
			int32 Same = 0;

			for (const void* const Set : SetsIn(After.GetValue()))
			{
				Same += Old.Contains(Set) ? 1 : 0;
			}

			return Same;
		};

		It(TEXT("takes over every Clip that is written as it was, and makes the changed one ready"), [this, TakenOver]() {
			// Three Clips of heads, two of lasers, one each of Strobes, Pixel lines,
			// rails and flown battens, two of the Screens, and two of a Look that sets heads, rails and Screens.
			TestEqual(TEXT("With nothing changed"), TakenOver(TEXT("Lanes[0].Clips[0].StartBeat"), TEXT("0")), 17);
			TestEqual(TEXT("With one Clip changed"), TakenOver(TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmer.Values[0]"), TEXT("0.7")), 16);
			TestEqual(TEXT("With a Clip of the rails changed"), TakenOver(TEXT("Lanes[2].Clips[0].Entries[0].Parameters.Height.Height"), TEXT("8")), 16);
			TestEqual(TEXT("With a Clip of the Screens changed"), TakenOver(TEXT("Lanes[8].Clips[1].Entries[0].Layers[1].Level"), TEXT("{\"Values\":[0.4]}")), 16);
			TestEqual(TEXT("With one Clip taken away"), TakenOver(TEXT("Lanes[0].Clips[1]"), TEXT("")), 16);
			TestEqual(TEXT("With an Act changed"), TakenOver(TEXT("Acts[0].Energy"), TEXT("0.3")), 17);
		});

		It(TEXT("makes every Clip ready again where a preset, a stored position or a drawing has changed"), [this, TakenOver]() {
			TestEqual(TEXT("A colour"), TakenOver(TEXT("ColourPresets[0].Color.R"), TEXT("0.123")), 0);
			TestEqual(TEXT("A position"), TakenOver(TEXT("Positions[0].Entries[0].Parameters.Pan"), TEXT("{\"Values\":[12]}")), 0);
			TestEqual(TEXT("A screen preset"), TakenOver(TEXT("ScreenPresets[0].Layers[0].Level"), TEXT("{\"Values\":[0.4]}")), 0);
			TestEqual(TEXT("A drawing"), TakenOver(TEXT("Drawings[0].Svg"), TEXT("\"<svg viewBox=\\\"0 0 2 2\\\"><path d=\\\"M0 0h1v1h-1z\\\"/></svg>\"")), 0);
		});

		It(TEXT("is refused for a Clip that is right in itself and wrong where it stands now"), [this]() {
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
			const FString Track = Json->GetStringField(TEXT("Track"));
			const FMeasuredMusic Music = MusicOf(Track);
			ScoreReader::FKept Kept;
			TestTrue(TEXT("The first is taken"), ScoreReader::Read(ScoreExamples::BytesOf(Json), Music, Kept).HasValue());

			// The flames' two beats last a second at 120 beats a minute, and the units burn for no longer.
			const auto Slower = ScoreReader::Read(ScoreExamples::BytesOf(Json), MusicOf(Track, 100.0), Kept);
			TestTrue(TEXT("Its music plays slower"), Slower.HasError() && Slower.GetError().Message.Contains(TEXT("(stage-refuses)")));

			const TSharedRef<FJsonObject> Moved = ScoreExamples::Json(TEXT("short.score.json"));
			ScoreExamples::Set(Moved, TEXT("Lanes[1].Group"), TEXT("\"Apron\""));
			ScoreExamples::Set(Moved, TEXT("Lanes[0].Group"), TEXT("\"BackRow\""));
			const auto InAnother = ScoreReader::Read(ScoreExamples::BytesOf(Moved), Music, Kept);
			TestTrue(TEXT("Its Lane plays another group"), InAnother.HasError() && InAnother.GetError().Message.Contains(TEXT("(lane-group)")));

			const TSharedRef<FJsonObject> Twice = ScoreExamples::Json(TEXT("short.score.json"));
			const TArray<TSharedPtr<FJsonValue>>& Lanes = Twice->GetArrayField(TEXT("Lanes"));
			const TSharedPtr<FJsonObject> Apron = Lanes[0]->AsObject();
			TArray<TSharedPtr<FJsonValue>> Clips = Apron->GetArrayField(TEXT("Clips"));
			Clips[1] = Clips[0];
			Apron->SetArrayField(TEXT("Clips"), Clips);
			const auto Doubled = ScoreReader::Read(ScoreExamples::BytesOf(Twice), Music, Kept);
			TestTrue(TEXT("It stands there twice"), Doubled.HasError() && Doubled.GetError().Message == Reading(Twice).GetError().Message);
		});
	});

	It(TEXT("survives every example cut off anywhere, and every field of the short one taken away or made another type"), [this]() {
		const TArray<uint8> Whole = ScoreExamples::Bytes(TEXT("short.score.json"));

		for (int32 Length = 0; Length < Whole.Num() - 2; Length += 97)
		{
			TestTrue(FString::Printf(TEXT("Cut off after %d bytes"), Length), ScoreReader::Read(TConstArrayView<uint8>(Whole).Left(Length), MusicOf(FString())).HasError());
		}

		/**
		 * The paths of all there is in a value.
		 */
		TFunction<void(const FJsonValue&, const FString&, TArray<FString>&)> Walk = [&Walk](const FJsonValue& Value, const FString& Path, TArray<FString>& Paths) {
			if (!Path.IsEmpty())
			{
				Paths.Add(Path);
			}

			if (Value.Type == EJson::Object)
			{
				for (const auto& Entry : Value.AsObject()->Values)
				{
					Walk(*Entry.Value, Path.IsEmpty() ? FString(*Entry.Key) : Path + TEXT(".") + FString(*Entry.Key), Paths);
				}
			}
			else if (Value.Type == EJson::Array)
			{
				for (int32 Index = 0; Index < Value.AsArray().Num(); ++Index)
				{
					Walk(*Value.AsArray()[Index], FString::Printf(TEXT("%s[%d]"), *Path, Index), Paths);
				}
			}
		};
		TArray<FString> Paths;
		Walk(FJsonValueObject(ScoreExamples::Json(TEXT("short.score.json"))), FString(), Paths);
		const FString Track = ScoreExamples::Json(TEXT("short.score.json"))->GetStringField(TEXT("Track"));
		const FMeasuredMusic Music = MusicOf(Track);
		ScoreReader::FKept Unbroken;
		TestTrue(TEXT("Unbroken it is taken"), ScoreReader::Read(Whole, Music, Unbroken).HasValue());
		int32 Refused = 0;

		for (const FString& Path : Paths)
		{
			for (const TCHAR* const Text : {TEXT("true"), TEXT("-1"), TEXT("\"x\""), TEXT("[]"), TEXT("{\"X\":1}")})
			{
				const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
				ScoreExamples::Set(Json, Path, Text);
				const auto Read = Reading(Json, Track);
				Refused += Read.HasError() ? 1 : 0;

				if (Read.HasError() && Read.GetError().Message.IsEmpty())
				{
					AddError(FString::Printf(TEXT("%s of %s is refused without a word"), *Path, Text));
				}

				ScoreReader::FKept Kept = Unbroken;
				const auto Changed = ScoreReader::Read(ScoreExamples::BytesOf(Json), Music, Kept);

				if (Changed.HasError() != Read.HasError() || (Read.HasError() && Changed.GetError().Message != Read.GetError().Message))
				{
					AddError(FString::Printf(TEXT("%s of %s ends otherwise as a change of the example than by itself: %s"), *Path, Text, Changed.HasError() ? *Changed.GetError().Message : TEXT("taken")));
				}

				if (Read.HasError() && Kept != Unbroken)
				{
					AddError(FString::Printf(TEXT("%s of %s is refused and yet takes the place of what was taken"), *Path, Text));
				}
			}
		}

		TestTrue(FString::Printf(TEXT("%d of %d changes are refused"), Refused, Paths.Num() * 5), Refused > Paths.Num() * 4);
	});
}

#endif
