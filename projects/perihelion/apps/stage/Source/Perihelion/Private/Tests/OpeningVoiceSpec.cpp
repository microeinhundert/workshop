#include "Misc/AutomationTest.h"

#include <atomic>

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "HallSound/AnnouncementFetch.h"
#include "HallSound/FileFetch.h"
#include "HallSound/HallSoundComponent.h"
#include "HallSound/OpeningVoice.h"
#include "HallSound/SoundClip.h"
#include "HallSound/SoundConductor.h"
#include "HallSound/SoundWorker.h"
#include "OpeningSound.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Score.h"
#include "Score/Opening.h"
#include "StandInLauncher.h"
#include "TestPart.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The voice in the hall: what a stage speaks of an announcement the Launcher serves, heard as the difference between
 * the same show rendered with the announcement and without it, which is the voice alone, with the hall's answer.
 */
BEGIN_DEFINE_SPEC(FOpeningVoiceSpec, "Perihelion.OpeningVoice", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How many frames of sound a second holds.
 */
static constexpr int32 Rate = Perihelion::FRenderedSound::SampleRate;

/**
 * Where the light stood as a frame of sound began to be rendered.
 */
struct FLight
{
	/**
	 * The frame of sound.
	 */
	int32 Frame = 0;

	/**
	 * How long the opening has played, seconds.
	 */
	double Seconds = 0.0;

	/**
	 * Whether two are the same.
	 */
	bool operator==(const FLight& Other) const = default;
};

/**
 * A show as it was heard and seen.
 */
struct FPlayed
{
	/**
	 * The samples, the left and the right of each frame side by side.
	 */
	TArray<float> Samples;

	/**
	 * Where the light stood, picture by picture.
	 */
	TArray<FLight> Lights;

	/**
	 * The first frame of sound from one on at which the opening has played for some seconds.
	 */
	int32 FrameAt(const double Seconds, const int32 From = 0) const
	{
		const FLight* const Light = Lights.FindByPredicate([Seconds, From](const FLight& Seen) {
			return Seen.Frame >= From && Seen.Seconds >= Seconds;
		});

		return Light ? Light->Frame : Samples.Num() / 2;
	}

	/**
	 * How long the opening had played as a frame of sound was heard, seconds.
	 */
	double LightAt(const int32 Frame) const
	{
		const FLight* const Light = Lights.FindByPredicate([Frame](const FLight& Seen) {
			return Seen.Frame >= Frame;
		});

		return Light ? Light->Seconds : -1.0;
	}

	/**
	 * What this has that another show, played alike, has not.
	 */
	TArray<float> Over(const FPlayed& Plain) const
	{
		TArray<float> Difference;

		for (int32 Sample = 0; Sample < FMath::Min(Samples.Num(), Plain.Samples.Num()); ++Sample)
		{
			Difference.Add(Samples[Sample] - Plain.Samples[Sample]);
		}

		return Difference;
	}
};

/**
 * The port a test serves on: each its own, since the system holds one back for a while
 * after its use, and none of those of another part of the tests, which runs beside this one.
 */
int32 Port = 47960 + 50 * Perihelion::TestPart::Number();

/**
 * An announcement's ID, as the Launcher makes them.
 */
const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

/**
 * Another announcement's.
 */
const FString Second = TEXT("fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210");

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * The world and its sound, while a show plays.
 */
TUniquePtr<Perihelion::FRenderedSound> Rendered;

/**
 * The stage in it.
 */
APerihelionStage* Stage = nullptr;

/**
 * Where the light stood in the show that plays.
 */
TArray<FLight> Lights;

/**
 * The opening without an announcement, from its start until the hall has rung out, which every test hears the same.
 */
TOptional<FPlayed> Unannounced;

/**
 * The path a part of an announcement is asked for at.
 */
static FString PathOf(const FString& Announcement, const Perihelion::AnnouncementFetch::EPart Part)
{
	return FString::Printf(TEXT("/%s/%s.wav"), *Announcement, Part == Perihelion::AnnouncementFetch::EPart::Greeting ? TEXT("greeting") : TEXT("welcome"));
}

/**
 * Makes a world with a stage in it that a Launcher has started.
 */
void Open()
{
	Rendered = MakeUnique<Perihelion::FRenderedSound>();
	Rendered->AddPlayer();
	Stage = Rendered->World().SpawnActor<APerihelionStage>();
	Stage->DispatchBeginPlay();
	Lights.Reset();
}

/**
 * Ends the world, and gives what was heard and seen in it.
 */
FPlayed Close()
{
	FPlayed Played{.Samples = TArray<float>(Rendered->Samples()), .Lights = Lights};
	Stage->Destroy();
	Stage = nullptr;
	Rendered.Reset();

	return Played;
}

/**
 * Starts a show with its opening, announced or not.
 */
void Start(const FString& Announcement) const
{
	Stage->StartShow({.bHasOpening = true, .Announcement = Announcement.IsEmpty() ? TOptional<FString>() : Announcement});
}

/**
 * Has the stand-in and the stage's requests work until so many requests have ended, and every part the stage awaits
 * is there but those the stand-in holds: fetched, and brought to the output's rate.
 */
void Settle(const int32 Requests) const
{
	Perihelion::FStandInLauncher::Work([this, Requests]() {
		return Launcher->Ended() >= Requests && Perihelion::FOpeningVoice::Awaited() <= Launcher->Held();
	});
}

/**
 * Where in a sound a stretch of another lies: the frame of the first, between two of its frames, from which on its
 * left samples are most like the left samples of the stretch.
 */
static int32 FoundAt(const TConstArrayView<float> Stretch, const TConstArrayView<float> Sound, const int32 From, const int32 To)
{
	int32 Best = From;
	double Most = -1.0;

	for (int32 Start = From; Start < To; ++Start)
	{
		double Alike = 0.0;
		double Power = 0.0;

		for (int32 Frame = 0; Frame < Stretch.Num() / 2; ++Frame)
		{
			const double Sample = Sound[(Start + Frame) * 2];
			Alike += Sample * Stretch[Frame * 2];
			Power += Sample * Sample;
		}

		if (const double Likeness = Alike / FMath::Sqrt(FMath::Max(Power, 1e-20)); Likeness > Most)
		{
			Most = Likeness;
			Best = Start;
		}
	}

	return Best;
}

/**
 * Plays the stage on.
 */
void Run(const double Seconds)
{
	Rendered->Run(Seconds, [this](const double Frame) {
		Perihelion::FStandInLauncher::Turn();
		Stage->Tick(static_cast<float>(Frame));
		Lights.Add({.Frame = Rendered->Rendered(), .Seconds = Perihelion::Opening::LengthSeconds - Stage->GetState().OpeningSecondsLeft});
	});
}

/**
 * How long a whole opening is played for, seconds: until the hall has rung out.
 */
static constexpr double WholeSeconds = Perihelion::Opening::LengthSeconds + 6.0;

/**
 * Plays a whole opening, announced or not, with so many requests ending as it starts.
 */
FPlayed Whole(const FString& Announcement, const int32 Requests)
{
	Open();
	Start(Announcement);
	Settle(Requests);
	Run(WholeSeconds);

	return Close();
}

/**
 * The opening without an announcement, played once for all tests.
 */
const FPlayed& PlainOpening()
{
	if (!Unannounced)
	{
		Unannounced = Whole(FString(), 0);
	}

	return *Unannounced;
}

/**
 * An opening that was played into its greeting, held for a while and played on.
 */
struct FHeld
{
	/**
	 * What was heard and seen.
	 */
	FPlayed Played;

	/**
	 * The frame of sound it was held at.
	 */
	int32 Hold = 0;

	/**
	 * The one it went on at.
	 */
	int32 On = 0;

	/**
	 * How long the opening had played through the hold, seconds.
	 */
	double Stood = 0.0;
};

/**
 * Plays an opening into its greeting, announced or not, with so many requests
 * having ended as it starts, holds it for a while and plays it on.
 */
FHeld HeldInGreeting(const FString& Announcement, const int32 Requests)
{
	using namespace Perihelion;

	FHeld Held;
	Open();
	Start(Announcement);
	Settle(Requests);
	Run(FOpeningVoice::MomentOf(AnnouncementFetch::EPart::Greeting) + 0.5);
	Held.Hold = Rendered->Rendered();
	Stage->SetTransport({.bIsPlaying = false});
	Run(1.5);
	Held.Stood = Opening::LengthSeconds - Stage->GetState().OpeningSecondsLeft;
	Held.On = Rendered->Rendered();
	Stage->SetTransport({.bIsPlaying = true});
	Run(3.0);
	Held.Played = Close();

	return Held;
}

/**
 * The opening without an announcement that is held so, played once for all tests.
 */
TOptional<FPlayed> UnannouncedHeld;

/**
 * Gives it, and plays it where no test has yet.
 */
const FPlayed& PlainHeld()
{
	if (!UnannouncedHeld)
	{
		UnannouncedHeld = HeldInGreeting(FString(), 0).Played;
	}

	return *UnannouncedHeld;
}

/**
 * Checks that a tone starts with the light at a moment of the opening, within a frame of the picture, after silence,
 * and has its pitch. Gives the frame of sound it starts at.
 */
int32 TestSpoken(const TCHAR* const What, const FPlayed& Played, const TConstArrayView<float> Voice, const double Moment, const double Pitch)
{
	using namespace Perihelion;

	const int32 Due = Played.FrameAt(Moment);
	const float Before = SoundSamples::Peak(Voice, Due - Rate / 5, Due - Rate / 50);
	const TOptional<int32> First = SoundSamples::FirstLouder(Voice, FMath::Max(4.0f * Before, 0.01f), Due - Rate / 5);

	if (!TestTrue(FString::Printf(TEXT("%s is heard"), What), First.IsSet()))
	{
		return Due;
	}

	TestEqual(FString::Printf(TEXT("%s: where the light stands as it starts, seconds"), What), Played.LightAt(*First), Moment, FRenderedSound::FrameSeconds);
	TestEqual(FString::Printf(TEXT("%s: its pitch, Hz"), What), SoundSamples::Pitch(Voice, *First, *First + Rate / 5), Pitch, 0.05 * Pitch);

	return *First;
}

/**
 * Plays an opening whose greeting comes only some seconds after its moment, or before it, and whose welcome is there
 * from the start. Checks that the welcome is spoken, and nothing before it.
 */
void TestGreetingLeftOut(const double After)
{
	using namespace Perihelion;
	using AnnouncementFetch::EPart;

	Launcher->Hold(PathOf(Id, EPart::Greeting));
	Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, 0.5));
	Open();
	Start(Id);
	Settle(1);
	Run(FOpeningVoice::MomentOf(EPart::Greeting) + After);
	Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));
	Settle(2);
	Run(WholeSeconds - FOpeningVoice::MomentOf(EPart::Greeting) - After);
	const FPlayed Announced = Close();
	const TArray<float> Voice = Announced.Over(PlainOpening());

	const int32 Welcome = TestSpoken(TEXT("The welcome"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Welcome), 660.0);
	TestEqual(TEXT("Nothing is spoken before the welcome"), SoundSamples::Peak(Voice, 0, Welcome - Rate / 100), 0.0f);
}

/**
 * Where somebody laid out announcements of the Launcher's own voice for an ear: a folder for each, named as its sound
 * is to be, with its `greeting.wav` and its `welcome.wav`. The checks of a pull request find none.
 */
static FString HeardVoices()
{
	return FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Agent/voices"));
}

/**
 * The first frame of a voice's part that is heard, from a fifth of a second before its moment on, and the frame after
 * its last loud sample: the voice itself is far louder than what the hall answers.
 */
static TPair<int32, int32> SpokenBetween(const FPlayed& Played, const TConstArrayView<float> Voice, const double Moment, const double Longest)
{
	const int32 Due = Played.FrameAt(Moment);
	const int32 Last = FMath::Min(Due + FMath::RoundToInt32((Longest + 0.5) * Rate), Voice.Num() / 2);
	const int32 First = Perihelion::SoundSamples::FirstLouder(Voice, 0.01f, Due - Rate / 5).Get(Due);
	const float Peak = Perihelion::SoundSamples::Peak(Voice, First, Last);
	int32 End = First;

	for (int32 Frame = First; Frame < Last; ++Frame)
	{
		if (FMath::Abs(Voice[Frame * 2]) > 0.25f * Peak)
		{
			End = Frame + 1;
		}
	}

	return {First, End};
}

/**
 * Says how a part of the real voice was heard: when, for how long, how loud beside
 * the bed, and whether it is told from the bed in the tones words are told by.
 */
void TellSpoken(const TCHAR* const What, const FPlayed& Announced, const FPlayed& Bed, const TConstArrayView<float> Voice, const double Moment, const double Longest)
{
	using namespace Perihelion;

	const auto [First, End] = SpokenBetween(Announced, Voice, Moment, Longest);
	TestTrue(FString::Printf(TEXT("%s is heard"), What), End > First);
	TestEqual(FString::Printf(TEXT("%s: where the light stands as it starts, seconds"), What), Announced.LightAt(First), Moment, 0.2);

	const TArray<float> VoiceInItsTones = SoundSamples::Band(Voice, 300.0, 3400.0);
	const TArray<float> BedInItsTones = SoundSamples::Band(Bed.Samples, 300.0, 3400.0);
	AddInfo(FString::Printf(TEXT("%s starts with the light at %.3f s (its moment is %.3f s) and its last loud sample is %.2f s later. Mean levels meanwhile, dB of full scale at the Floor View: the voice %.1f, the bed %.1f; between 300 and 3,400 Hz the "
								 "voice %.1f, the bed %.1f. The voice's loudest sample is at %.1f dB, and the loudest of all that is heard meanwhile at %.1f dB."),
		What, Announced.LightAt(First), Moment, static_cast<double>(End - First) / Rate, SoundSamples::Decibels(Voice, First, End), SoundSamples::Decibels(Bed.Samples, First, End), SoundSamples::Decibels(VoiceInItsTones, First, End),
		SoundSamples::Decibels(BedInItsTones, First, End), 20.0 * FMath::LogX(10.0f, SoundSamples::Peak(Voice, First, End)), 20.0 * FMath::LogX(10.0f, SoundSamples::Peak(Announced.Samples, First, End))));
}

END_DEFINE_SPEC(FOpeningVoiceSpec)

void FOpeningVoiceSpec::Define()
{
	using namespace Perihelion;
	using AnnouncementFetch::EPart;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A stage that no longer wants a part hangs up on it, and the engine's server then
		// says that its answer was not sent: always on Linux, and seldom on a Mac.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, *FString::FromInt(Port));
	});

	AfterEach([this]() {
		if (Stage)
		{
			Close();
		}

		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, TEXT(""));
		Launcher.Reset();
	});

	It(TEXT("speaks the greeting and the welcome at their beats, from the PA, into the hall"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 0.5));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, 0.5));
		const FPlayed Announced = Whole(Id, 2);
		const TArray<float> Voice = Announced.Over(PlainOpening());

		TestTrue(TEXT("The light moves as it does without a voice"), Announced.Lights == PlainOpening().Lights);
		const int32 Greeting = TestSpoken(TEXT("The greeting"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Greeting), 440.0);
		TestSpoken(TEXT("The welcome"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Welcome), 660.0);
		TestEqual(TEXT("Nothing is spoken before the greeting"), SoundSamples::Peak(Voice, 0, Greeting - Rate / 100), 0.0f);

		const double Spoken = SoundSamples::Decibels(Voice, Greeting + Rate / 10, Greeting + 4 * Rate / 10);
		const double Answered = SoundSamples::Decibels(Voice, Greeting + 7 * Rate / 10, Greeting + 8 * Rate / 10);
		AddInfo(FString::Printf(TEXT("The greeting is heard at %.1f dB of full scale; 0.2 s after its end the hall answers at %.1f dB"), Spoken, Answered));
		TestTrue(TEXT("It is heard well"), Spoken > -30.0);
		TestTrue(TEXT("The hall answers it, under it"), Answered < Spoken - 6.0 && Answered > Spoken - 30.0);
	});

	It(TEXT("is heard over the bed, which keeps under it in the tones words are told by, and never clips at the Launcher's own level"), [this]() {
		// Something like speech, as long as a greeting is and as the
		// longest welcome is, at the level the Launcher's voice has.
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Speech(1.4));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Speech(OpeningSound::LongestWelcomeSeconds));
		const FPlayed Announced = Whole(Id, 2);
		const FPlayed& Bed = PlainOpening();
		const TArray<float> Voice = Announced.Over(Bed);
		const FString File = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Agent/opening-sound.wav"));
		TestTrue(TEXT("What was rendered is kept for an ear"), SoundSamples::Save(Announced.Samples, File));

		const int32 Welcome = Announced.FrameAt(FOpeningVoice::MomentOf(EPart::Welcome));
		const float SpokenPeak = SoundSamples::Peak(Voice, Welcome, Voice.Num() / 2);
		// The voice itself is far louder than what the hall answers, so its last loud sample is where it ends.
		int32 End = Welcome;

		for (int32 Frame = Welcome; Frame < Voice.Num() / 2; ++Frame)
		{
			if (FMath::Abs(Voice[Frame * 2]) > 0.5f * SpokenPeak)
			{
				End = Frame;
			}
		}

		const int32 Dark = Announced.FrameAt(Opening::BlackBeat * 60.0 / Score::Tempo);
		const double Spoken = SoundSamples::Decibels(Voice, Welcome, End);
		const double Under = SoundSamples::Decibels(Bed.Samples, Welcome, End);
		const double InItsTones = SoundSamples::Decibels(SoundSamples::Band(Bed.Samples, 300.0, 3400.0), Welcome, End);
		const float Loudest = SoundSamples::Peak(Announced.Samples, 0, Announced.Samples.Num() / 2);
		const float WhileSpoken = SoundSamples::Peak(Announced.Samples, Announced.FrameAt(FOpeningVoice::MomentOf(EPart::Greeting)), End);
		AddInfo(FString::Printf(TEXT("Mean levels while the welcome is spoken, dB of full scale at the Floor View: the voice %.1f, the bed %.1f, the bed between 300 and 3,400 Hz %.1f. The loudest sample while the voice speaks is at %.1f dB, and of the whole "
									 "opening at %.1f dB. The file is %s"),
			Spoken, Under, InItsTones, 20.0 * FMath::LogX(10.0f, WhileSpoken), 20.0 * FMath::LogX(10.0f, Loudest), *File));

		// The name strikes while the welcome is spoken, in tones far below its words'.
		TestTrue(TEXT("The voice is over the bed"), Spoken > Under);
		TestTrue(TEXT("The bed is far under it in the tones words are told by"), InItsTones < Spoken - 20.0);
		AddInfo(FString::Printf(TEXT("The longest welcome's last loud sample is heard %.2f s after its first, and %.2f s before the dark"), static_cast<double>(End - Welcome) / Rate, static_cast<double>(Dark - End) / Rate));
		TestEqual(TEXT("How long the longest welcome is heard for, seconds"), static_cast<double>(End - Welcome) / Rate, OpeningSound::LongestWelcomeSeconds, 0.25);
		TestTrue(TEXT("It has ended before the dark, by three seconds and more"), Dark - End > 3 * Rate);
		// At the Floor View, with a voice as loud as the Launcher's.
		// What holds for any voice at any View is another test's.
		TestTrue(TEXT("Nothing clips, with 3 dB of room"), Loudest < 0.708f);
	});

	It(TEXT("is answered by the brass a breath after its own last word, and by none before"), [this]() {
		// A welcome that says nothing, so that all it changes in what is heard is when the brass comes.
		constexpr double Seconds = 3.0;
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Silence(1.0));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Silence(Seconds));
		const FPlayed Announced = Whole(Id, 2);
		const TArray<float> Moved = Announced.Over(PlainOpening());
		const double Ends = FOpeningVoice::MomentOf(EPart::Welcome) + Seconds;
		const double Comes = OpeningSound::AnswerAt(Ends);
		TestEqual(TEXT("When it comes, seconds"), Comes, Ends + 0.155, 1e-6);
		TestEqual(TEXT("The loudest that is changed before it"), SoundSamples::Peak(Moved, 0, Announced.FrameAt(Comes - 0.02)), 0.0f);
		TestTrue(TEXT("It swells from there"), SoundSamples::Peak(Moved, Announced.FrameAt(Comes), Announced.FrameAt(Comes + 1.5)) > 0.01f);
	});

	// The Launcher's own voice, where its files were laid out: what a film of
	// the opening is heard with, and how loud the real voice is beside the bed.
	TArray<FString> Heard;
	IFileManager::Get().IterateDirectory(*HeardVoices(), [&Heard](const TCHAR* const Path, const bool bIsFolder) {
		if (bIsFolder)
		{
			Heard.Add(FPaths::GetCleanFilename(Path));
		}

		return true;
	});
	Heard.Sort();

	for (const FString& Name : Heard)
	{
		It(FString::Printf(TEXT("is rendered with the files of the Launcher's own voice laid out as %s, kept for an ear and measured"), *Name), [this, Name]() {
			TArray<uint8> Greeting;
			TArray<uint8> Welcome;
			const bool bAreRead = FFileHelper::LoadFileToArray(Greeting, *(HeardVoices() / Name / TEXT("greeting.wav"))) && FFileHelper::LoadFileToArray(Welcome, *(HeardVoices() / Name / TEXT("welcome.wav")));

			if (!TestTrue(TEXT("Both files are there"), bAreRead))
			{
				return;
			}

			Launcher->Serve(PathOf(Id, EPart::Greeting), Greeting);
			Launcher->Serve(PathOf(Id, EPart::Welcome), Welcome);
			const FPlayed Announced = Whole(Id, 2);
			const FPlayed& Bed = PlainOpening();
			const TArray<float> Voice = Announced.Over(Bed);

			TestTrue(TEXT("The light moves as it does without a voice"), Announced.Lights == Bed.Lights);
			// A greeting is over before the welcome starts, which the same difference holds too.
			TellSpoken(TEXT("The greeting"), Announced, Bed, Voice, FOpeningVoice::MomentOf(EPart::Greeting), FOpeningVoice::MomentOf(EPart::Welcome) - FOpeningVoice::MomentOf(EPart::Greeting) - 1.0);
			TellSpoken(TEXT("The welcome"), Announced, Bed, Voice, FOpeningVoice::MomentOf(EPart::Welcome), SoundClips::OfWav(Welcome, AnnouncementFetch::LongestSeconds).GetValue().Seconds());

			// The sound is kept from the frame the opening's first moment
			// is heard at, so a film that starts there plays beside it.
			const int32 Moved = Announced.FrameAt(UE_DOUBLE_SMALL_NUMBER);
			const int32 Start = FMath::Max(Moved - FMath::RoundToInt32(Announced.LightAt(Moved) * Rate), 0);
			const int32 Hit = Announced.FrameAt(Opening::LengthSeconds);
			const float Loudest = SoundSamples::Peak(Announced.Samples, 0, Announced.Samples.Num() / 2);
			const FString File = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Agent") / Name + TEXT("-sound.wav"));
			TestTrue(TEXT("What was rendered is kept for an ear"), SoundSamples::Save(TConstArrayView<float>(Announced.Samples).RightChop(Start * 2), File));
			AddInfo(FString::Printf(TEXT("The opening's first moment is heard at frame %d of what was rendered, and the show's first beat %.3f s after it. The loudest sample of all is at %.1f dB of full scale. The file is %s"), Start,
				static_cast<double>(Hit - Start) / Rate, 20.0 * FMath::LogX(10.0f, Loudest), *File));
			TestTrue(TEXT("Nothing clips"), Loudest < 1.0f);
		});
	}

	It(TEXT("is the same with softened flashes"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 0.5));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, 0.5));
		const FPlayed Full = Whole(Id, 2);
		Open();
		Stage->SetFlashes({.bAreSoftened = true});
		Start(Id);
		Settle(4);
		Run(WholeSeconds);
		const FPlayed Softened = Close();

		TestTrue(TEXT("Every sample"), Softened.Samples == Full.Samples);
	});

	It(TEXT("leaves out a part that comes after its moment, speaks the other, and says so once"), [this]() {
		AddExpectedMessagePlain(TEXT("without the greeting of its announcement: it was not there in time"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		TestGreetingLeftOut(0.3);
	});

	It(TEXT("leaves out a part that comes too shortly before its moment to be spoken from its start, and says so once"), [this]() {
		AddExpectedMessagePlain(TEXT("without the greeting of its announcement: it was not there in time"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		TestGreetingLeftOut(-0.1);
	});

	It(TEXT("leaves out a part the Launcher refuses and one that is no sound, and the opening is as long as ever"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), {}, EHttpServerResponseCodes::NotFound);
		Launcher->Serve(PathOf(Id, EPart::Welcome), {'<', 'h', 't', 'm', 'l', '>'});
		AddExpectedMessagePlain(TEXT("without the greeting of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		const FPlayed Announced = Whole(Id, 2);

		TestTrue(TEXT("The light moves as it does without a voice"), Announced.Lights == PlainOpening().Lights);
		TestEqual(TEXT("How long the opening takes, seconds"), static_cast<double>(Announced.FrameAt(Opening::LengthSeconds)) / Rate, Opening::LengthSeconds, 0.1);
		TestTrue(TEXT("Every sample is as without a voice"), Announced.Samples == PlainOpening().Samples);
	});

	It(TEXT("never waits for a part that does not come, and says once that it did not"), [this]() {
		Launcher->Hold(PathOf(Id, EPart::Greeting));
		Launcher->Hold(PathOf(Id, EPart::Welcome));
		AddExpectedMessagePlain(TEXT("without the greeting of its announcement: it was not there in time"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement: it was not there in time"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		const FPlayed Announced = Whole(Id, 0);

		TestTrue(TEXT("The light moves as it does without a voice"), Announced.Lights == PlainOpening().Lights);
		TestTrue(TEXT("Every sample is as without a voice"), Announced.Samples == PlainOpening().Samples);
	});

	It(TEXT("speaks nothing where no Launcher started the stage, and says so"), [this]() {
		FPlatformMisc::SetEnvironmentVar(FileFetch::PortVariable, TEXT(""));
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 0.5));
		AddExpectedMessagePlain(TEXT("no Launcher has told the stage where to ask"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		const FPlayed Announced = Whole(Id, 0);

		TestTrue(TEXT("Every sample is as without a voice"), Announced.Samples == PlainOpening().Samples);
	});

	It(TEXT("speaks nothing of an earlier show's announcement in a show that is started over it"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 2.0));
		Launcher->Hold(PathOf(Id, EPart::Welcome));

		/**
		 * Plays a show into its greeting, starts another without an announcement, and has the first one's welcome
		 * come only then. Gives the frame of sound the other started at, too.
		 */
		const auto Twice = [this](const FString& First) {
			Open();
			Start(First);
			Settle(First.IsEmpty() ? 0 : 1);
			Run(FOpeningVoice::MomentOf(EPart::Greeting) + 0.3);
			const int32 Again = Rendered->Rendered();
			Start(FString());
			Run(1.0);
			Launcher->Answer(FStandInLauncher::Tone(660.0, 0.5));
			Settle(First.IsEmpty() ? 0 : 2);
			Run(Opening::LengthSeconds);

			return MakeTuple(Close(), Again);
		};

		const TTuple<FPlayed, int32> Announced = Twice(Id);
		const TArray<float> Voice = Announced.Key.Over(Twice(FString()).Key);
		const int32 Again = Announced.Value;
		const double Spoken = SoundSamples::Decibels(Voice, Again - Rate / 5, Again - Rate / 50);
		const int32 Greeting = Announced.Key.FrameAt(FOpeningVoice::MomentOf(EPart::Greeting), Again + Rate);
		AddInfo(FString::Printf(TEXT("The first greeting is heard at %.1f dB of full scale"), Spoken));

		TestTrue(TEXT("The first show's greeting is heard until the second starts"), Spoken > -30.0);
		TestTrue(TEXT("It ends without a click"), SoundSamples::LargestStep(Voice, Again - Rate / 100, Again + Rate / 10) <= 1.5f * SoundSamples::LargestStep(Voice, Again - Rate / 5, Again - Rate / 100));
		TestTrue(TEXT("Only the hall is heard of it then"), SoundSamples::Decibels(Voice, Again + Rate / 5, Again + 3 * Rate / 10) < Spoken - 6.0);
		TestTrue(TEXT("The second show's greeting comes"), Greeting > Again + 10 * Rate && Greeting < Voice.Num() / 2);
		TestTrue(TEXT("Nothing is spoken in the second show"), SoundSamples::Decibels(Voice, Greeting - Rate / 10, Voice.Num() / 2) < Spoken - 60.0);
	});

	It(TEXT("speaks a second show's own announcement alone"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 2.0));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, 2.0));
		Launcher->Serve(PathOf(Second, EPart::Greeting), FStandInLauncher::Tone(880.0, 0.2));
		Launcher->Serve(PathOf(Second, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);

		/**
		 * Plays a show into its greeting, and then another to its welcome's
		 * end. Gives the frame of sound the other started at, too.
		 */
		const auto Twice = [this](const FString& First, const FString& Then) {
			Open();
			Start(First);
			Settle(First.IsEmpty() ? 0 : 2);
			Run(FOpeningVoice::MomentOf(EPart::Greeting) + 0.3);
			const int32 Again = Rendered->Rendered();
			Start(Then);
			Settle(Then.IsEmpty() ? 0 : 4);
			Run(FOpeningVoice::MomentOf(EPart::Welcome) + 3.0);

			return MakeTuple(Close(), Again);
		};

		const TTuple<FPlayed, int32> Announced = Twice(Id, Second);
		const TArray<float> Voice = Announced.Key.Over(Twice(FString(), FString()).Key);
		const int32 Again = Announced.Value;
		const int32 Due = Announced.Key.FrameAt(FOpeningVoice::MomentOf(EPart::Greeting), Again + Rate);
		const TOptional<int32> First = SoundSamples::FirstLouder(Voice, 0.01f, Due - Rate / 5);

		if (!TestTrue(TEXT("The second greeting is heard"), First.IsSet()))
		{
			return;
		}

		const double Spoken = SoundSamples::Decibels(Voice, *First, *First + Rate / 5);
		const int32 Welcome = Announced.Key.FrameAt(FOpeningVoice::MomentOf(EPart::Welcome), Again + Rate);
		TestEqual(TEXT("Where the light stands as it starts, seconds"), Announced.Key.LightAt(*First), FOpeningVoice::MomentOf(EPart::Greeting), FRenderedSound::FrameSeconds);
		TestEqual(TEXT("Its pitch is the second announcement's, Hz"), SoundSamples::Pitch(Voice, *First, *First + Rate / 5), 880.0, 44.0);
		TestTrue(TEXT("It ends where the second's does, well before the first's would"), SoundSamples::Decibels(Voice, *First + 9 * Rate / 10, *First + 12 * Rate / 10) < Spoken - 12.0);
		TestTrue(TEXT("No welcome is spoken, as the second has none"), SoundSamples::Decibels(Voice, Welcome + Rate / 10, Welcome + Rate) < Spoken - 30.0);
	});

	It(TEXT("ends with a skip, without a click, and speaks nothing after"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 2.0));
		Launcher->Hold(PathOf(Id, EPart::Welcome));

		/**
		 * Plays a show into its greeting, skips the rest, and has the
		 * welcome come only then. Gives the frame of sound of the skip, too.
		 */
		const auto Skipped = [this](const FString& Announcement) {
			Open();
			Start(Announcement);
			Settle(Announcement.IsEmpty() ? 0 : 1);
			Run(FOpeningVoice::MomentOf(EPart::Greeting) + 0.5);
			const int32 Skip = Rendered->Rendered();
			Stage->SkipOpening({});
			Run(0.5);
			Launcher->Answer(FStandInLauncher::Tone(660.0, 0.5));
			Settle(Announcement.IsEmpty() ? 0 : 2);
			Run(9.5);

			return MakeTuple(Close(), Skip);
		};

		const TTuple<FPlayed, int32> Announced = Skipped(Id);
		const TArray<float> Voice = Announced.Key.Over(Skipped(FString()).Key);
		const int32 Skip = Announced.Value;
		const double Spoken = SoundSamples::Decibels(Voice, Skip - Rate / 5, Skip - Rate / 50);
		AddInfo(FString::Printf(TEXT("The greeting is heard at %.1f dB of full scale until the skip"), Spoken));

		TestTrue(TEXT("The greeting is heard until the skip"), Spoken > -30.0);
		TestTrue(TEXT("It ends without a click"), SoundSamples::LargestStep(Voice, Skip - Rate / 100, Skip + Rate / 10) <= 1.5f * SoundSamples::LargestStep(Voice, Skip - Rate / 5, Skip - Rate / 100));
		TestTrue(TEXT("Only the hall is heard of it then"), SoundSamples::Decibels(Voice, Skip + Rate / 5, Skip + 3 * Rate / 10) < Spoken - 6.0);
		TestTrue(TEXT("Nothing is spoken after"), SoundSamples::Decibels(Voice, Skip + 8 * Rate, Voice.Num() / 2) < Spoken - 60.0);
	});

	It(TEXT("holds with the opening, and goes on where it stood"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 2.0));
		Launcher->Serve(PathOf(Id, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		const FHeld Announced = HeldInGreeting(Id, 2);
		const TArray<float> Voice = Announced.Played.Over(PlainHeld());
		const int32 Hold = Announced.Hold;
		const int32 On = Announced.On;
		const double Spoken = SoundSamples::Decibels(Voice, Hold - Rate / 5, Hold - Rate / 50);
		AddInfo(FString::Printf(TEXT("The greeting is heard at %.1f dB of full scale until it is held"), Spoken));

		TestTrue(TEXT("The greeting is heard until it is held"), Spoken > -30.0);
		TestTrue(TEXT("It is held without a click"), SoundSamples::LargestStep(Voice, Hold - Rate / 100, Hold + Rate / 10) <= 1.5f * SoundSamples::LargestStep(Voice, Hold - Rate / 5, Hold - Rate / 100));
		TestTrue(TEXT("Only the hall is heard while it is held"), SoundSamples::Decibels(Voice, Hold + Rate / 2, On) < Spoken - 10.0);
		TestTrue(TEXT("It goes on without a click"), SoundSamples::LargestStep(Voice, On, On + Rate / 10) <= 1.5f * SoundSamples::LargestStep(Voice, Hold - Rate / 5, Hold - Rate / 100));
	});

	It(TEXT("goes on after a hold at the sample the light stands at, within the two blocks a run takes to start"), [this]() {
		// A noise, so that where the voice stands can be read from any stretch of it.
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Noise(2.0));
		Launcher->Serve(PathOf(Id, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);
		const FPlayed Through = Whole(Id, 2);
		const TArray<float> Unbroken = Through.Over(PlainOpening());
		const FHeld Announced = HeldInGreeting(Id, 4);
		const TArray<float> Voice = Announced.Played.Over(PlainHeld());
		const int32 On = Announced.On;
		const TOptional<int32> First = SoundSamples::FirstLouder(Unbroken, 1e-4f);

		if (!TestTrue(TEXT("The greeting is heard in the show that is not held"), First.IsSet()))
		{
			return;
		}

		// A stretch of a twentieth of a second, taken once the run has started and faded in.
		constexpr int32 Later = 1200;
		const TConstArrayView<float> Stretch = MakeArrayView(Voice).Mid((On + Later) * 2, 2400 * 2);
		const int32 Found = FoundAt(Stretch, Unbroken, *First, *First + 2 * Rate - 2400);
		// The frame of the greeting that is heard as the stretch
		// begins, and the one the light stood at through the hold.
		const int32 Heard = Found - *First;
		const int32 Stood = FMath::RoundToInt32((Announced.Stood - FOpeningVoice::MomentOf(EPart::Greeting)) * Rate);
		const int32 Off = Heard - Later - Stood;
		AddInfo(FString::Printf(TEXT("The light stood %.4f s into the greeting; the run that goes on starts %d frames of sound after it was asked for"), static_cast<double>(Stood) / Rate, -Off));

		// A run starts within two blocks of being asked for, and the mixer smears a start by a few samples.
		TestTrue(FString::Printf(TEXT("The voice goes on at the frame the light stood at: %d frames off"), Off), Off <= 16 && Off >= -2 * FRenderedSound::BlockFrames - 16);
		const int32 End = On + Later - Heard + 2 * Rate;
		const double Spoken = SoundSamples::Decibels(Voice, On + Later, End - Rate / 10);
		TestTrue(TEXT("Only the hall is heard once its two seconds are through"), SoundSamples::Decibels(Voice, End + Rate / 5, End + 3 * Rate / 10) < Spoken - 6.0);
	});

	It(TEXT("speaks a part that comes a second before its beat while the opening plays, and leaves all before it as it was"), [this]() {
		Launcher->Hold(PathOf(Id, EPart::Greeting));
		Launcher->Serve(PathOf(Id, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		Open();
		Start(Id);
		Settle(1);
		Run(FOpeningVoice::MomentOf(EPart::Greeting) - 1.0);
		TestEqual(TEXT("The requests that wait"), Launcher->Held(), 1);
		Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));
		Settle(2);
		Run(WholeSeconds - FOpeningVoice::MomentOf(EPart::Greeting) + 1.0);
		const FPlayed Announced = Close();
		const TArray<float> Voice = Announced.Over(PlainOpening());

		// Played in two stretches, which may round to a frame of the picture more or less than one does.
		const int32 Frames = FMath::Min(Announced.Lights.Num(), PlainOpening().Lights.Num());
		TestTrue(TEXT("As many frames of the picture as without a voice, within one"), FMath::Abs(Announced.Lights.Num() - PlainOpening().Lights.Num()) <= 1);
		TestTrue(TEXT("The light moves as it does without a voice"), TArray<FLight>(MakeArrayView(Announced.Lights).Left(Frames)) == TArray<FLight>(MakeArrayView(PlainOpening().Lights).Left(Frames)));
		const int32 Greeting = TestSpoken(TEXT("The greeting"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Greeting), 440.0);
		TestEqual(TEXT("Every sample before it is as without a voice"), SoundSamples::Peak(Voice, 0, Greeting - Rate / 100), 0.0f);
		const double Spoken = SoundSamples::Decibels(Voice, Greeting + Rate / 10, Greeting + 4 * Rate / 10);
		TestTrue(TEXT("It is heard whole, and only the hall after its half second"), Spoken > -30.0 && SoundSamples::Decibels(Voice, Greeting + 7 * Rate / 10, Greeting + 8 * Rate / 10) < Spoken - 6.0);
	});

	It(TEXT("speaks a part whole that comes while the opening is held before its beat"), [this]() {
		Launcher->Hold(PathOf(Id, EPart::Greeting));
		Launcher->Serve(PathOf(Id, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);

		/**
		 * Plays a show to two seconds before its greeting, holds it, has the greeting come and plays it on.
		 */
		const auto Held = [this](const FString& Announcement) {
			Open();
			Start(Announcement);
			Settle(Announcement.IsEmpty() ? 0 : 1);
			Run(FOpeningVoice::MomentOf(EPart::Greeting) - 2.0);
			Stage->SetTransport({.bIsPlaying = false});
			Run(0.5);
			Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));
			Settle(Announcement.IsEmpty() ? 0 : 2);
			Run(0.5);
			Stage->SetTransport({.bIsPlaying = true});
			Run(4.0);

			return Close();
		};

		const FPlayed Announced = Held(Id);
		const TArray<float> Voice = Announced.Over(Held(FString()));
		const int32 Greeting = TestSpoken(TEXT("The greeting"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Greeting), 440.0);
		TestEqual(TEXT("Nothing is spoken before it, held or not"), SoundSamples::Peak(Voice, 0, Greeting - Rate / 100), 0.0f);
		const double Spoken = SoundSamples::Decibels(Voice, Greeting + Rate / 10, Greeting + 4 * Rate / 10);
		TestTrue(TEXT("It is heard whole, and only the hall after its half second"), Spoken > -30.0 && SoundSamples::Decibels(Voice, Greeting + 7 * Rate / 10, Greeting + 8 * Rate / 10) < Spoken - 6.0);
	});

	It(TEXT("leaves out a greeting that would run into the welcome and a welcome longer than the bed leaves room for, and says how long each is"), [this]() {
		// Each by one frame of the Launcher's 24,000 a second.
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, FOpeningVoice::LongestOf(EPart::Greeting) + 1.0 / 24000.0));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, FOpeningVoice::LongestOf(EPart::Welcome) + 1.0 / 24000.0));
		AddExpectedMessagePlain(TEXT("without the greeting of its announcement: it lasts 3750.04 ms, and the opening has room for 3750.00 ms."), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		AddExpectedMessagePlain(TEXT("without the welcome of its announcement: it lasts 5250.04 ms, and the opening has room for 5250.00 ms."), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		const FPlayed Announced = Whole(Id, 2);

		TestEqual(TEXT("How long a welcome may last, seconds: what the bed leaves room for, and a quarter over"), FOpeningVoice::LongestOf(EPart::Welcome), OpeningSound::LongestWelcomeSeconds + OpeningSound::WelcomeToleranceSeconds);
		TestEqual(TEXT("The room the bed leaves ends that long after the welcome's beat, seconds"), OpeningSound::Marks().Spoken, FOpeningVoice::MomentOf(EPart::Welcome) + OpeningSound::LongestWelcomeSeconds);
		TestTrue(TEXT("Every sample is as without a voice"), Announced.Samples == PlainOpening().Samples);
	});

	It(TEXT("speaks a greeting and a welcome that are as long as they may be"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, FOpeningVoice::LongestOf(EPart::Greeting)));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Tone(660.0, FOpeningVoice::LongestOf(EPart::Welcome)));
		const FPlayed Announced = Whole(Id, 2);
		const TArray<float> Voice = Announced.Over(PlainOpening());

		TestSpoken(TEXT("The greeting"), Announced, Voice, FOpeningVoice::MomentOf(EPart::Greeting), 440.0);
		const int32 Welcome = Announced.FrameAt(FOpeningVoice::MomentOf(EPart::Welcome));
		// The greeting ends as the welcome begins, so the welcome is told by its pitch.
		TestEqual(TEXT("The welcome's pitch a second into it, Hz"), SoundSamples::Pitch(Voice, Welcome + Rate, Welcome + 2 * Rate), 660.0, 33.0);
	});

	It(TEXT("keeps 3 dB of room under full scale at every View, with both parts as long as they may be and as loud as the Launcher makes them"), [this]() {
		Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Speech(FOpeningVoice::LongestOf(EPart::Greeting)));
		Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Speech(FOpeningVoice::LongestOf(EPart::Welcome)));
		const UEnum* const Views = StaticEnum<EPerihelionView>();
		float Loudest = 0.0f;
		FString Told;

		for (int32 Index = 0; Index < Views->NumEnums() - 1; ++Index)
		{
			Open();
			Stage->SetView({.View = static_cast<EPerihelionView>(Views->GetValueByIndex(Index))});
			Start(Id);
			Settle(2 * (Index + 1));
			Run(WholeSeconds);
			const FPlayed Announced = Close();
			const float Peak = SoundSamples::Peak(Announced.Samples, 0, Announced.Samples.Num() / 2);
			const float Speaking = SoundSamples::Peak(Announced.Samples, Announced.FrameAt(FOpeningVoice::MomentOf(EPart::Greeting)), Announced.FrameAt(Opening::BlackBeat * 60.0 / Score::Tempo));
			Told += FString::Printf(TEXT("%s%s %.1f (%.1f while the voice speaks)"), Index == 0 ? TEXT("") : TEXT(", "), *Views->GetNameStringByIndex(Index), 20.0 * FMath::LogX(10.0f, Peak), 20.0 * FMath::LogX(10.0f, Speaking));
			Loudest = FMath::Max(Loudest, Peak);
		}

		AddInfo(FString::Printf(TEXT("The loudest sample of the opening with the longest voice there can be, dB of full scale: %s"), *Told));
		TestTrue(TEXT("3 dB under full scale at every View"), Loudest < 0.708f);
	});

	Describe(TEXT("by itself, with a worker the test runs"), [this]() {
		It(TEXT("makes a part ready away from the game thread, at the output's rate, and for nobody once it is let go"), [this]() {
			Launcher->Serve(PathOf(Id, EPart::Greeting), FStandInLauncher::Tone(440.0, 0.5));
			Launcher->Serve(PathOf(Id, EPart::Welcome), {}, EHttpServerResponseCodes::NotFound);
			AddExpectedMessagePlain(TEXT("without the welcome of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);
			AddExpectedMessagePlain(TEXT("without the greeting of its announcement: it was made ready for another output"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
			TArray<TUniqueFunction<void()>> Handed;
			TUniquePtr<FOpeningVoice> Voice = MakeUnique<FOpeningVoice>(Port, [&Handed](TUniqueFunction<void()>&& Work) {
				Handed.Add(MoveTemp(Work));
			});

			/**
			 * Waits until so many pieces of work were handed over in all and the
			 * last of them is all that is awaited, and checks that it is so.
			 */
			const auto IsHanded = [this, &Handed](const int32 Count) {
				FStandInLauncher::Work([&Handed, Count]() {
					return Handed.Num() >= Count && FOpeningVoice::Awaited() == 1;
				});

				return TestEqual(TEXT("The work that was handed over: the greeting's, once for every announcement"), Handed.Num(), Count) && TestEqual(TEXT("The parts that are awaited while it waits"), FOpeningVoice::Awaited(), 1);
			};

			Voice->Announce(Id, 48000);

			if (!IsHanded(1))
			{
				return;
			}

			TestEqual(TEXT("The parts that are ready while the work waits"), Voice->Due(0.0, 48000).Num(), 0);
			Handed[0]();
			const TArray<FSoundCue> Ready = Voice->Due(0.0, 48000);

			if (TestEqual(TEXT("The parts that are ready once it is done"), Ready.Num(), 1))
			{
				TestEqual(TEXT("Its rate"), Ready[0].Clip->SampleRate, 48000);
				TestEqual(TEXT("How long it lasts, seconds"), Ready[0].Clip->Seconds(), 0.5, 0.002);
				TestEqual(TEXT("When it is heard, seconds"), Ready[0].Seconds, FOpeningVoice::MomentOf(EPart::Greeting));
				TestEqual(TEXT("How loud it is"), Ready[0].Gain, FOpeningVoice::Gain);
			}

			// Made ready for one output and asked for at another's rate.
			Voice->Announce(Id, 48000);

			if (!IsHanded(2))
			{
				return;
			}

			Handed[1]();
			TestEqual(TEXT("The parts that are handed to an output of another rate"), Voice->Due(0.0, 44100).Num(), 0);

			// Let go while the work waits, and gone before it is done.
			Voice->Announce(Id, 48000);

			if (!IsHanded(3))
			{
				return;
			}

			Voice->Drop();
			Handed[2]();
			TestEqual(TEXT("The parts of an announcement that was let go"), Voice->Due(0.0, 48000).Num(), 0);
			Voice->Announce(Id, 48000);

			if (!IsHanded(4))
			{
				return;
			}

			Voice.Reset();
			Handed[3]();
			TestEqual(TEXT("The parts that are awaited once all work is done"), FOpeningVoice::Awaited(), 0);
		});

		It(TEXT("makes the longest welcome ready, and says how long that took"), [this]() {
			Launcher->Serve(PathOf(Id, EPart::Greeting), {}, EHttpServerResponseCodes::NotFound);
			Launcher->Serve(PathOf(Id, EPart::Welcome), FStandInLauncher::Speech(FOpeningVoice::LongestOf(EPart::Welcome)));
			AddExpectedMessagePlain(TEXT("without the greeting of its announcement"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
			TArray<TUniqueFunction<void()>> Handed;
			FOpeningVoice Voice(Port, [&Handed](TUniqueFunction<void()>&& Work) {
				Handed.Add(MoveTemp(Work));
			});
			Voice.Announce(Id, 48000);
			FStandInLauncher::Work([&Handed]() {
				return Handed.Num() >= 1 && FOpeningVoice::Awaited() == 1;
			});

			if (!TestEqual(TEXT("The work that was handed over"), Handed.Num(), 1))
			{
				return;
			}

			const double Began = FPlatformTime::Seconds();
			Handed[0]();
			const double Took = FPlatformTime::Seconds() - Began;
			// A figure for the reader and no bound: how long it takes is the machine's, and it is off the game thread.
			AddInfo(FString::Printf(TEXT("A welcome of %.2f s at 24,000 frames a second is brought to 48,000 in %.1f ms"), FOpeningVoice::LongestOf(EPart::Welcome), 1000.0 * Took));

			TestEqual(TEXT("The parts that are ready"), Voice.Due(0.0, 48000).Num(), 1);
		});

		It(TEXT("has the engine's tasks do the work, on another thread than the game's"), [this]() {
			std::atomic<bool> bIsDone = false;
			std::atomic<bool> bWasGameThread = true;
			SoundWorkers::OnTasks()([&bIsDone, &bWasGameThread]() {
				bWasGameThread = IsInGameThread();
				bIsDone = true;
			});
			FStandInLauncher::Work([&bIsDone]() {
				return bIsDone.load();
			});

			// Not left before the work is done, which holds what stands here.
			while (!bIsDone)
			{
				FPlatformProcess::Yield();
			}

			TestFalse(TEXT("The work was done on the game thread"), bWasGameThread.load());
		});

		It(TEXT("asks for nothing in a world that has no audio device to speak from"), [this]() {
			Launcher->Hold(PathOf(Id, EPart::Greeting));
			Launcher->Hold(PathOf(Id, EPart::Welcome));
			UWorld* const Mute = UWorld::CreateWorld(EWorldType::Game, false, TEXT("NoDevice"));
			Mute->InitializeActorsForPlay(FURL());
			UPerihelionHallSoundComponent* const Pa = NewObject<UPerihelionHallSoundComponent>(Mute->SpawnActor<AActor>());
			Pa->RegisterComponent();
			Pa->Open();
			TestFalse(TEXT("The PA has a rate"), Pa->Rate().IsSet());

			{
				FSoundConductor Conductor(*Pa, {}, Port);
				Conductor.Announce(Id);
				// A fetch is awaited from the call that asks for it.
				TestEqual(TEXT("The parts that are awaited"), FOpeningVoice::Awaited(), 0);
			}

			Pa->Close();
			Mute->DestroyWorld(false);
		});
	});
}

#endif
