#include "Misc/AutomationTest.h"

#include "HallSound/FileFetch.h"
#include "HallSound/ShowMeasurer.h"
#include "StandInLauncher.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How long the tracks of a list are, read before the show takes it.
 */
BEGIN_DEFINE_SPEC(FShowMeasurerSpec, "Perihelion.ShowMeasurer", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves files on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47800;

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * An ID of one digit.
 */
static FString IdOf(const TCHAR Digit)
{
	return FString::ChrN(64, Digit);
}

/**
 * The path a track's sound is asked for at.
 */
static FString PathOf(const FString& Track)
{
	return FString::Printf(TEXT("/tracks/%s/sound.wav"), *Track);
}

/**
 * What a list is measured to.
 */
static Perihelion::FShowMeasurer::FOutcome Measured(const TOptional<int32> At, const TArray<FPerihelionShowTrack>& Tracks)
{
	using namespace Perihelion;

	FShowMeasurer Measurer(At, SoundWorkers::OnTasks(), Tracks);
	TOptional<FShowMeasurer::FOutcome> Outcome;
	FStandInLauncher::Work([&Measurer, &Outcome]() {
		Outcome = Measurer.Take();

		return Outcome.IsSet();
	});

	return Outcome ? MoveTemp(*Outcome) : FShowMeasurer::FOutcome(MakeError(FString(TEXT("Nothing came."))));
}

/**
 * Expects a list to be refused by one of its places, for a reason.
 */
void TestRefused(const TOptional<int32> At, const TArray<FPerihelionShowTrack>& Tracks, const TCHAR* const Place, const TCHAR* const Why)
{
	const Perihelion::FShowMeasurer::FOutcome Outcome = Measured(At, Tracks);

	if (TestTrue(TEXT("It is refused"), Outcome.HasError()))
	{
		TestTrue(FString::Printf(TEXT("\"%s\" names %s"), *Outcome.GetError(), Place), Outcome.GetError().StartsWith(Place));
		TestTrue(FString::Printf(TEXT("\"%s\" says %s"), *Outcome.GetError(), Why), Outcome.GetError().Contains(Why));
	}
}

END_DEFINE_SPEC(FShowMeasurerSpec)

void FShowMeasurerSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A fetch that has enough hangs up, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
	});

	AfterEach([this]() {
		Launcher.Reset();
	});

	It(TEXT("ends a fetch as soon as enough has come, and hands that over"), [this]() {
		const TArray<uint8> File = FStandInLauncher::Music(60.0);
		Launcher->Serve(PathOf(IdOf(TEXT('1'))), File);
		TOptional<FileFetch::FOutcome> Outcome;
		const int32 Wanted = File.Num() / 1000;

		/**
		 * Whether a thousandth of the file is there.
		 */
		const auto IsEnough = [Wanted](const TConstArrayView<uint8> Bytes) {
			return Bytes.Num() >= Wanted;
		};
		const FileFetch::FFetch Fetch =
			FileFetch::Fetch(FileFetch::AddressOf(Port, TEXTVIEW("/tracks/"), IdOf(TEXT('1')), TEXTVIEW("/sound.wav")), {.MostBytes = File.Num(), .TimeoutSeconds = 5.0f, .IsEnough = IsEnough}, [&Outcome](FileFetch::FOutcome&& Come) {
			Outcome.Emplace(MoveTemp(Come));
		});
		FStandInLauncher::Work([&Outcome]() {
			return Outcome.IsSet();
		});

		if (TestTrue(TEXT("It is handed over"), Outcome && Outcome->HasValue()))
		{
			const TArray<uint8>& Come = Outcome->GetValue();
			AddInfo(FString::Printf(TEXT("%d of %d bytes came"), Come.Num(), File.Num()));
			TestTrue(TEXT("It is enough, and far from all"), Come.Num() >= Wanted && Come.Num() < File.Num() / 2);
			TestEqual(TEXT("It is how the file begins"), FMemory::Memcmp(Come.GetData(), File.GetData(), Come.Num()), 0);
		}
	});

	It(TEXT("reads the length of every sound and where it starts in its score, in the order of the list"), [this]() {
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("moments.score.json"));
		const FString Scored = Score->GetStringField(TEXT("Track"));
		const FString Plain = IdOf(TEXT('1'));
		Launcher->Serve(PathOf(Plain), FStandInLauncher::Tone(440.0, 0.25));
		Launcher->Serve(PathOf(Scored), FStandInLauncher::Tone(440.0, 19.5));
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *IdOf(TEXT('a'))), ScoreExamples::BytesOf(ScoreExamples::Json(TEXT("moments.music.json"))));
		Launcher->Serve(FString::Printf(TEXT("/scores/%s.json"), *IdOf(TEXT('b'))), ScoreExamples::BytesOf(Score));
		const FPerihelionShowTrack WithScore{.Track = Scored, .Music = IdOf(TEXT('a')), .Score = IdOf(TEXT('b'))};
		const FShowMeasurer::FOutcome Outcome = Measured(Port, {{.Track = Plain}, WithScore, {.Track = Plain}, WithScore});

		if (!TestTrue(TEXT("It is read"), Outcome.HasValue()))
		{
			AddInfo(Outcome.GetError());
			return;
		}

		const TArray<FTrackMeasure>& Measures = Outcome.GetValue();
		const double Upbeat = ScoreExamples::LoadPair(TEXT("moments"))->SoundStartsAt();
		TestTrue(TEXT("The score begins before its sound"), Upbeat > 0.0);

		for (int32 Place = 0; Place < 4; ++Place)
		{
			const bool bHasScore = Place % 2 == 1;
			TestEqual(FString::Printf(TEXT("How long the sound of %d is, seconds"), Place), Measures[Place].SoundSeconds, bHasScore ? 19.5 : 0.25, 1e-9);
			TestEqual(FString::Printf(TEXT("When that of %d starts, seconds"), Place), Measures[Place].StartsAt, bHasScore ? Upbeat : 0.0, 1e-9);
		}
	});

	It(TEXT("refuses a list by the first track that cannot be had, and says which and why"), [this]() {
		const TSharedRef<FJsonObject> Broken = ScoreExamples::Json(TEXT("moments.score.json"));
		const FString Scored = Broken->GetStringField(TEXT("Track"));
		ScoreExamples::Set(Broken, TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("-1"));
		const FString Plain = IdOf(TEXT('1'));
		const FString Page = IdOf(TEXT('2'));
		Launcher->Serve(PathOf(Plain), FStandInLauncher::Tone(440.0, 0.25));
		Launcher->Serve(PathOf(Scored), FStandInLauncher::Tone(440.0, 19.5));
		Launcher->Serve(PathOf(Page), {'<', 'h', 't', 'm', 'l', '>', '<', 'b', 'o', 'd', 'y', '>'});
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *IdOf(TEXT('a'))), ScoreExamples::BytesOf(ScoreExamples::Json(TEXT("moments.music.json"))));
		Launcher->Serve(FString::Printf(TEXT("/scores/%s.json"), *IdOf(TEXT('b'))), ScoreExamples::BytesOf(Broken));

		TestRefused(Port, {{.Track = Plain}, {.Track = IdOf(TEXT('3'))}, {.Track = Page}}, TEXT("Tracks[1]"), TEXT("404"));
		TestRefused(Port, {{.Track = Plain}, {.Track = Plain}, {.Track = Page}}, TEXT("Tracks[2]"), TEXT("no WAV file"));
		TestRefused(Port, {{.Track = Plain}, {.Track = Scored, .Music = IdOf(TEXT('a')), .Score = IdOf(TEXT('b'))}}, TEXT("Tracks[1]"), TEXT("Lanes[0].Clips[0].FadeInBeats"));
		TestRefused({}, {{.Track = Plain}}, TEXT("Tracks[0]"), TEXT("Nobody serves files"));
	});
}

#endif
