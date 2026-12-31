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
 * What the reader makes of a Score, for the Track that it names or another.
 */
static TValueOrError<Perihelion::FScoreDocument, Perihelion::FRefusal> Reading(const TSharedRef<FJsonObject>& Json, const FString& Track = FString())
{
	return Perihelion::ScoreReader::Read(Perihelion::ScoreExamples::BytesOf(Json), Track.IsEmpty() ? Json->GetStringField(TEXT("Track")) : Track);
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
		TestEqual(TEXT("The Lanes of the apron, the back row and the Looks"), Score.HeadLanes.Num(), 3);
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

	It(TEXT("refuses a Score over the music of another Track"), [this]() {
		const auto Read = Reading(ScoreExamples::Json(TEXT("short.score.json")), FString::ChrN(64, TEXT('a')));
		TestTrue(TEXT("Refused for its Track"), Read.HasError() && Read.GetError().Field == FString(TEXT("Track")) && Read.GetError().Message.Contains(TEXT("(same-track)")));
	});

	It(TEXT("survives every example cut off anywhere, and every field of the short one taken away or made another type"), [this]() {
		const TArray<uint8> Whole = ScoreExamples::Bytes(TEXT("short.score.json"));

		for (int32 Length = 0; Length < Whole.Num() - 2; Length += 97)
		{
			TestTrue(FString::Printf(TEXT("Cut off after %d bytes"), Length), ScoreReader::Read(TConstArrayView<uint8>(Whole).Left(Length), FString()).HasError());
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
			}
		}

		TestTrue(FString::Printf(TEXT("%d of %d changes are refused"), Refused, Paths.Num() * 5), Refused > Paths.Num() * 4);
	});
}

#endif
