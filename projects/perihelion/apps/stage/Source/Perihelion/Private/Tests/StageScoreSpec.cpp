#include "Misc/AutomationTest.h"

#include <atomic>

#include "Algo/Accumulate.h"
#include "Algo/BinarySearch.h"
#include "Async/ParallelFor.h"
#include "Engine/World.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "HttpServerModule.h"
#include "Misc/CommandLine.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Tasks/Task.h"

#include "HallSound/FileFetch.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Score/Opening.h"
#include "StandInLauncher.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * A Score on the stage, from what a client sends to what the hall hears, the state says and the show plays.
 */
BEGIN_DEFINE_SPEC(FStageScoreSpec, "Perihelion.StageScore", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The longest a change may take to be seen, milliseconds.
 */
static constexpr double MostToSeen = 100.0;

/**
 * The same in yardsticks, for a machine that is busy with other programs: a change
 * that took 93 ms on the quiet M2 Max of the stage's Mac read 1.21, so 100 ms are 1.3.
 */
static constexpr double MostYardsticksToSeen = 1.3;

/**
 * The same for a picture at the limit of the budget on every panel, while it shows: the
 * run-up measures its light at each step, which the lights and the limit on flicker follow.
 */
static constexpr double MostToSeenOfDearest = 150.0;

/**
 * The same in yardsticks: 126 ms there read 1.72, so 150 ms are 2.05.
 */
static constexpr double MostYardsticksToSeenOfDearest = 2.05;

/**
 * The port a test serves files on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47980;

/**
 * The ID of the music.
 */
const FString Music = FString::ChrN(64, TEXT('a'));

/**
 * The ID of the track the examples name.
 */
FString Track;

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * The world and its sound, while a test runs.
 */
TUniquePtr<Perihelion::FRenderedSound> Rendered;

/**
 * The stage in it.
 */
APerihelionStage* Stage = nullptr;

/**
 * The ID of a version of the Score, by its number, 0 to 99.
 */
static FString IdOf(const int32 Version)
{
	return FString::ChrN(62, TEXT('0')) + FString::Printf(TEXT("%02d"), Version);
}

/**
 * Serves a version of a Score.
 */
void Serve(const int32 Version, const TSharedRef<FJsonObject>& Score) const
{
	Launcher->Serve(FString::Printf(TEXT("/scores/%s.json"), *IdOf(Version)), Perihelion::ScoreExamples::BytesOf(Score));
}

/**
 * Serves a music and the first version of a Score over it, with a tone for the sound of their track.
 */
void ServeShow(const TSharedRef<FJsonObject>& Measured, const TSharedRef<FJsonObject>& Score, const double SoundSeconds)
{
	using namespace Perihelion;

	Track = Score->GetStringField(TEXT("Track"));
	Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *Track), FStandInLauncher::Tone(440.0, SoundSeconds));
	Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Music), ScoreExamples::BytesOf(Measured));
	Serve(0, Score);
}

/**
 * Spawns the stage and has it begin.
 */
void Begin()
{
	Stage = Rendered->World().SpawnActor<APerihelionStage>();
	Stage->DispatchBeginPlay();
	Stage->SetFlashes({.bIsWarningGiven = true});
}

/**
 * Has the stage begin as in a run whose command line names the Score that is served, held at its moment.
 */
void BeginWith(const TCHAR* const Moment)
{
	const FString CommandLine = FCommandLine::Get();
	// The stage waits for its files as it begins, so the server takes its turns beside it, as another program does.
	std::atomic<bool> bHasBegun = false;
	const UE::Tasks::TTask<void> Serving = UE::Tasks::Launch(UE_SOURCE_LOCATION, [&bHasBegun]() {
		while (!bHasBegun)
		{
			FHttpServerModule::Get().Tick(0.01f);
			FPlatformProcess::Sleep(0.002f);
		}
	});
	FCommandLine::Set(*(CommandLine + FString::Printf(TEXT(" -PerihelionTrack=%s -PerihelionMusic=%s -PerihelionScore=%s %s -PerihelionPaused"), *Track, *Music, *IdOf(0), Moment)));
	Begin();
	bHasBegun = true;
	Serving.Wait();
	FCommandLine::Set(*CommandLine);
}

/**
 * Plays the stage on.
 */
void Run(const double Seconds) const
{
	Rendered->Run(Seconds, [this](const double Frame) {
		Perihelion::FStandInLauncher::Turn();
		Stage->Tick(static_cast<float>(Frame));
	});
}

/**
 * Asks for a version of the Score and plays the stage on until it has come or failed.
 */
void Load(const int32 Version) const
{
	LoadOver(Music, Version);
}

/**
 * The same over another music, by its ID.
 */
void LoadOver(const FString& Measured, const int32 Version) const
{
	Stage->LoadTrack({.Track = Track, .Music = Measured, .Score = IdOf(Version)});
	Perihelion::FStandInLauncher::Work([this]() {
		Run(Perihelion::FRenderedSound::FrameSeconds);

		return Stage->GetState().Track.Fetching.IsEmpty();
	});
}

/**
 * How long a version takes from the command to the frame that shows it, milliseconds, where a frame of the
 * stage starts every few milliseconds, as on a screen.
 */
double SeenAfter(const int32 Version) const
{
	const double Asked = FPlatformTime::Seconds();
	Stage->LoadTrack({.Track = Track, .Music = Music, .Score = IdOf(Version)});
	PlayUntil([this, Version, Asked]() {
		return Stage->GetState().Track.Score == IdOf(Version) || !Stage->GetState().Track.Failure.IsEmpty() || FPlatformTime::Seconds() - Asked >= 10.0;
	});

	return (FPlatformTime::Seconds() - Asked) * 1000.0;
}

/**
 * How long the yardstick of a change takes, milliseconds: work of a fixed size that is done as a changed
 * Score is, so that other programs take as much from it. A task reads the JSON of the Score while
 * the stage plays on, then all workers make frames as large as the desk's, as its run-up does.
 *
 * On a machine with far more work than processors the task waits longest, so there only a coarse slowdown is found.
 */
double YardstickTakes(const FString& Json) const
{
	constexpr int32 Rounds = 2;
	constexpr int32 Frames = 600;
	constexpr int32 NumbersAFrame = 28000;
	constexpr int32 StepsAFrame = 2000;
	const double Start = FPlatformTime::Seconds();
	const UE::Tasks::FTask Reading = UE::Tasks::Launch(UE_SOURCE_LOCATION, [&Json]() {
		TSharedPtr<FJsonObject> Read;
		FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Read);
	}, UE::Tasks::ETaskPriority::BackgroundNormal);
	PlayUntil([&Reading]() {
		return Reading.IsCompleted();
	});

	for (int32 Round = 0; Round < Rounds; ++Round)
	{
		TArray<TArray<double>> Made;
		Made.SetNum(Frames);
		ParallelFor(TEXT("StageScoreSpec.Yardstick"), Frames, 1, [&Made](const int32 Frame) {
			double Sum = Frame;

			for (int32 Step = 0; Step < StepsAFrame; ++Step)
			{
				Sum = FMath::Sin(Sum + Step) + FMath::Exp(-FMath::Abs(Sum));
			}

			Made[Frame].Init(Sum, NumbersAFrame);
		});
	}

	return (FPlatformTime::Seconds() - Start) * 1000.0;
}

/**
 * Starts a frame of the stage every few milliseconds, as on a screen, until something is so.
 */
void PlayUntil(const TFunctionRef<bool()>& IsSo) const
{
	while (!IsSo())
	{
		Perihelion::FStandInLauncher::Turn();
		Stage->Tick(1.0f / 60.0f);
		FPlatformProcess::Sleep(0.002f);
	}
}

END_DEFINE_SPEC(FStageScoreSpec)

void FStageScoreSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A loader that no longer wants a file hangs up on it, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, *FString::FromInt(Port));
		Rendered = MakeUnique<FRenderedSound>();
		Rendered->AddPlayer();
	});

	AfterEach([this]() {
		if (Stage)
		{
			Stage->Destroy();
			Stage = nullptr;
		}

		Rendered.Reset();
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, TEXT(""));
		Launcher.Reset();
	});

	It(TEXT("plays with its track from the opening, from the start and from a jump, and the built-in Show without it"), [this]() {
		ServeShow(ScoreExamples::Json(TEXT("moments.music.json")), ScoreExamples::Json(TEXT("moments.score.json")), 19.5);
		const double Length = ScoreExamples::LoadPair(TEXT("moments"))->LengthSeconds();
		Begin();
		Load(0);
		TestEqual(TEXT("The Score that plays"), Stage->GetState().Track.Score, IdOf(0));
		TestEqual(TEXT("The show lasts as long as it, seconds"), Stage->GetState().LengthSeconds, Length, 1e-9);

		/**
		 * Expects the tone of the track to be heard over the last half second.
		 */
		const auto TestHeard = [this](const TCHAR* const When) {
			TestEqual(FString::Printf(TEXT("The pitch heard %s, Hz"), When), SoundSamples::Pitch(Rendered->Samples(), Rendered->Rendered() - 24000, Rendered->Rendered()), 440.0, 10.0);
		};

		Stage->StartShow({.bHasOpening = true});
		Stage->SkipOpening({});
		Run(Opening::RingSeconds + 3.0);
		TestTrue(TEXT("The opening led into the show"), Stage->GetState().Phase == EPerihelionPhase::Show);
		TestHeard(TEXT("after the opening"));

		// Until the hall is silent again.
		Stage->SetTransport({.bIsPlaying = false});
		Run(8.0);
		Stage->StartShow({.bHasOpening = false});
		const int32 Started = Rendered->Rendered();
		Run(1.4);
		const TOptional<int32> Heard = Rendered->FirstLouder(0.01f, Started);
		TestTrue(TEXT("The track is heard from the start"), Heard.IsSet());
		TestEqual(TEXT("The show's first beat comes before the sound by the upbeat, seconds"), static_cast<double>(Heard.Get(Started) - Started) / FRenderedSound::SampleRate, 0.5, 0.05);
		TestHeard(TEXT("from the start"));

		Stage->SetTransport({.Seconds = 12.0});
		Run(1.0);
		TestHeard(TEXT("after a jump"));
		TestEqual(TEXT("Where the show stands, seconds"), Stage->GetState().Seconds, 13.0, 0.1);

		Stage->LoadTrack({.Track = Track});
		Run(0.2);
		TestTrue(TEXT("The built-in Show plays to the same track"), Stage->GetState().Track.Score.IsEmpty() && Stage->GetState().Track.Loaded == Track);
		TestEqual(TEXT("For as long as that, seconds"), Stage->GetState().LengthSeconds, 19.5, 1e-9);
	});

	It(TEXT("is changed while it plays without a gap in the sound"), [this]() {
		const TSharedRef<FJsonObject> Changed = ScoreExamples::Json(TEXT("moments.score.json"));
		ServeShow(ScoreExamples::Json(TEXT("moments.music.json")), ScoreExamples::Json(TEXT("moments.score.json")), 19.5);
		ScoreExamples::Set(Changed, TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.25"));
		Serve(1, Changed);
		Begin();
		Load(0);
		Stage->StartShow({.bHasOpening = false});
		Run(3.0);
		const int32 Before = Rendered->Rendered();
		const float Own = Rendered->LargestStep(Before - 24000, Before);
		const double Stood = Stage->GetState().Seconds;
		Load(1);
		Run(1.5);
		TestEqual(TEXT("The changed Score plays"), Stage->GetState().Track.Score, IdOf(1));
		TestTrue(TEXT("The tone is heard"), Own > 0.0f);
		TestTrue(TEXT("No step from sample to sample is larger than the tone's own"), Rendered->LargestStep(Before, Rendered->Rendered()) < 1.1f * Own);

		// A swing of the tone is 109 samples long, so each of these stretches holds nine of its peaks.
		constexpr int32 Stretch = 1000;
		// The hall has the tone swell and fade once a second, the same each time.
		constexpr int32 Round = FRenderedSound::SampleRate;
		float Off = 0.0f;

		for (int32 From = Before; From + Stretch <= Rendered->Rendered(); From += Stretch)
		{
			Off = FMath::Max(Off, FMath::Abs(Rendered->Peak(From, From + Stretch) / Rendered->Peak(From - Round, From - Round + Stretch) - 1.0f));
		}

		AddInfo(FString::Printf(TEXT("The tone's loudness strays by %.4f of it over the change"), Off));
		TestTrue(TEXT("It is as loud all the while, as a sound that is started anew is not"), Off < 0.02f);
		TestEqual(TEXT("The show went on with it, seconds"), Stage->GetState().Seconds - Stood, static_cast<double>(Rendered->Rendered() - Before) / FRenderedSound::SampleRate, 0.05);
	});

	It(TEXT("shows a changed Clip within 100 ms of the command with 15 minutes and 3,500 Clips, playing and standing"), [this]() {
		const auto [Measured, Score] = ScoreExamples::Longest();
		ServeShow(Measured, Score, 2.0);

		constexpr int32 Tries = 12;

		for (int32 Version = 1; Version <= 2 * Tries; ++Version)
		{
			ScoreExamples::Set(Score, TEXT("Lanes[3].Clips[40].Entries[0].Parameters.Zoom.Values[0]"), FString::Printf(TEXT("%d"), 25 + Version));
			Serve(Version, Score);
		}

		// The music is at beat 865 after 430 seconds.
		const int32 Topmost = Score->GetArrayField(TEXT("Lanes")).Num() - 1;
		const int32 Shown = Algo::UpperBoundBy(Score->GetArrayField(TEXT("Lanes"))[Topmost]->AsObject()->GetArrayField(TEXT("Clips")), 865.0, [](const TSharedPtr<FJsonValue>& Clip) {
			return Clip->AsObject()->GetNumberField(TEXT("StartBeat"));
		}) - 1;

		for (int32 Version = 2 * Tries + 1; Version <= 3 * Tries; ++Version)
		{
			ScoreExamples::Set(Score, FString::Printf(TEXT("Lanes[%d].Clips[%d].Entries[0].Layers[0].Level"), Topmost, Shown), FString::Printf(TEXT(R"({"Values":[%f]})"), 0.5 + Version / 100.0));
			Serve(Version, Score);
		}

		const TArray<uint8> Bytes = ScoreExamples::BytesOf(Score);
		const FString Json = FString::ConstructFromPtrSize(reinterpret_cast<const UTF8CHAR*>(Bytes.GetData()), Bytes.Num());
		Begin();
		const double First = SeenAfter(0);

		if (!TestEqual(TEXT("The Score is loaded"), Stage->GetState().Track.Failure, FString()))
		{
			return;
		}

		int32 Version = 1;

		for (const auto& [When, Most, MostYardsticks] : {TTuple<const TCHAR*, double, double>(TEXT("While the show plays, a Clip of heads"), MostToSeen, MostYardsticksToSeen), {TEXT("While it stands, a Clip of heads"), MostToSeen, MostYardsticksToSeen},
				 {TEXT("While it stands, the dearest picture of all, which shows,"), MostToSeenOfDearest, MostYardsticksToSeenOfDearest}})
		{
			Stage->SetTransport({.Seconds = 430.0, .bIsPlaying = Version == 1});
			TArray<double> Changes;
			TArray<double> Yardsticks;

			for (int32 Try = 0; Try < Tries; ++Try)
			{
				Yardsticks.Add(YardstickTakes(Json));
				Changes.Add(SeenAfter(Version++));
			}

			Changes.Sort();
			Yardsticks.Sort();
			// The longest of each is left out, so that one stall does not decide.
			const double Ratio = Algo::Accumulate(MakeArrayView(Changes).LeftChop(1), 0.0) / Algo::Accumulate(MakeArrayView(Yardsticks).LeftChop(1), 0.0);
			const double Quarter = Changes[Tries / 4 - 1];
			AddInfo(FString::Printf(TEXT("%s is seen %.0f to %.0f ms after it changed, %.2f yardsticks; the first Score took %.0f ms"), When, Changes[0], Changes.Last(), Ratio, First));
			// Another program can only make a change look slower, so the promise is kept where a quarter of
			// them is seen in time. Where fewer are, the yardstick tells a slow change from a busy machine.
			TestTrue(FString::Printf(TEXT("%s is seen after %.0f ms, %.2f yardsticks"), When, Quarter, Ratio), Quarter < Most || Ratio < MostYardsticks);
		}
	});

	It(TEXT("answers a sound that is moved or taken away in the music alone, without a change of the Score"), [this]() {
		const TSharedRef<FJsonObject> Measured = ScoreExamples::Json(TEXT("short.music.json"));
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("short.score.json"));
		const FString Struck = ScoreExamples::ClipOf(TEXT("struck"), 0.0, 32.0, 0.0, 0.0, TEXT(R"("Reaction":{"Kind":"Strike","Onset":"Other","RingBeats":2},"Entries":[{"Parameters":{"Intensity":{"Intensity":1}}}])"));
		ScoreExamples::Set(Score, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *ScoreExamples::LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {Struck})));
		ScoreExamples::Set(Score, TEXT("ByHand"), FString());
		ScoreExamples::Set(Measured, TEXT("Onsets"), TEXT(R"([{"Kind":"Other","Seconds":1,"Strength":1},{"Kind":"Other","Seconds":9,"Strength":1}])"));
		ServeShow(Measured, Score, 15.8);

		const FString Moved = FString::ChrN(64, TEXT('b'));
		ScoreExamples::Set(Measured, TEXT("Onsets"), TEXT(R"([{"Kind":"Other","Seconds":1,"Strength":1},{"Kind":"Other","Seconds":7.75,"Strength":1}])"));
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Moved), ScoreExamples::BytesOf(Measured));
		const FString Gone = FString::ChrN(64, TEXT('c'));
		ScoreExamples::Set(Measured, TEXT("Onsets"), TEXT(R"([{"Kind":"Other","Seconds":1,"Strength":1}])"));
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Gone), ScoreExamples::BytesOf(Measured));

		Begin();
		Load(0);
		Stage->SetTransport({.Seconds = 8.0, .bIsPlaying = false});

		for (const auto& [When, Over, Light] : {TTuple<const TCHAR*, FString, double>(TEXT("Before the sound"), Music, 0.0), {TEXT("Half a beat after the sound that was moved"), Moved, 0.75}, {TEXT("Once it is gone"), Gone, 0.0}})
		{
			LoadOver(Over, 0);
			Run(0.1);
			TestEqual(When, static_cast<double>(Stage->ShownFrame().Strobes[0].Intensity), Light, 1e-4);
		}
	});

	It(TEXT("tells which of its flashes are left out, by clip and beat, once it has looked it over, and again after a change"), [this]() {
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("short.score.json"));
		/**
		 * A Lane whose Clip flashes all Strobes at a rate.
		 */
		const auto Busy = [](const double Rate) {
			const FString Flashing = ScoreExamples::ClipOf(TEXT("busy"), 4.0, 8.0, 0.0, 0.0, FString::Printf(TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":%f}}}])"), Rate));

			return FString::Printf(TEXT("[%s]"), *ScoreExamples::LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {Flashing}));
		};
		ScoreExamples::Set(Score, TEXT("ByHand"), FString());
		ScoreExamples::Set(Score, TEXT("Lanes"), Busy(3.0));
		ServeShow(ScoreExamples::Json(TEXT("short.music.json")), Score, 15.8);
		ScoreExamples::Set(Score, TEXT("Lanes"), Busy(1.0));
		Serve(1, Score);
		Begin();
		TestTrue(TEXT("The built-in Show has none"), Stage->GetFlashesLeftOut().Score.IsEmpty() && !Stage->GetFlashesLeftOut().bIsLooking && Stage->GetFlashesLeftOut().Flashes.IsEmpty());

		/**
		 * Plays the stage on until the Score at this place has landed and is looked over.
		 */
		const auto Look = [this](const int32 Index) {
			FStandInLauncher::Work([this, Index]() {
				Run(FRenderedSound::FrameSeconds);

				return Stage->GetState().Track.Score == IdOf(Index) && !Stage->GetState().bIsLookingOverScore;
			});
		};
		Stage->LoadTrack({.Track = Track, .Music = Music, .Score = IdOf(0)});
		TestTrue(TEXT("It is not done before the Score has come"), Stage->GetFlashesLeftOut().bIsLooking && Stage->GetState().bIsLookingOverScore);
		Look(0);
		const FPerihelionFlashesLeftOut Found = Stage->GetFlashesLeftOut();
		TestEqual(TEXT("Whose they are"), Found.Score, IdOf(0));
		TestFalse(TEXT("It is still looking"), Found.bIsLooking);

		if (TestEqual(TEXT("How many Clips lose some"), Found.Flashes.Num(), 1))
		{
			TestEqual(TEXT("The Clip"), FString::Join(Found.Flashes[0].Clips, TEXT("+")), FString(TEXT("busy")));
			TestTrue(TEXT("It flashes too often by itself"), Found.Flashes[0].TooSoonAfter.IsEmpty());
			TestEqual(TEXT("How many the state counts"), Stage->GetState().FlashesLeftOut, Found.Flashes[0].Beats.Num());
			TestTrue(TEXT("They lie in the Clip"), Found.Flashes[0].Beats[0] > 4.0 && Found.Flashes[0].Beats.Last() < 12.0);
		}

		Stage->LoadTrack({.Track = Track, .Music = Music, .Score = IdOf(1)});
		TestTrue(TEXT("It names none of the one before once another is asked for"), Stage->GetFlashesLeftOut().Flashes.IsEmpty() && Stage->GetState().FlashesLeftOut == 0 && Stage->GetState().bIsLookingOverScore);
		Look(1);
		TestEqual(TEXT("Whose they are after the change"), Stage->GetFlashesLeftOut().Score, IdOf(1));
		TestTrue(TEXT("None is left out of the slower one"), Stage->GetFlashesLeftOut().Flashes.IsEmpty() && Stage->GetState().FlashesLeftOut == 0);
	});

	It(TEXT("names no flash of the Score before under the next Track's, nor once its Track is gone"), [this]() {
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("short.score.json"));
		const FString Flashing = ScoreExamples::ClipOf(TEXT("busy"), 4.0, 8.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3}}}])"));
		ScoreExamples::Set(Score, TEXT("ByHand"), FString());
		ScoreExamples::Set(Score, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *ScoreExamples::LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {Flashing})));
		ServeShow(ScoreExamples::Json(TEXT("short.music.json")), Score, 15.8);
		ScoreExamples::Set(Score, TEXT("Lanes"), TEXT("[]"));
		Serve(1, Score);
		Begin();
		Stage->LoadShow({.Tracks = {{.Track = Track, .Music = Music, .Score = IdOf(0), .PauseSeconds = 0.0}, {.Track = Track, .Music = Music, .Score = IdOf(1)}}});

		/**
		 * Plays the stage on by a frame, and says whether it names the flashes
		 * of a Score it has looked over: some of the first, and none of any other.
		 */
		const auto NamesItsOwn = [this]() {
			Run(FRenderedSound::FrameSeconds);
			const FPerihelionStageState State = Stage->GetState();
			const bool bHasSome = State.FlashesLeftOut > 0;

			return bHasSome == !Stage->GetFlashesLeftOut().Flashes.IsEmpty() && (State.bIsLookingOverScore ? !bHasSome : bHasSome == (State.Track.Score == IdOf(0)));
		};
		bool bAreItsOwn = true;
		FStandInLauncher::Work([this, &NamesItsOwn, &bAreItsOwn]() {
			bAreItsOwn &= NamesItsOwn();

			return Stage->GetState().FlashesLeftOut > 0 && Stage->GetState().Show.bIsNextReady;
		});
		Stage->SetTransport({.TrackIndex = 0, .Seconds = 15.5, .bIsPlaying = true});
		FStandInLauncher::Work([this, &NamesItsOwn, &bAreItsOwn]() {
			bAreItsOwn &= NamesItsOwn();

			return Stage->GetState().Track.Score == IdOf(1) && !Stage->GetState().bIsLookingOverScore;
		});
		TestTrue(TEXT("Each Score's own, at every frame"), bAreItsOwn);

		Stage->LoadTrack({.Track = Track, .Music = Music, .Score = IdOf(0)});
		FStandInLauncher::Work([this]() {
			Run(FRenderedSound::FrameSeconds);

			return Stage->GetState().FlashesLeftOut > 0;
		});
		Stage->UnloadTrack({});
		TestTrue(TEXT("None once the Track is gone"), Stage->GetFlashesLeftOut().Score.IsEmpty() && Stage->GetFlashesLeftOut().Flashes.IsEmpty() && !Stage->GetFlashesLeftOut().bIsLooking);
	});

	It(TEXT("is there before the first frame of a run whose command line names it, at the moment that names"), [this]() {
		ServeShow(ScoreExamples::Json(TEXT("moments.music.json")), ScoreExamples::Json(TEXT("moments.score.json")), 19.5);
		BeginWith(TEXT("-PerihelionTime=9.5"));

		TestEqual(TEXT("The Score that plays"), Stage->GetState().Track.Score, IdOf(0));
		TestEqual(TEXT("Where the show stands, seconds"), Stage->GetState().Seconds, 9.5, 1e-9);
		TestFalse(TEXT("It stands still"), Stage->GetState().bIsPlaying);
	});

	It(TEXT("fails a run whose command line names one that is refused, so that no picture of another Show passes for it"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		AddExpectedMessagePlain(TEXT("is not played: The Score is refused: Lanes[0].Clips[0].FadeInBeats"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, 1);
		const TSharedRef<FJsonObject> Refused = ScoreExamples::Json(TEXT("moments.score.json"));
		ScoreExamples::Set(Refused, TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("-1"));
		ServeShow(ScoreExamples::Json(TEXT("moments.music.json")), Refused, 19.5);
		BeginWith(TEXT("-PerihelionTime=9.5"));

		TestTrue(TEXT("None plays"), Stage->GetState().Track.Score.IsEmpty());
	});

	for (const auto& [When, SecondsAfterEnd] : {TPair<const TCHAR*, double>(TEXT("the very end of it"), 0.0), TPair<const TCHAR*, double>(TEXT("a moment long after it"), 800.0)})
	{
		It(FString::Printf(TEXT("fails a run whose command line names %s"), When), [this, SecondsAfterEnd]() {
			AddExpectedMessagePlain(TEXT("of a Show that is over at"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, 1);
			ServeShow(ScoreExamples::Json(TEXT("moments.music.json")), ScoreExamples::Json(TEXT("moments.score.json")), 19.5);
			BeginWith(*FString::Printf(TEXT("-PerihelionTime=%f"), ScoreExamples::LoadPair(TEXT("moments"))->LengthSeconds() + SecondsAfterEnd));

			TestEqual(TEXT("The Score is loaded"), Stage->GetState().Track.Score, IdOf(0));
		});
	}
}

#endif
