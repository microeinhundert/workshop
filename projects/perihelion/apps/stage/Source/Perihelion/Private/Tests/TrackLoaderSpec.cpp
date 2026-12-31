#include "Misc/AutomationTest.h"

#include "Audio.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "HttpServerModule.h"

#include "HallSound/TrackLoader.h"
#include "StandInLauncher.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A track on its way to the stage: all or nothing, the newest alone, and none of it on the game thread.
 */
BEGIN_DEFINE_SPEC(FTrackLoaderSpec, "Perihelion.TrackLoader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves tracks on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47910;

/**
 * The rate of the output, frames a second.
 */
static constexpr int32 Rate = 48000;

/**
 * A track's ID.
 */
const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

/**
 * Another track's.
 */
const FString Second = TEXT("fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210");

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * The path a track's sound is asked for at.
 */
static FString PathOf(const FString& Track)
{
	return FString::Printf(TEXT("/tracks/%s/sound.wav"), *Track);
}

/**
 * Waits until a loader has nothing on its way, and gives the track that became ready meanwhile.
 */
static TOptional<Perihelion::FTrack> Awaited(Perihelion::FTrackLoader& Loader)
{
	TOptional<Perihelion::FTrack> Track;
	Perihelion::FStandInLauncher::Work([&Loader, &Track]() {
		if (TOptional<Perihelion::FTrack> Taken = Loader.Take())
		{
			Track = MoveTemp(Taken);
		}

		return Loader.State().Fetching.IsEmpty();
	});

	return Track;
}

/**
 * The file of the longest track there may be, in two channels at the rate of a CD.
 */
static TArray<uint8> LongestFile()
{
	constexpr int32 FileRate = 44100;
	TArray<int16> Samples;
	Samples.SetNumUninitialized(static_cast<int32>(Perihelion::FTrackLoader::LongestSeconds) * FileRate * 2);

	for (int32 Sample = 0; Sample < Samples.Num(); ++Sample)
	{
		// A saw of 110 swings a second in each channel.
		Samples[Sample] = static_cast<int16>((Sample / 2 % 400) * 50 - 10000);
	}

	TArray<uint8> File;
	SerializeWaveFile(File, reinterpret_cast<const uint8*>(Samples.GetData()), static_cast<int32>(Samples.NumBytes()), 2, FileRate);

	return File;
}

/**
 * Expects the log to say so many times that a track is not loaded.
 */
void ExpectFailures(const int32 Count)
{
	AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, Count);
}

END_DEFINE_SPEC(FTrackLoaderSpec)

void FTrackLoaderSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A loader that no longer wants a track hangs up on it, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
	});

	AfterEach([this]() {
		Launcher.Reset();
	});

	It(TEXT("asks for a track's sound by its ID"), [this]() {
		TestEqual(TEXT("Its address"), FTrackLoader::AddressOf(49152, Id).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/tracks/%s/sound.wav"), *Id));
		TestFalse(TEXT("What is no ID has none"), FTrackLoader::AddressOf(49152, TEXTVIEW("../reports")).IsSet());
	});

	It(TEXT("says that a track is on its way, and then that it is loaded, with the music it goes with"), [this]() {
		Launcher->Serve(PathOf(Id), FStandInLauncher::Tone(440.0, 0.5));
		FTrackLoader Loader(Port);
		TestTrue(TEXT("At first there is nothing to say"), Loader.State() == FPerihelionTrackState());

		Loader.Load({.Track = Id, .Music = Second}, Rate);
		TestTrue(TEXT("It is on its way"), Loader.State() == FPerihelionTrackState{.Fetching = Id});
		const TOptional<FTrack> Track = Awaited(Loader);
		TestTrue(TEXT("It is loaded"), Loader.State() == FPerihelionTrackState{.Loaded = Id, .Music = Second});

		if (TestTrue(TEXT("It is handed over with its sound"), Track && Track->Sound.Clip))
		{
			TestEqual(TEXT("How long it lasts, seconds"), Track->Seconds, 0.5, 1e-9);
			TestEqual(TEXT("The rate of its sound"), Track->Sound.Clip->SampleRate, Rate);
			TestEqual(TEXT("How long its sound lasts, seconds"), Track->Sound.Clip->Seconds(), 0.5, 0.001);
			TestEqual(TEXT("Its last sample, which does not click"), static_cast<double>(Track->Sound.Clip->Samples.Last()), 0.0, 40.0);
		}

		TestFalse(TEXT("It is handed over once"), Loader.Take().IsSet());
	});

	It(TEXT("loads a track for its length alone where there is no output"), [this]() {
		Launcher->Serve(PathOf(Id), FStandInLauncher::Tone(440.0, 0.5));
		FTrackLoader Loader(Port);
		Loader.Load({.Track = Id}, {});
		const TOptional<FTrack> Track = Awaited(Loader);

		TestTrue(TEXT("It has its length and no sound"), Track && Track->Seconds == 0.5 && !Track->Sound.Clip);
	});

	It(TEXT("keeps the track that is loaded where another does not come, is cut off or is no sound, and says why"), [this]() {
		ExpectFailures(3);
		AddExpectedMessagePlain(TEXT("Body stream read failed"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
		AddExpectedMessagePlain(TEXT("body_stream_read_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
		const FString Page = Second.Replace(TEXT("f"), TEXT("0"));
		const FString Cut = Second.Replace(TEXT("f"), TEXT("1"));
		Launcher->Serve(PathOf(Id), FStandInLauncher::Tone(440.0, 0.5));
		Launcher->Serve(PathOf(Page), {'<', 'h', 't', 'm', 'l', '>'});
		Launcher->ServeCut(PathOf(Cut), FStandInLauncher::Tone(440.0, 4.0), 1000000);
		FTrackLoader Loader(Port);
		Loader.Load({.Track = Id, .Music = Id}, Rate);
		Awaited(Loader);

		for (const FString& Failing : {Second, Page, Cut})
		{
			Loader.Load({.Track = Failing}, Rate);
			TestFalse(TEXT("None is handed over"), Awaited(Loader).IsSet());
			TestEqual(TEXT("The one that failed"), Loader.State().Failed, Failing);
			TestFalse(TEXT("It says why"), Loader.State().Failure.IsEmpty());
			TestEqual(TEXT("The one that is loaded"), Loader.State().Loaded, Id);
			TestEqual(TEXT("Its music"), Loader.State().Music, Id);
			AddInfo(Loader.State().Failure);
		}

		Loader.Load({.Track = Id}, Rate);
		TestTrue(TEXT("Asked for again, the loaded one is all there is to say"), Loader.State() == FPerihelionTrackState{.Loaded = Id});
	});

	It(TEXT("fails a track where nobody serves files"), [this]() {
		ExpectFailures(1);
		FTrackLoader Loader({});
		Loader.Load({.Track = Id}, Rate);
		TestFalse(TEXT("None is handed over"), Loader.Take().IsSet());
		TestTrue(TEXT("It says that nobody serves files"), Loader.State().Failed == Id && Loader.State().Failure.Contains(TEXT("Nobody serves files")));
	});

	It(TEXT("loads the track that was asked for last, whichever would come first"), [this]() {
		Launcher->Hold(PathOf(Id));
		Launcher->Serve(PathOf(Second), FStandInLauncher::Tone(440.0, 0.25));
		FTrackLoader Loader(Port);
		Loader.Load({.Track = Id, .Music = Id}, Rate);
		FStandInLauncher::Work([this]() {
			return Launcher->Held() == 1;
		});
		Loader.Load({.Track = Second}, Rate);
		const TOptional<FTrack> Track = Awaited(Loader);
		Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));
		int32 Ticks = 0;
		FStandInLauncher::Work([&Ticks]() {
			return ++Ticks > 60;
		});

		TestTrue(TEXT("The last is handed over"), Track && Track->Seconds == 0.25);
		TestFalse(TEXT("Nothing comes after it"), Loader.Take().IsSet());
		TestTrue(TEXT("It alone is loaded, without the other's music"), Loader.State() == FPerihelionTrackState{.Loaded = Second});
	});

	It(TEXT("fetches a track once that is asked for twice, and takes the music that was named last"), [this]() {
		Launcher->Hold(PathOf(Id));
		FTrackLoader Loader(Port);
		Loader.Load({.Track = Id, .Music = Id}, Rate);
		FStandInLauncher::Work([this]() {
			return Launcher->Held() == 1;
		});
		Loader.Load({.Track = Id, .Music = Second}, Rate);
		int32 Ticks = 0;
		FStandInLauncher::Work([&Ticks]() {
			return ++Ticks > 60;
		});
		TestEqual(TEXT("The requests that wait"), Launcher->Held(), 1);
		Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));
		Awaited(Loader);
		TestTrue(TEXT("It is loaded with that music"), Loader.State() == FPerihelionTrackState{.Loaded = Id, .Music = Second});
	});

	It(TEXT("lets go of the track that is loaded and of the one on its way, wherever that has got to"), [this]() {
		Launcher->Serve(PathOf(Id), FStandInLauncher::Tone(440.0, 0.5));
		TArray<TUniqueFunction<void()>> Handed;
		FTrackLoader Loader(Port, [&Handed](TUniqueFunction<void()>&& Work) {
			Handed.Add(MoveTemp(Work));
		});

		/**
		 * Asks for the track until its file has come and waits to be made ready.
		 */
		const auto AskFor = [this, &Handed, &Loader]() {
			Handed.Reset();
			Loader.Load({.Track = Id}, Rate);
			FStandInLauncher::Work([&Handed]() {
				return !Handed.IsEmpty();
			});

			return TestEqual(TEXT("The files that wait to be made ready"), Handed.Num(), 1);
		};

		if (!AskFor())
		{
			return;
		}

		TestFalse(TEXT("None was loaded"), Loader.Unload());
		TestTrue(TEXT("There is nothing to say"), Loader.State() == FPerihelionTrackState());
		Handed[0]();
		TestFalse(TEXT("What is ready after that is not handed over"), Loader.Take().IsSet());

		if (!AskFor())
		{
			return;
		}

		Handed[0]();
		TestTrue(TEXT("It is handed over"), Loader.Take().IsSet());
		TestTrue(TEXT("One was loaded"), Loader.Unload());
		TestTrue(TEXT("There is nothing to say again"), Loader.State() == FPerihelionTrackState());
		TestFalse(TEXT("None is left to let go of"), Loader.Unload());
	});

	It(TEXT("keeps the game thread free while the longest track at a CD's rate is fetched, read and converted, and as it is let go"), [this]() {
		Launcher->Serve(PathOf(Id), LongestFile());
		FTrackLoader Loader(Port);
		double Longest = 0.0;

		/**
		 * Does what the stage does in a frame, and keeps how long the longest took, seconds.
		 */
		const auto Timed = [&Longest](const TFunctionRef<void()>& Frame) {
			const double Began = FPlatformTime::Seconds();
			Frame();
			Longest = FMath::Max(Longest, FPlatformTime::Seconds() - Began);
		};

		const double Asked = FPlatformTime::Seconds();
		TOptional<FTrack> Track;
		Timed([this, &Loader]() {
			Loader.Load({.Track = Id}, Rate);
		});

		while (!Track && Loader.State().Failed.IsEmpty() && FPlatformTime::Seconds() - Asked < 60.0)
		{
			// What the server does is another program's work, and is not counted.
			FHttpServerModule::Get().Tick(0.01f);
			Timed([&Loader, &Track]() {
				FHttpModule::Get().GetHttpManager().Tick(0.01f);
				Track = Loader.Take();
			});
			FPlatformProcess::Sleep(0.001f);
		}

		const double Took = FPlatformTime::Seconds() - Asked;

		if (!TestTrue(TEXT("It is loaded"), Track && Track->Sound.Clip))
		{
			return;
		}

		TestEqual(TEXT("How long it lasts, seconds"), Track->Seconds, FTrackLoader::LongestSeconds, 1e-6);
		TestEqual(TEXT("How long its sound lasts, seconds"), Track->Sound.Clip->Seconds(), FTrackLoader::LongestSeconds, 0.001);
		Timed([&Loader, &Track]() {
			Track.Reset();
			Loader.Unload();
		});

		AddInfo(FString::Printf(TEXT("A track of a quarter of an hour at 44.1 kHz in two channels was fetched and brought to 48 kHz in %.1f s. The longest frame it took meanwhile is %.2f ms"), Took, 1000.0 * Longest));
		// Far over what a frame needs on a busy machine, and far under the seconds the conversion takes.
		TestTrue(TEXT("No frame waits for it"), Longest < 0.1);
	});
}

#endif
