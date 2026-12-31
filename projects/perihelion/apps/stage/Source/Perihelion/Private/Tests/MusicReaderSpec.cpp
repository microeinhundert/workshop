#include "Misc/AutomationTest.h"

#include "Documents/MusicReader.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the document of a Track's music is read, over the examples of the format (`packages/score/examples`).
 */
BEGIN_DEFINE_SPEC(FMusicReaderSpec, "Perihelion.MusicReader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FMusicReaderSpec)

void FMusicReaderSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads the music of every example"), [this]() {
		for (const TCHAR* const Pair : ScoreExamples::Pairs)
		{
			const auto Read = MusicReader::Read(ScoreExamples::Bytes(FString(Pair) + TEXT(".music.json")));
			TestTrue(FString::Printf(TEXT("%s: %s"), Pair, Read.HasError() ? *Read.GetError().Message : TEXT("read")), Read.HasValue());
		}
	});

	It(TEXT("has the beats fall as the anchors say, evenly between two and on after the last"), [this]() {
		const auto Read = MusicReader::Read(ScoreExamples::Bytes(TEXT("tempo-change.music.json")));

		if (!TestTrue(TEXT("It is read"), Read.HasValue()))
		{
			return;
		}

		const FMeasuredMusic& Music = Read.GetValue();
		TestEqual(TEXT("Beat 0 in the sound, s"), Music.TrackSecondsAt(0.0), -1.8, 1e-9);
		TestEqual(TEXT("Beat 16"), Music.TrackSecondsAt(16.0), 7.8, 1e-9);
		TestEqual(TEXT("Beat 32"), Music.TrackSecondsAt(32.0), 17.4, 1e-9);
		TestEqual(TEXT("Beat 46, at 140 beats a minute"), Music.TrackSecondsAt(46.0), 23.4, 1e-9);
		TestEqual(TEXT("The Show's length, s"), Music.ShowSeconds(), 32.9, 1e-9);
	});

	It(TEXT("refuses every broken variant by the path of its field and its rule"), [this]() {
		/**
		 * A change to the example that breaks it: where, what is there instead, and what the refusal says.
		 */
		struct FBreak
		{
			/**
			 * The path that is changed.
			 */
			const TCHAR* Path;

			/**
			 * What stands there, JSON; empty for nothing.
			 */
			const TCHAR* Text;

			/**
			 * The field the refusal names.
			 */
			const TCHAR* Field;

			/**
			 * What its message holds: the rule, where there is one.
			 */
			const TCHAR* Says;
		};

		const FBreak Breaks[] = {
			{TEXT("Version"), TEXT("2"), TEXT("Version"), TEXT("(version-first)")},
			{TEXT("Version"), TEXT(""), TEXT("Version"), TEXT("(version-first)")},
			{TEXT("Tempo"), TEXT("120"), TEXT("Tempo"), TEXT("(known-fields)")},
			{TEXT("Grid.tempo"), TEXT("120"), TEXT("Grid.tempo"), TEXT("(known-fields)")},
			{TEXT("LengthSeconds"), TEXT(""), TEXT("LengthSeconds"), TEXT("missing")},
			{TEXT("LengthSeconds"), TEXT("\"40\""), TEXT("LengthSeconds"), TEXT("not a number")},
			{TEXT("LengthSeconds"), TEXT("901"), TEXT("LengthSeconds"), TEXT("outside")},
			{TEXT("Track"), TEXT("\"abc\""), TEXT("Track"), TEXT("no ID")},
			{TEXT("Grid.Tempo"), TEXT("1000"), TEXT("Grid.Tempo"), TEXT("outside")},
			{TEXT("Grid.Anchors[0].Beat"), TEXT("1"), TEXT("Grid.Anchors[0].Beat"), TEXT("(anchors-in-order)")},
			{TEXT("Grid.Anchors[1].Beat"), TEXT("0"), TEXT("Grid.Anchors[1].Beat"), TEXT("(anchors-in-order)")},
			{TEXT("Grid.Anchors[1].Seconds"), TEXT("0"), TEXT("Grid.Anchors[1].Seconds"), TEXT("(grid-tempo)")},
			{TEXT("Grid.Anchors[0].Seconds"), TEXT("-3"), TEXT("Grid.Anchors[0].Seconds"), TEXT("(sound-start)")},
			{TEXT("Onsets[0].Kind"), TEXT("\"kick\""), TEXT("Onsets[0].Kind"), TEXT("not one of")},
			{TEXT("Onsets[1].Seconds"), TEXT("2"), TEXT("Onsets[1].Seconds"), TEXT("(onsets-in-order)")},
			{TEXT("Onsets[5].Seconds"), TEXT("41"), TEXT("Onsets[5].Seconds"), TEXT("(onsets-in-order)")},
			{TEXT("Onsets[0].Strength"), TEXT("1.5"), TEXT("Onsets[0].Strength"), TEXT("outside")},
			{TEXT("Energy[1]"), TEXT("-0.1"), TEXT("Energy[1]"), TEXT("outside")},
		};

		for (const FBreak& Break : Breaks)
		{
			const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("moments.music.json"));
			ScoreExamples::Set(Json, Break.Path, Break.Text);
			const auto Read = MusicReader::Read(ScoreExamples::BytesOf(Json));

			if (TestTrue(FString::Printf(TEXT("%s of %s is refused"), Break.Path, Break.Text), Read.HasError()))
			{
				TestEqual(FString::Printf(TEXT("%s of %s, at"), Break.Path, Break.Text), Read.GetError().Field.Get(FString()), FString(Break.Field));
				TestTrue(FString::Printf(TEXT("%s says %s"), *Read.GetError().Message, Break.Says), Read.GetError().Message.Contains(Break.Says));
			}
		}
	});

	It(TEXT("refuses more values of the energy than four a second"), [this]() {
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("moments.music.json"));
		TArray<TSharedPtr<FJsonValue>> Energy;
		Energy.Init(MakeShared<FJsonValueNumber>(0.5), 200);
		Json->SetArrayField(TEXT("Energy"), Energy);
		const auto Read = MusicReader::Read(ScoreExamples::BytesOf(Json));
		TestTrue(TEXT("Refused"), Read.HasError() && Read.GetError().Message.Contains(TEXT("(slow-energy)")));
	});
}

#endif
