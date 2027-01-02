#include "Misc/AutomationTest.h"

#include "Audio.h"
#include "HAL/PlatformMemory.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "HttpServerModule.h"

#include "HallSound/ShowLoader.h"
#include "HallSound/SoundClip.h"
#include "Score/ShowLimits.h"
#include "StandInLauncher.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The list of tracks a show is played to, and the two of them that are ready.
 */
BEGIN_DEFINE_SPEC(FShowLoaderSpec, "Perihelion.ShowLoader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rate of the output, frames a second.
 */
static constexpr int32 Rate = 48000;

/**
 * The port a test serves tracks on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47810;

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * The loader.
 */
TUniquePtr<Perihelion::FShowLoader> Loader;

/**
 * A track's ID, by its number, 0 to 9.
 */
static FString IdOf(const int32 Number)
{
	return FString::ChrN(64, static_cast<TCHAR>(TEXT('0') + Number));
}

/**
 * The path its sound is asked for at.
 */
static FString PathOf(const int32 Number)
{
	return FString::Printf(TEXT("/tracks/%s/sound.wav"), *IdOf(Number));
}

/**
 * A list of tracks by their numbers, with the same pause after each, seconds.
 */
static FPerihelionShowLoad ListOf(const TArray<int32>& Numbers, const TOptional<double> PauseSeconds = {})
{
	FPerihelionShowLoad List;

	for (const int32 Number : Numbers)
	{
		List.Tracks.Add({.Track = IdOf(Number), .PauseSeconds = PauseSeconds});
	}

	return List;
}

/**
 * A file that comes whole, of a sound that breaks off long before the end its head names.
 */
static TArray<uint8> BrokenOff()
{
	TArray<uint8> File = Perihelion::FStandInLauncher::Tone(440.0, 4.0);
	File.SetNum(File.Num() / 2);

	return File;
}

/**
 * Serves the tracks 1 to 4, each a tenth of a second longer than the one before, from 0.5 s on.
 */
void ServeFour() const
{
	for (int32 Number = 1; Number <= 4; ++Number)
	{
		Launcher->Serve(PathOf(Number), Perihelion::FStandInLauncher::Tone(440.0, 0.4 + 0.1 * Number));
	}
}

/**
 * Has the loader work until something holds, and gives the last landing meanwhile.
 */
TOptional<Perihelion::FTrackLanding> Until(const TFunctionRef<bool()>& IsDone, const bool bIsOver = false) const
{
	TOptional<Perihelion::FTrackLanding> Last;
	Perihelion::FStandInLauncher::Work([this, &IsDone, &Last, bIsOver]() {
		if (TOptional<Perihelion::FTrackLanding> Landing = Loader->Take(bIsOver))
		{
			Last = MoveTemp(Landing);
		}

		return IsDone();
	});

	return Last;
}

/**
 * Has it work until nothing is on its way.
 */
TOptional<Perihelion::FTrackLanding> Settled(const bool bIsOver = false) const
{
	return Until([this]() {
		const FPerihelionShowState State = Loader->State();

		return !State.bIsLoading && !State.JumpingToIndex && (!State.NextIndex || State.bIsNextReady);
	}, bIsOver);
}

/**
 * Takes a list and has it settle.
 */
TOptional<Perihelion::FTrackLanding> Load(const FPerihelionShowLoad& List) const
{
	Loader->Load(List, Rate);

	return Settled();
}

/**
 * Expects the loader to stand at a place, with another next.
 */
void TestStands(const TCHAR* const When, const int32 Place, const int32 Next)
{
	TestEqual(FString::Printf(TEXT("The place of the track that plays %s"), When), Loader->State().TrackIndex.Get(INDEX_NONE), Place);
	TestEqual(FString::Printf(TEXT("The place of the next %s"), When), Loader->State().NextIndex.Get(INDEX_NONE), Next);
}

END_DEFINE_SPEC(FShowLoaderSpec)

void FShowLoaderSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		Loader = MakeUnique<FShowLoader>(Port);
		// A fetch that has enough, or is no longer wanted, hangs up, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
	});

	AfterEach([this]() {
		Loader.Reset();
		Launcher.Reset();
	});

	It(TEXT("plays a list from its first track, and has the next ready and no third"), [this]() {
		ServeFour();
		const TOptional<FTrackLanding> First = Load(ListOf({1, 2, 3}, 2.0));

		if (!TestTrue(TEXT("The first lands"), First && First->Track.Sound.Clip))
		{
			return;
		}

		TestTrue(TEXT("It begins the show, by no jump"), !First->bDoesFollow && !First->Jump);
		TestStands(TEXT("at first"), 0, 1);
		TestEqual(TEXT("How long the show is, seconds, without the pause after the last"), Loader->ShowLengthSeconds(), 0.5 + 2.0 + 0.6 + 2.0 + 0.7, 1e-9);
		TestEqual(TEXT("When the third starts, seconds"), Loader->State().Tracks[2].StartSeconds, 5.1, 1e-9);

		const TWeakPtr<const FSoundClip> Old = First->Track.Sound.Clip;
		const TOptional<FNextTrack> Next = Loader->Next();
		TestTrue(TEXT("The second is ready, after its pause"), Next && Next->Track && Next->PauseSeconds == 2.0);
		TestEqual(TEXT("How long the second is, seconds"), Next && Next->Track ? Next->Track->SoundSeconds : 0.0, 0.6, 1e-9);
		Loader->Turn();
		TestStands(TEXT("after the turn"), 1, 2);
		TestTrue(TEXT("The state tells its track"), Loader->TrackState().Loaded == IdOf(2));
		TestFalse(TEXT("The third is not there at once"), Loader->State().bIsNextReady);
		TestFalse(TEXT("A turn is no landing"), Settled().IsSet());
		TestTrue(TEXT("The third is ready"), Loader->State().bIsNextReady);
		TestTrue(TEXT("The loader holds the first no longer"), Old.Pin().GetSharedReferenceCount() <= 2);
		Loader->Turn();
		TestStands(TEXT("at the end"), 2, INDEX_NONE);
		TestFalse(TEXT("Nothing follows the last"), Loader->Next().IsSet());
	});

	It(TEXT("refuses a list that is too long or cannot be read, whole, and plays the old one on"), [this]() {
		AddExpectedMessagePlain(TEXT("The list of Tracks is not taken"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);
		ServeFour();
		Load(ListOf({1, 2}));
		const FPerihelionShowState Before = Loader->State();

		TestFalse(TEXT("Nothing lands of one with a track that is not there"), Load(ListOf({3, 9})).IsSet());
		TestTrue(TEXT("It says which track"), Loader->State().Failure.StartsWith(TEXT("Tracks[1]")));
		TestTrue(TEXT("The old list stays"), Loader->State().Tracks == Before.Tracks);
		TestStands(TEXT("as before"), 0, 1);

		TestFalse(TEXT("Nothing lands of one that is too long"), Load(ListOf({3, 4}, ShowLimits::LongestShowSeconds - 1.4)).IsSet());
		TestTrue(TEXT("It says how long one may be"), Loader->State().Failure.Contains(TEXT("5400 s")));
		TestTrue(TEXT("The old list stays again"), Loader->State().Tracks == Before.Tracks);

		TestTrue(TEXT("One of exactly the longest is taken"), Load(ListOf({3, 4}, ShowLimits::LongestShowSeconds - 1.5)).IsSet());
		TestTrue(TEXT("And says no failure"), Loader->State().Failure.IsEmpty());
		TestEqual(TEXT("It is as long as a show may be, seconds"), Loader->ShowLengthSeconds(), ShowLimits::LongestShowSeconds, 1e-6);
	});

	It(TEXT("leaves out a track that fails once the show plays, says why, and tries it again for a jump"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
		ServeFour();
		// Its head says how long it is, so the list is taken, and it fails once it is loaded.
		Launcher->Serve(PathOf(5), BrokenOff());
		Load(ListOf({1, 5, 2}));
		TestStands(TEXT("with the second left out"), 0, 2);
		TestFalse(TEXT("It says why"), Loader->State().Tracks[1].Failure.IsEmpty());
		TestTrue(TEXT("The one after it is ready"), Loader->State().bIsNextReady);
		TestTrue(TEXT("What plays has not failed"), Loader->TrackState().Failure.IsEmpty());

		TestTrue(TEXT("A jump to it is taken"), Loader->Jump({.TrackIndex = 1}));
		TestEqual(TEXT("It is on its way"), Loader->State().JumpingToIndex.Get(INDEX_NONE), 1);
		TestFalse(TEXT("It does not land"), Settled().IsSet());
		TestStands(TEXT("after that jump"), 0, 2);

		TestTrue(TEXT("A jump to the one after it is taken"), Loader->Jump({.TrackIndex = 2}));
		const TOptional<FTrackLanding> Third = Settled();
		TestEqual(TEXT("It starts where it would had the show played up to it, seconds"), Third ? Third->StartsAt : -1.0, 0.5, 1e-9);

		Load(ListOf({1, 5}));
		TestStands(TEXT("where only that comes"), 0, INDEX_NONE);
		TestFalse(TEXT("So the show ends with the first"), Loader->Next().IsSet());
	});

	It(TEXT("plays the track on that plays where a new list has it, and replaces what comes after"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Turn();
		Settled();
		TestFalse(TEXT("Nothing lands"), Load(ListOf({4, 2, 1}, 1.0)).IsSet());
		TestStands(TEXT("in the new list"), 1, 2);
		TestEqual(TEXT("The pause after it, seconds"), Loader->Next() ? Loader->Next()->PauseSeconds : 0.0, 1.0, 1e-9);
		TestEqual(TEXT("How long what comes is, seconds"), Loader->Next() && Loader->Next()->Track ? Loader->Next()->Track->SoundSeconds : 0.0, 0.5, 1e-9);

		const TOptional<FTrackLanding> Other = Load(ListOf({3, 4}));
		TestTrue(TEXT("The first of a list without it lands"), Other && Other->bIsOfNewList && !Other->bDoesFollow && !Other->Jump);
		TestStands(TEXT("in that"), 0, 1);

		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(4)}, Rate);
		TestTrue(TEXT("One track alone lands"), Settled().IsSet());
		TestStands(TEXT("with one alone"), 0, INDEX_NONE);
		TestEqual(TEXT("It is the whole show"), Loader->Num(), 1);
		TestTrue(TEXT("One was loaded"), Loader->Unload());
		TestTrue(TEXT("Then there is nothing to say"), Loader->State() == FPerihelionShowState());
	});

	It(TEXT("has the track of a jump and of a new start come while the other plays"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		TestFalse(TEXT("A jump in the track that plays is the desk's"), Loader->Jump({.TrackIndex = 0, .Seconds = 0.2}));
		TestTrue(TEXT("One to the third is not"), Loader->Jump({.TrackIndex = 2, .Seconds = 0.3, .bIsPlaying = true}));
		TestFalse(TEXT("A pause meanwhile is the desk's"), Loader->Jump({.bIsPlaying = false}));
		const TOptional<FTrackLanding> Third = Settled();

		if (TestTrue(TEXT("It lands by the jump"), Third && Third->Jump && Third->bDoesFollow))
		{
			TestEqual(TEXT("At its moment, seconds"), Third->Jump->Transport.Seconds.Get(0.0), 0.3, 1e-9);
			TestFalse(TEXT("Held as the last command said"), Third->Jump->Transport.bIsPlaying);
			TestEqual(TEXT("After the two before it, seconds of the show"), Third->StartsAt, 1.1, 1e-9);
		}

		TestStands(TEXT("after the jump"), 2, INDEX_NONE);
		TestTrue(TEXT("A new start is taken"), Loader->StartOver({.bHasOpening = true}, {.bIsPlaying = true}));
		const TOptional<FTrackLanding> First = Settled();
		TestTrue(TEXT("The first lands, for the opening"), First && First->Jump && First->Jump->Start && First->Jump->Start->bHasOpening && !First->bDoesFollow);
		TestEqual(TEXT("At the show's first second"), First ? First->StartsAt : -1.0, 0.0, 1e-9);
		TestStands(TEXT("after the start"), 0, 1);
	});

	It(TEXT("starts a shorter list at its first track where it comes while a new start passes over tracks that failed"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
		ServeFour();

		for (const int32 Broken : {5, 6})
		{
			Launcher->Serve(PathOf(Broken), BrokenOff());
		}

		Load(ListOf({5, 6, 1}));
		TestStands(TEXT("with the first two left out"), 2, INDEX_NONE);
		TestTrue(TEXT("A new start is taken"), Loader->StartOver({.bHasOpening = true}, {.bIsPlaying = true}));
		Until([this]() {
			return Loader->State().JumpingToIndex.Get(INDEX_NONE) == 1;
		});
		TestEqual(TEXT("It has passed over the first"), Loader->State().JumpingToIndex.Get(INDEX_NONE), 1);
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(1)}, Rate);
		const TOptional<FTrackLanding> Landing = Settled();
		TestTrue(TEXT("The one track starts the show"), Landing && Landing->Jump && Landing->Jump->Start && !Landing->bDoesFollow);
		TestStands(TEXT("in the shorter list"), 0, INDEX_NONE);
	});

	It(TEXT("takes a jump that waits along into a new list, to its track or to the start of the first"), [this]() {
		ServeFour();

		/**
		 * A list that comes while a jump to the old one's third waits, and the place it lands at.
		 */
		struct FCase
		{
			/**
			 * The tracks of the old list.
			 */
			TArray<int32> Old;

			/**
			 * The tracks of the new one.
			 */
			TArray<int32> New;

			/**
			 * The place in the new one.
			 */
			int32 Lands = 0;

			/**
			 * Whether the new one has the track.
			 */
			bool bHasIt = true;
		};

		for (const FCase& Case : TArray<FCase>{{{1, 2, 3}, {1, 3}, 1}, {{1, 2, 3}, {4, 3}, 1}, {{1, 2, 3}, {4, 2}, 0, false}, {{1, 2, 1, 3}, {1, 2, 1, 4}, 2}})
		{
			Loader->Unload();
			Load(ListOf(Case.Old));
			Loader->Load(ListOf(Case.New), Rate);

			if (Case.New[0] == 4)
			{
				Until([this]() {
					return !Loader->TrackState().Fetching.IsEmpty();
				});
			}

			TestTrue(TEXT("The jump is taken"), Loader->Jump({.TrackIndex = 2, .Seconds = 0.3, .bIsPlaying = false, .Rate = 0.5}));
			const TOptional<FTrackLanding> Landing = Until([this]() {
				return !Loader->State().bIsLoading && !Loader->IsJumping();
			});

			if (TestTrue(TEXT("It lands"), Landing && Landing->Jump))
			{
				TestEqual(TEXT("The place"), Loader->State().TrackIndex.Get(INDEX_NONE), Case.Lands);
				TestTrue(TEXT("The moment"), Landing->Jump->Transport.Seconds == (Case.bHasIt ? TOptional<double>(0.3) : TOptional<double>()));
				TestFalse(TEXT("It plays"), Landing->Jump->Transport.bIsPlaying);
				TestEqual(TEXT("The rate"), Landing->Jump->Transport.Rate.Get(1.0), 0.5);
			}
		}
	});

	It(TEXT("leaves the track that plays where it is as a new list lacks the one a jump waits for, and has the jump stay"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Jump({.TrackIndex = 2, .Seconds = 0.3, .bIsPlaying = false, .Rate = 0.5});
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(1)}, Rate);
		const TOptional<FTrackLanding> Landing = Settled();

		if (TestTrue(TEXT("It lands, to stay"), Landing && Landing->Jump && Landing->Jump->bStays))
		{
			TestFalse(TEXT("It plays"), Landing->Jump->Transport.bIsPlaying);
			TestEqual(TEXT("The rate"), Landing->Jump->Transport.Rate.Get(1.0), 0.5);
			TestFalse(TEXT("It goes to a moment"), Landing->Jump->Transport.Seconds.IsSet());
		}
	});

	It(TEXT("has a jump that was to stay go to the first track of a list that comes after that one"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Jump({.TrackIndex = 2, .Seconds = 0.3, .bIsPlaying = true});
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(1)}, Rate);
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(4)}, Rate);
		const TOptional<FTrackLanding> Landing = Settled();
		TestTrue(TEXT("It lands, and does not stay"), Landing && Landing->bIsOfNewList && Landing->Jump && !Landing->Jump->bStays);
	});

	It(TEXT("begins with the first beat of the score where a track that followed stands first as the show is over"), [this]() {
		ServeFour();
		Load(ListOf({1, 2}));
		Loader->Turn();
		Loader->Jump({.TrackIndex = 0, .bIsPlaying = true});
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(2)}, Rate);
		const TOptional<FTrackLanding> Landing = Settled(true);
		TestTrue(TEXT("It starts again, as no track that follows"), Landing && Landing->Jump && !Landing->Jump->bStays && !Landing->bDoesFollow);
	});

	It(TEXT("gives no track of the list before as the next of a new one, not for a frame"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Turn();
		Settled();
		const int32 Before = Launcher->Ended();
		const TArray<int32> Tracks{1, 2, 1, 4};
		Loader->Load(ListOf(Tracks), Rate);
		// The new list is measured by then, so it comes in before the jump into the old one lands.
		FStandInLauncher::Work([this, Before]() {
			return Launcher->Ended() >= Before + 3;
		});
		Loader->Jump({.TrackIndex = 2, .bIsPlaying = false});
		Loader->Take(false);
		const TOptional<FNextTrack> Next = Loader->Next();
		TestEqual(TEXT("The new list is in"), Loader->State().Tracks.Num(), 4);
		TestTrue(TEXT("What comes is the new list's, or not there yet"), Next && (!Next->Track || FMath::IsNearlyEqual(Next->Track->SoundSeconds, 0.5, 1e-6)));
	});

	It(TEXT("lets a jump have the last word over a start before it, as a new list comes in"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Load(ListOf({2, 1}), Rate);
		TestFalse(TEXT("The start is the desk's"), Loader->StartOver({}, {.bIsPlaying = true}));
		TestFalse(TEXT("And so is the jump"), Loader->Jump({.TrackIndex = 0, .Seconds = 0.2}));
		TestFalse(TEXT("Nothing lands"), Settled().IsSet());
		TestStands(TEXT("in the new list"), 1, INDEX_NONE);
	});

	It(TEXT("lets a jump have the last word over a start while the first track of the new list comes"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));
		Loader->Load(ListOf({4, 1}), Rate);
		Loader->StartOver({}, {.bIsPlaying = true});
		Until([this]() {
			return !Loader->TrackState().Fetching.IsEmpty();
		});
		TestFalse(TEXT("The jump is the desk's"), Loader->Jump({.TrackIndex = 0, .Seconds = 0.2}));
		TestFalse(TEXT("Nothing lands"), Settled().IsSet());
		TestStands(TEXT("in the new list"), 1, INDEX_NONE);
	});

	It(TEXT("begins with a new list by a start and the next act, though the old one's first track is there before it is measured"), [this]() {
		ServeFour();
		Load(ListOf({1, 2}));
		Loader->Turn();
		// At the end the first is made ready, which takes a few of these turns, so it is there at once.
		int32 Turns = 0;
		Until([&Turns]() {
			return ++Turns > 60;
		}, true);
		Loader->Load(ListOf({4, 1}), Rate);
		TestTrue(TEXT("The start waits"), Loader->StartOver({}, {.bIsPlaying = true}));
		TestTrue(TEXT("And the next act with it"), Loader->NextActAfterStart());
		const TOptional<FTrackLanding> Landing = Settled(true);
		TestTrue(TEXT("It lands once, with the next act to come"), Landing && Landing->Jump && Landing->Jump->Start && Landing->Jump->NextActs == 1);
		TestEqual(TEXT("The track, by its length in seconds"), Landing ? Landing->Track.SoundSeconds : 0.0, 0.8, 1e-6);
	});

	It(TEXT("begins a new list with its first track where a start comes after a jump, and keeps what it has of it where a jump comes"), [this]() {
		ServeFour();
		Load(ListOf({1, 2, 3}));

		/**
		 * Starts a new list, and jumps within the track that plays while the one at a place of it comes.
		 */
		const auto Comes = [this](const TArray<int32>& Tracks, const int32 Place) {
			Loader->Load(ListOf(Tracks), Rate);
			Loader->StartOver({}, {.bIsPlaying = true});
			Until([this, &Tracks, Place]() {
				return Loader->TrackState().Fetching == IdOf(Tracks[Place]);
			});
			Loader->Jump({.TrackIndex = 0, .Seconds = 0.2});
		};
		Comes({4, 1}, 0);
		Loader->StartOver({}, {.bIsPlaying = true});
		Settled();
		TestStands(TEXT("after the start"), 0, 1);

		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		Launcher->Serve(PathOf(5), BrokenOff());
		Comes({5, 3}, 1);
		Loader->Take(false);
		TestEqual(TEXT("What still comes"), Loader->TrackState().Fetching, IdOf(3));
		Settled();
		TestStands(TEXT("with the first left out"), 1, INDEX_NONE);
	});

	It(TEXT("names the music a next track was given last, where no score lies over it"), [this]() {
		ServeFour();
		FPerihelionShowLoad List = ListOf({1, 2});
		List.Tracks[1].Music = IdOf(8);
		Load(List);
		Until([this]() {
			return Loader->Next() && Loader->Next()->Track;
		});
		List.Tracks[1].Music = IdOf(9);
		Load(List);
		Loader->Jump({.TrackIndex = 1, .bIsPlaying = true});
		Until([this]() {
			return !Loader->IsJumping();
		});
		TestEqual(TEXT("The music"), Loader->State().Tracks[1].Music, IdOf(9));
	});

	It(TEXT("takes a list though the one before it failed while it was measured"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);

		for (const int32 Broken : {5, 6})
		{
			Launcher->Serve(PathOf(Broken), BrokenOff());
		}

		Launcher->Hold(PathOf(7));
		Loader->Load(ListOf({5, 6}), Rate);
		Until([this]() {
			return !Loader->TrackState().Fetching.IsEmpty();
		});
		Loader->Load(ListOf({7}), Rate);
		Until([this]() {
			return !Loader->State().Failure.IsEmpty();
		});
		TestTrue(FString::Printf(TEXT("The one before says why it cannot be played: %s"), *Loader->State().Failure), Loader->State().Failure.StartsWith(TEXT("None of its Tracks")));
		const TOptional<FTrackLanding> Landing = Until([this]() {
			Launcher->Answer(FStandInLauncher::Tone(440.0, 0.5));

			return !Loader->State().bIsLoading;
		});
		TestTrue(TEXT("The one after it lands"), Landing && Landing->bIsOfNewList);
		TestTrue(TEXT("And says no failure"), Loader->State().Failure.IsEmpty());
	});

	It(TEXT("names the score that plays where a changed one cannot be had"), [this]() {
		AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
		ServeFour();
		Load(ListOf({1, 2}));
		Loader->Load(FPerihelionTrackLoad{.Track = IdOf(1), .Music = IdOf(8), .Score = IdOf(9)}, Rate);
		Until([this]() {
			return !Loader->TrackState().FailedScore.IsEmpty();
		});
		TestTrue(TEXT("It was refused"), Loader->TrackState().FailedScore == IdOf(9));
		TestTrue(TEXT("The list names no score"), Loader->State().Tracks[0].Score.IsEmpty());
		TestTrue(TEXT("And no music"), Loader->State().Tracks[0].Music.IsEmpty());
	});

	It(TEXT("keeps the game thread free while two of the longest tracks at a CD's rate are fetched, read and converted"), [this]() {
		constexpr int32 FileRate = 44100;
		constexpr double MebiBytes = 1024.0 * 1024.0;

		{
			TArray<int16> Samples;
			Samples.SetNumUninitialized(static_cast<int32>(FTrackLoader::LongestSeconds) * FileRate * 2);

			for (int32 Sample = 0; Sample < Samples.Num(); ++Sample)
			{
				// A saw of 110 swings a second in each channel.
				Samples[Sample] = static_cast<int16>((Sample / 2 % 400) * 50 - 10000);
			}

			TArray<uint8> File;
			SerializeWaveFile(File, reinterpret_cast<const uint8*>(Samples.GetData()), static_cast<int32>(Samples.NumBytes()), 2, FileRate);
			Launcher->Serve(PathOf(1), File);
			Launcher->Serve(PathOf(2), File);
		}

		const uint64 Before = FPlatformMemory::GetStats().UsedPhysical;
		uint64 Most = Before;
		double Longest = 0.0;

		/**
		 * Does what the stage does in a frame, and keeps how long the longest took, seconds, and the most memory.
		 */
		const auto Timed = [&Longest, &Most](const TFunctionRef<void()>& Frame) {
			const double Began = FPlatformTime::Seconds();
			Frame();
			Longest = FMath::Max(Longest, FPlatformTime::Seconds() - Began);
			Most = FMath::Max(Most, FPlatformMemory::GetStats().UsedPhysical);
		};

		const double Asked = FPlatformTime::Seconds();
		Timed([this]() {
			Loader->Load(ListOf({1, 2, 1}), Rate);
		});

		/**
		 * Goes on until the next track is ready.
		 */
		const auto Await = [this, &Timed, Asked]() {
			while (!Loader->State().bIsNextReady && FPlatformTime::Seconds() - Asked < 90.0)
			{
				// What the server does is another program's work, and is not counted.
				FHttpServerModule::Get().Tick(0.01f);
				Timed([this]() {
					FHttpModule::Get().GetHttpManager().Tick(0.01f);
					Loader->Take(false);
				});
				FPlatformProcess::Sleep(0.001f);
			}
		};

		Await();
		Timed([this]() {
			Loader->Turn();
		});
		Await();
		TestTrue(TEXT("The third is ready behind the second"), Loader->State().bIsNextReady && Loader->State().TrackIndex == 1);
		AddInfo(FString::Printf(TEXT("Three tracks of a quarter of an hour one after another, two held at once, took %.1f s. The longest frame meanwhile is %.2f ms, and the process grew by %.0f MiB at most"), FPlatformTime::Seconds() - Asked, 1000.0 * Longest,
			static_cast<double>(Most - Before) / MebiBytes));
		// Far over what a frame needs on a busy machine, and far under the seconds the conversion takes.
		TestTrue(TEXT("No frame waits for a track"), Longest < 0.1);
	});
}

#endif
