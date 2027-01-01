#include "Misc/AutomationTest.h"

#include "HallSound/TrackLoader.h"
#include "StandInLauncher.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A Score on its way to the stage: with its track and its music or not at all, the
 * newest before any other, and a refusal that names the field and leaves what plays.
 */
BEGIN_DEFINE_SPEC(FScoreLoaderSpec, "Perihelion.ScoreLoader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves files on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47880;

/**
 * The ID of the first version of the Score.
 */
const FString First = FString::ChrN(64, TEXT('1'));

/**
 * The ID of the second.
 */
const FString Second = FString::ChrN(64, TEXT('2'));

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
 * The path a Score is asked for at.
 */
static FString PathOf(const FString& Score)
{
	return FString::Printf(TEXT("/scores/%s.json"), *Score);
}

/**
 * Serves the example whose music begins with an upbeat: its sound, its music and its Score under the first ID.
 */
void ServeExample()
{
	using namespace Perihelion;

	Track = ScoreExamples::Json(TEXT("moments.score.json"))->GetStringField(TEXT("Track"));
	Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *Track), FStandInLauncher::Tone(440.0, 0.5));
	Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Music), ScoreExamples::Bytes(TEXT("moments.music.json")));
	Launcher->Serve(PathOf(First), ScoreExamples::Bytes(TEXT("moments.score.json")));
}

/**
 * The example's Score with a value changed, as a file.
 */
static TArray<uint8> Changed(const TCHAR* const Path, const TCHAR* const Text)
{
	const TSharedRef<FJsonObject> Json = Perihelion::ScoreExamples::Json(TEXT("moments.score.json"));
	Perihelion::ScoreExamples::Set(Json, Path, Text);

	return Perihelion::ScoreExamples::BytesOf(Json);
}

/**
 * What a client sends to have a Score of the example play.
 */
FPerihelionTrackLoad Asking(const FString& Score) const
{
	return {.Track = Track, .Music = Music, .Score = Score};
}

/**
 * Waits until a loader has nothing on its way, and gives the last that became ready meanwhile.
 */
static TOptional<Perihelion::FTrack> Awaited(Perihelion::FTrackLoader& Loader)
{
	TOptional<Perihelion::FTrack> Came;
	Perihelion::FStandInLauncher::Work([&Loader, &Came]() {
		if (TOptional<Perihelion::FTrack> Taken = Loader.Take())
		{
			Came = MoveTemp(Taken);
		}

		return Loader.State().Fetching.IsEmpty();
	});

	return Came;
}

/**
 * Has the server and the loader take some turns, in which nothing is expected to come.
 */
static void PassTime()
{
	int32 Turns = 0;
	Perihelion::FStandInLauncher::Work([&Turns]() {
		return ++Turns > 60;
	});
}

END_DEFINE_SPEC(FScoreLoaderSpec)

void FScoreLoaderSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A loader that no longer wants a file hangs up on it, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
		ServeExample();
	});

	AfterEach([this]() {
		Launcher.Reset();
	});

	It(TEXT("asks for a music and a Score by their IDs"), [this]() {
		TestEqual(TEXT("The music's address"), FScoreLoader::AddressOfMusic(49152, Music).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/music/%s.json"), *Music));
		TestEqual(TEXT("The Score's address"), FScoreLoader::AddressOfScore(49152, First).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/scores/%s.json"), *First));
		TestFalse(TEXT("What is no ID has none"), FScoreLoader::AddressOfScore(49152, TEXTVIEW("../reports")).IsSet());
	});

	It(TEXT("hands a track over with the Score, as long as that is and with its sound where the music has it"), [this]() {
		FTrackLoader Loader(Port);
		Loader.Load(Asking(First), {});
		TestTrue(TEXT("Both are on their way"), Loader.State() == FPerihelionTrackState{.Fetching = Track, .FetchingScore = First});
		const TOptional<FTrack> Came = Awaited(Loader);
		TestTrue(TEXT("Both are loaded"), Loader.State() == FPerihelionTrackState{.Loaded = Track, .Music = Music, .Score = First});

		if (TestTrue(TEXT("They are handed over together"), Came && Came->Score))
		{
			TestEqual(TEXT("How long the show lasts, seconds"), Came->Seconds, ScoreExamples::LoadPair(TEXT("moments"))->LengthSeconds(), 1e-9);
			TestEqual(TEXT("Where the sound starts in it, seconds"), Came->Sound.StartsAt, 0.5, 1e-9);
		}
	});

	It(TEXT("fetches a changed Score alone, and takes over every Clip that stayed as it was"), [this]() {
		Launcher->Serve(PathOf(Second), Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.25")));
		FTrackLoader Loader(Port);
		Loader.Load(Asking(First), {});
		const TOptional<FTrack> Before = Awaited(Loader);
		const int32 Fetched = Launcher->Ended();
		Loader.Load(Asking(Second), {});
		const TOptional<FTrack> After = Awaited(Loader);

		if (TestTrue(TEXT("Both came"), Before && Before->Score && After && After->Score))
		{
			TestEqual(TEXT("The files that were fetched for the change"), Launcher->Ended() - Fetched, 1);
			TestTrue(TEXT("The sound is the one that plays"), After->Sound == Before->Sound);
			TestTrue(TEXT("Another Score plays"), After->Score != Before->Score);
			TestTrue(TEXT("The state names it"), Loader.State().Score == Second && Loader.State().Loaded == Track);
		}

		Loader.Load({.Track = Track}, {});
		const TOptional<FTrack> Bare = Awaited(Loader);
		TestTrue(TEXT("Without a Score the built-in Show plays to the track that is there"), Bare && !Bare->Score && Bare->Seconds == 0.5 && Bare->Sound.StartsAt == 0.0);
		TestEqual(TEXT("Nothing is fetched for that"), Launcher->Ended() - Fetched, 1);
	});

	It(TEXT("drops a Score that is still fetched as another is asked for"), [this]() {
		FTrackLoader Loader(Port);
		Loader.Load(Asking(First), {});
		Awaited(Loader);
		Launcher->Hold(PathOf(Second));
		Loader.Load(Asking(Second), {});
		FStandInLauncher::Work([this]() {
			return Launcher->Held() == 1;
		});
		const FString Third = FString::ChrN(64, TEXT('3'));
		Launcher->Serve(PathOf(Third), Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.5")));
		Loader.Load(Asking(Third), {});
		TestTrue(TEXT("The newest is handed over"), Awaited(Loader).IsSet() && Loader.State().Score == Third);
		Launcher->Answer(Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.25")));
		PassTime();
		TestFalse(TEXT("Nothing comes after it"), Loader.Take().IsSet());
		TestTrue(TEXT("The newest stays"), Loader.State() == FPerihelionTrackState{.Loaded = Track, .Music = Music, .Score = Third});
	});

	It(TEXT("keeps what plays where a Score or its music is refused or does not come, and names the field"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 4);
		const FString Unread = FString::ChrN(64, TEXT('4'));
		const FString Other = FString::ChrN(64, TEXT('b'));
		Launcher->Serve(PathOf(Second), Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("-1")));
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Other), ScoreExamples::Bytes(TEXT("short.music.json")));
		Launcher->Serve(FString::Printf(TEXT("/music/%s.json"), *Unread), ScoreExamples::BytesOf(ScoreExamples::Parsed(TEXT(R"({"Version":2})"))));
		FTrackLoader Loader(Port);
		Loader.Load(Asking(First), {});
		Awaited(Loader);

		/**
		 * Asks for what cannot be had, and expects the state to say why.
		 */
		const auto TestFails = [this, &Loader](const FPerihelionTrackLoad& Command, const TCHAR* const Says) {
			Loader.Load(Command, {});
			TestFalse(TEXT("None is handed over"), Awaited(Loader).IsSet());
			const FPerihelionTrackState& State = Loader.State();
			TestTrue(FString::Printf(TEXT("%s says %s"), *State.Failure, Says), State.Failure.Contains(Says));
			TestTrue(TEXT("It names what failed"), State.Failed == Track && State.FailedScore == *Command.Score);
			TestTrue(TEXT("What was loaded is loaded still"), State.Loaded == Track && State.Music == Music && State.Score == First);
		};

		TestFails(Asking(Second), TEXT("The Score is refused: Lanes[0].Clips[0].FadeInBeats"));
		TestFails(Asking(FString::ChrN(64, TEXT('5'))), TEXT("404"));
		TestFails({.Track = Track, .Music = Other, .Score = First}, TEXT("(same-track)"));
		TestFails({.Track = Track, .Music = Unread, .Score = First}, TEXT("The music is refused: Version"));

		Loader.Load(Asking(First), {});
		TestTrue(TEXT("Asked for again, what plays is all there is to say"), Loader.State() == FPerihelionTrackState{.Loaded = Track, .Music = Music, .Score = First});
	});

	It(TEXT("shows the newest Score it has whole while others follow it faster than they are made ready"), [this]() {
		TArray<TUniqueFunction<void()>> Handed;
		FScoreLoader Loader(Port, [&Handed](TUniqueFunction<void()>&& Work) {
			Handed.Add(MoveTemp(Work));
		});

		/**
		 * Asks for a Score and passes the time in which its files come.
		 */
		const auto AskFor = [this, &Loader](const FString& Score) {
			Loader.Load({.Track = Track, .Music = Music, .Score = Score});
			int32 Turns = 0;
			FStandInLauncher::Work([this, &Loader, &Turns]() {
				TestFalse(TEXT("Nothing has come yet"), Loader.Take().IsSet());

				return ++Turns > 60;
			});
		};

		const FString Third = FString::ChrN(64, TEXT('3'));
		Launcher->Serve(PathOf(Second), Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.25")));
		Launcher->Serve(PathOf(Third), Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.5")));

		AskFor(First);
		AskFor(Second);
		AskFor(Third);

		if (!TestEqual(TEXT("One is made ready at a time"), Handed.Num(), 1))
		{
			return;
		}

		Handed[0]();
		TOptional<FScoreLoader::FOutcome> Came = Loader.Take();
		TestTrue(TEXT("It comes, though two were asked for since"), Came && Came->Ids.Score == First && Came->Score.HasValue());

		if (!TestEqual(TEXT("The next is made ready"), Handed.Num(), 2))
		{
			return;
		}

		Handed[1]();
		Came = Loader.Take();
		TestTrue(TEXT("It is the newest, past the one between"), Came && Came->Ids.Score == Third && Came->Score.HasValue());

		AskFor(First);
		AskFor(Second);
		const int32 Fetched = Launcher->Ended();
		AskFor(First);
		TestEqual(TEXT("The one that is being made is not fetched again"), Launcher->Ended(), Fetched);
		Loader.Drop();
		AskFor(Second);

		if (!TestEqual(TEXT("One that was let go is waited for still"), Handed.Num(), 3))
		{
			return;
		}

		Handed[2]();
		TestFalse(TEXT("It does not come"), Loader.Take().IsSet());

		if (TestEqual(TEXT("The next begins"), Handed.Num(), 4))
		{
			Handed[3]();
			Came = Loader.Take();
			TestTrue(TEXT("And comes"), Came && Came->Ids.Score == Second && Came->Score.HasValue());
		}
	});

	It(TEXT("plays the Score that was named last where that was ready before its sound, and another was named in between"), [this]() {
		TUniqueFunction<void()> MakeSound;
		FTrackLoader Loader(Port, [&MakeSound](TUniqueFunction<void()>&& Work) {
			MakeSound = MoveTemp(Work);
		});

		/**
		 * Passes a time in which what is on its way comes, but for the sound.
		 */
		const auto PassWithoutSound = [this, &Loader]() {
			int32 Turns = 0;
			FStandInLauncher::Work([this, &Loader, &Turns]() {
				TestFalse(TEXT("Nothing is handed over without the sound"), Loader.Take().IsSet());

				return ++Turns > 60;
			});
		};

		const int32 Fetched = Launcher->Ended();
		Launcher->Hold(PathOf(Second));
		Loader.Load(Asking(First), {});
		FStandInLauncher::Work([this, Fetched]() {
			return Launcher->Ended() == Fetched + 3;
		});
		TestFalse(TEXT("The first is being made ready"), Loader.Take().IsSet());
		Loader.Load(Asking(Second), {});
		PassWithoutSound();
		Loader.Load(Asking(First), {});
		Launcher->Answer(Changed(TEXT("Lanes[0].Clips[0].FadeInBeats"), TEXT("0.25")));
		PassWithoutSound();

		if (TestTrue(TEXT("The sound has come"), static_cast<bool>(MakeSound)))
		{
			MakeSound();
			TestTrue(TEXT("The Score comes with it"), Awaited(Loader).IsSet());
			TestTrue(TEXT("It is the one that was named last"), Loader.State() == FPerihelionTrackState{.Loaded = Track, .Music = Music, .Score = First});
		}
	});

	It(TEXT("quotes the start of a long word of a refused Score alone"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		Launcher->Serve(PathOf(Second), Changed(TEXT("Lanes[0].Kind"), *(TEXT("\"") + FString::ChrN(100000, TEXT('x')) + TEXT("\""))));
		FTrackLoader Loader(Port);
		Loader.Load(Asking(Second), {});
		Awaited(Loader);
		TestTrue(TEXT("The field is named"), Loader.State().Failure.Contains(TEXT("Lanes[0].Kind is xxx")));
		TestTrue(TEXT("In a line or two"), Loader.State().Failure.Len() < 400);
	});

	It(TEXT("lets go of a Score with its track, wherever that has got to"), [this]() {
		FTrackLoader Loader(Port);
		Loader.Load(Asking(First), {});
		TestFalse(TEXT("None was loaded"), Loader.Unload());
		PassTime();
		TestFalse(TEXT("What comes after that is not handed over"), Loader.Take().IsSet());
		TestTrue(TEXT("There is nothing to say"), Loader.State() == FPerihelionTrackState());
	});
}

#endif
