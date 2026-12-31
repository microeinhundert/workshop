#include "Misc/AutomationTest.h"

#include "Engine/World.h"
#include "HAL/PlatformMisc.h"

#include "HallSound/FileFetch.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Score.h"
#include "Score/Opening.h"
#include "StandInLauncher.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The stage's two commands for a track, from what a client sends to what the hall hears and the state says.
 */
BEGIN_DEFINE_SPEC(FStageTrackSpec, "Perihelion.StageTrack", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves tracks on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47925;

/**
 * A track's ID.
 */
const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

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
 * Asks for the track and plays the stage on until it has come or failed.
 */
void Load() const
{
	Stage->LoadTrack({.Track = Id});
	Perihelion::FStandInLauncher::Work([this]() {
		Run(Perihelion::FRenderedSound::FrameSeconds);

		return Stage->GetState().Track.Fetching.IsEmpty();
	});
}

END_DEFINE_SPEC(FStageTrackSpec)

void FStageTrackSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, *FString::FromInt(Port));
		Rendered = MakeUnique<FRenderedSound>();
		Rendered->AddPlayer();
		Stage = Rendered->World().SpawnActor<APerihelionStage>();
		Stage->DispatchBeginPlay();
		Stage->SetFlashes({.bIsWarningGiven = true});
		Stage->SetTransport({.Seconds = 0.0, .bIsPlaying = false});
	});

	AfterEach([this]() {
		Stage->Destroy();
		Stage = nullptr;
		Rendered.Reset();
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, TEXT(""));
		Launcher.Reset();
	});

	It(TEXT("play the built-in show to a track once the show is started, and go back to it as it was"), [this]() {
		Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *Id), FStandInLauncher::Tone(440.0, 120.0));
		TestEqual(TEXT("How long the show lasts without one, seconds"), Stage->GetState().LengthSeconds, static_cast<double>(Score::LoopSeconds), 1e-9);
		Load();
		Run(0.5);
		TestEqual(TEXT("The loaded track"), Stage->GetState().Track.Loaded, Id);
		TestEqual(TEXT("How long the show lasts with it, seconds"), Stage->GetState().LengthSeconds, 120.0, 1e-9);
		TestFalse(TEXT("Loading it starts nothing"), Stage->GetState().bIsPlaying);
		TestEqual(TEXT("And nothing is heard"), Rendered->Peak(0, Rendered->Rendered()), 0.0f);

		Stage->StartShow({.bHasOpening = false});
		const int32 Started = Rendered->Rendered();
		Run(1.0);
		TestTrue(TEXT("It is heard with the show"), Rendered->Peak(Started, Rendered->Rendered()) > 0.02f);
		TestEqual(TEXT("Its pitch, Hz"), SoundSamples::Pitch(Rendered->Samples(), Rendered->Rendered() - 24000, Rendered->Rendered()), 440.0, 10.0);

		Stage->SetTransport({.Seconds = 100.0});
		Run(0.5);
		TestTrue(TEXT("The show goes on past its score's own end"), Stage->GetState().Seconds > 100.0);

		Stage->UnloadTrack({});
		const int32 Unloaded = Rendered->Rendered();
		Run(4.0);
		TestTrue(TEXT("Nothing is said of a track"), Stage->GetState().Track == FPerihelionTrackState());
		TestEqual(TEXT("The show is as long as before, seconds"), Stage->GetState().LengthSeconds, static_cast<double>(Score::LoopSeconds), 1e-9);
		TestTrue(TEXT("Only the hall rings on"), Rendered->Peak(Unloaded + 3 * FRenderedSound::SampleRate, Rendered->Rendered()) < 0.001f);
		TestTrue(TEXT("The show plays on"), Stage->GetState().bIsPlaying);
	});

	It(TEXT("end the show with the track, and start it again as it was started"), [this]() {
		Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *Id), FStandInLauncher::Tone(440.0, 5.0));
		Load();
		Stage->StartShow({.bHasOpening = true, .Artist = FString(TEXT("Mira"))});
		Stage->SetTransport({.Seconds = 4.0, .Rate = 2.0});
		Run(1.5);
		TestTrue(TEXT("It is over"), Stage->GetState().Phase == EPerihelionPhase::Over);
		TestFalse(TEXT("It does not play"), Stage->GetState().bIsPlaying);
		TestEqual(TEXT("It stands at its end, seconds"), Stage->GetState().Seconds, Stage->GetState().LengthSeconds, 1e-9);

		Stage->SetTransport({.bIsPlaying = true, .Rate = 1.0});
		TestTrue(TEXT("Its opening plays"), Stage->GetState().Phase == EPerihelionPhase::Opening);
		TestTrue(TEXT("It plays"), Stage->GetState().bIsPlaying);
		TestEqual(TEXT("At the rate it is given"), Stage->GetState().Rate, 1.0, 1e-9);

		Stage->StartShow({.bHasOpening = false});
		Run(6.0);
		TestTrue(TEXT("It is over again"), Stage->GetState().Phase == EPerihelionPhase::Over);
		Stage->SetTransport({.bIsPlaying = true});
		Run(0.5);
		TestTrue(TEXT("Started without the opening, it begins with the show"), Stage->GetState().Phase == EPerihelionPhase::Show);
		TestEqual(TEXT("At its first beat, seconds"), Stage->GetState().Seconds, 0.5, 0.05);
	});

	It(TEXT("keep 6 dB of room under full scale at every View with a track as loud as they are made, and 1 dB where the opening's hit is over its beginning"), [this]() {
		Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *Id), FStandInLauncher::Music(20.0));
		Load();
		TestEqual(TEXT("The loaded track"), Stage->GetState().Track.Loaded, Id);
		const UEnum* const Views = StaticEnum<EPerihelionView>();
		float MostAtHit = 0.0f;
		float MostInShow = 0.0f;
		FString Told;

		for (int32 Index = 0; Index < Views->NumEnums() - 1; ++Index)
		{
			Stage->SetView({.View = static_cast<EPerihelionView>(Views->GetValueByIndex(Index))});
			Stage->StartShow({.bHasOpening = true});
			Run(Opening::LengthSeconds - 0.5);
			const int32 Hit = Rendered->Rendered();
			Run(4.5);
			const int32 Alone = Rendered->Rendered();
			Run(6.0);
			const float AtHit = Rendered->Peak(Hit, Alone);
			const float InShow = Rendered->Peak(Alone, Rendered->Rendered());
			Told += FString::Printf(TEXT("%s%s %.1f over the hit and %.1f by itself"), Index == 0 ? TEXT("") : TEXT(", "), *Views->GetNameStringByIndex(Index), 20.0 * FMath::LogX(10.0f, AtHit), 20.0 * FMath::LogX(10.0f, InShow));
			MostAtHit = FMath::Max(MostAtHit, AtHit);
			MostInShow = FMath::Max(MostInShow, InShow);
		}

		AddInfo(FString::Printf(TEXT("The loudest sample of a loud track, dB of full scale: %s"), *Told));
		TestTrue(TEXT("1 dB under full scale over the hit"), MostAtHit < 0.891f);
		TestTrue(TEXT("6 dB under full scale by itself"), MostInShow < 0.501f);
	});

	It(TEXT("leave what plays where a track does not come, and say why"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		Stage->StartShow({.bHasOpening = false});
		Run(1.0);
		const int32 Before = Rendered->Rendered();
		Load();
		const double Waited = static_cast<double>(Rendered->Rendered() - Before) / FRenderedSound::SampleRate;

		TestEqual(TEXT("The track that failed"), Stage->GetState().Track.Failed, Id);
		TestTrue(TEXT("Why"), Stage->GetState().Track.Failure.Contains(TEXT("answers with 404")));
		TestEqual(TEXT("Where the show stands, seconds"), Stage->GetState().Seconds, 1.0 + Waited, 0.05);
		TestEqual(TEXT("How long it lasts, seconds"), Stage->GetState().LengthSeconds, static_cast<double>(Score::LoopSeconds), 1e-9);
	});
}

#endif
