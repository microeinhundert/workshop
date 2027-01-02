#include "Misc/AutomationTest.h"

#include "Audio.h"
#include "Engine/World.h"
#include "HAL/PlatformMisc.h"

#include "HallSound/FileFetch.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Stage/RemoteControlGuard.h"
#include "StandInLauncher.h"
#include "TestPart.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * A show to several tracks on the stage, from what a client sends to what the hall hears and the state says.
 */
BEGIN_DEFINE_SPEC(FStageShowSpec, "Perihelion.StageShow", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves tracks on: each its own, since the system holds one back for a while
 * after its use, and none of those of another part of the tests, which runs beside this one.
 */
int32 Port = 47300 + 50 * Perihelion::TestPart::Number();

/**
 * The pitches of the three tracks, Hz.
 */
static constexpr double Pitches[] = {330.0, 440.0, 660.0};

/**
 * How long each of them is, seconds.
 */
static constexpr double TrackSeconds = 3.0;

/**
 * The pause after the second, seconds.
 */
static constexpr double PauseSeconds = 4.0;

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
 * A track's ID, by its place among the three.
 */
static FString IdOf(const int32 Place)
{
	return FString::ChrN(64, static_cast<TCHAR>(TEXT('1') + Place));
}

/**
 * Serves a track.
 */
void Serve(const int32 Place, const TArray<uint8>& File) const
{
	Launcher->Serve(FString::Printf(TEXT("/tracks/%s/sound.wav"), *IdOf(Place)), File);
}

/**
 * The list of the three.
 */
static FPerihelionShowLoad Three()
{
	return {.Tracks = {{.Track = IdOf(0)}, {.Track = IdOf(1), .PauseSeconds = PauseSeconds}, {.Track = IdOf(2)}}};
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
 * Whether no track is on its way.
 */
bool IsSettled() const
{
	const FPerihelionStageState State = Stage->GetState();
	const FPerihelionShowState& Show = State.Show;
	// At the end the first is made ready in place of the next.
	const bool bIsNextThere = !Show.NextIndex || Show.bIsNextReady || State.Phase == EPerihelionPhase::Over;

	return !Show.bIsLoading && !Show.JumpingToIndex && bIsNextThere;
}

/**
 * Plays it on, held or not, until no track is on its way.
 */
void Settle() const
{
	// A track of a quarter of an hour takes longer to come than the stand-in works at once.
	for (int32 Round = 0; Round < 12 && !IsSettled(); ++Round)
	{
		Perihelion::FStandInLauncher::Work([this]() {
			Run(Perihelion::FRenderedSound::FrameSeconds);

			return IsSettled();
		});
	}
}

/**
 * Takes the list of the three, held at its start.
 */
void LoadThree() const
{
	for (int32 Place = 0; Place < 3; ++Place)
	{
		Serve(Place, Perihelion::FStandInLauncher::Tone(Pitches[Place], TrackSeconds));
	}

	Stage->LoadShow(Three());
	Settle();
}

/**
 * Expects the show to stand at a moment of a track and of the whole.
 */
void TestStands(const TCHAR* const When, const int32 Place, const double Seconds, const double ShowSeconds)
{
	const FPerihelionStageState State = Stage->GetState();
	TestEqual(FString::Printf(TEXT("The place of the track %s"), When), State.Show.TrackIndex.Get(INDEX_NONE), Place);
	TestEqual(FString::Printf(TEXT("The moment in it %s, seconds"), When), State.Seconds, Seconds, 0.05);
	TestEqual(FString::Printf(TEXT("The moment in the show %s, seconds"), When), State.ShowSeconds, ShowSeconds, 0.05);
}

/**
 * Expects the last quarter of a second to be a tone.
 */
void TestHears(const TCHAR* const When, const double Pitch)
{
	TestEqual(FString::Printf(TEXT("The pitch heard %s, Hz"), When), Perihelion::SoundSamples::Pitch(Rendered->Samples(), Rendered->Rendered() - 12000, Rendered->Rendered()), Pitch, 12.0);
}

/**
 * Sends the show every order of some commands at once, from where it stands, and expects what must always hold: the
 * last word on playing counts, the state names what is heard, and the show comes to its end. An order begins with one
 * of some commands, by their places among the ten. The last two, to play and to hold, leave nothing that waits.
 */
void TestOrders(const TCHAR* const From, const TConstArrayView<int32> Beginnings, const int32 Length)
{
	AddExpectedMessagePlain(TEXT("is not loaded"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
	LoadThree();
	// The fourth is in no list at first, and the fifth says how long it is and then breaks off.
	constexpr double PitchOfFourth = 550.0;
	constexpr int32 Broken = 4;
	Serve(3, Perihelion::FStandInLauncher::Tone(PitchOfFourth, TrackSeconds));
	TArray<uint8> File = Perihelion::FStandInLauncher::Tone(Pitches[0], TrackSeconds);
	File.SetNum(File.Num() / 2);
	Serve(Broken, File);

	/**
	 * Plays on until no track is on its way, or for five seconds of the clock, which is many times what one takes.
	 */
	const auto SettleSoon = [this]() {
		const double Until = FPlatformTime::Seconds() + 5.0;

		while (!IsSettled() && FPlatformTime::Seconds() < Until)
		{
			Run(Perihelion::FRenderedSound::FrameSeconds);
			FPlatformProcess::Sleep(0.002f);
		}
	};

	/**
	 * What the rules say of the show once the commands so far are carried out.
	 */
	struct FRules
	{
		/**
		 * Whether it plays; nothing where that hangs on a track that fails.
		 */
		TOptional<bool> bPlays;

		/**
		 * The track it is sent to, where the last command names one.
		 */
		FString Target;

		/**
		 * Whether the last command has it play, so it cannot be over.
		 */
		bool bIsToPlay = false;
	};

	/**
	 * A command, under the name a failure is told by.
	 */
	struct FCommand
	{
		/**
		 * The name.
		 */
		const TCHAR* Name;

		/**
		 * Sends it, and has the rules follow.
		 */
		TFunction<void(FRules&)> Send;
	};

	/**
	 * A command of the transport: to a place of the list, or to where the show is.
	 */
	const auto Transport = [this](const TOptional<int32> Place, const bool bPlays) {
		return [this, Place, bPlays](FRules& Rules) {
			const TArray<FPerihelionShowTrackState> Tracks = Stage->GetState().Show.Tracks;

			// The guard lets no jump past the end of the list through.
			if (Place && !Tracks.IsValidIndex(*Place))
			{
				return;
			}

			Stage->SetTransport({.TrackIndex = Place, .bIsPlaying = bPlays});
			const bool bFails = Place && Tracks[*Place].Track == IdOf(Broken);
			Rules = {.bPlays = bFails ? TOptional<bool>() : bPlays, .Target = Place && !bFails ? Tracks[*Place].Track : FString(), .bIsToPlay = bPlays && !bFails};
		};
	};

	/**
	 * A new list, of the tracks at some places among those that are served.
	 */
	const auto List = [this](const TArray<int32>& Places) {
		return [this, Places](FRules& Rules) {
			FPerihelionShowLoad Load;

			for (const int32 Place : Places)
			{
				Load.Tracks.Add({.Track = IdOf(Place), .PauseSeconds = Place == 1 ? PauseSeconds : TOptional<double>()});
			}

			Stage->LoadShow(Load);
			Rules.Target.Empty();
			Rules.bIsToPlay = false;
		};
	};

	const TArray<FCommand> Commands{
		{TEXT("jump to the first"), Transport(0, true)},
		{TEXT("jump to the third, held"), Transport(2, false)},
		{TEXT("start"),
			[this](FRules& Rules) {
		Stage->StartShow({.bHasOpening = false});
		Rules = {.bPlays = true, .bIsToPlay = true};
	}},
		{TEXT("next act"),
			[this](FRules& Rules) {
		const FPerihelionStageState State = Stage->GetState();
		// A show that is over plays again, but one that is sent somewhere plays or holds as that said.
		Rules.bPlays = State.Phase == EPerihelionPhase::Over && !State.Show.JumpingToIndex ? TOptional<bool>(true) : Rules.bPlays;
		Rules.Target.Empty();
		Rules.bIsToPlay = false;
		Stage->NextAct({});
	}},
		{TEXT("the second alone"),
			[this](FRules& Rules) {
		Stage->LoadTrack({.Track = IdOf(1)});
		Rules.Target.Empty();
		Rules.bIsToPlay = false;
	}},
		{TEXT("a list without the first"), List({1, 2})},
		{TEXT("a list that begins with a broken one"), List({Broken, 3, 0})},
		{TEXT("a list with one twice"), List({0, 1, 0, 3})},
		{TEXT("play"), Transport({}, true)},
		{TEXT("hold"), Transport({}, false)},
	};

	// The places a show has been played to its end from.
	TSet<FString> Ended;

	/**
	 * Checks the rules for the show as it stands, under the names of what led to it.
	 */
	const auto Check = [this, &Ended](const FString& Order, const FRules& Rules) {
		/**
		 * Says which rule is broken, and where the show stands. Whether it holds.
		 */
		const auto Holds = [this, &Order](const TCHAR* const Rule, const bool bHolds) {
			if (!bHolds)
			{
				const FPerihelionStageState State = Stage->GetState();
				AddError(FString::Printf(TEXT("%s: %s. It stands at place %d of %d, %.2f s, in phase %d, playing %d, jumping to %d, next %d, ready %d, loading %d"), *Order, Rule, State.Show.TrackIndex.Get(INDEX_NONE), State.Show.Tracks.Num(), State.Seconds,
					static_cast<int32>(State.Phase), State.bIsPlaying, State.Show.JumpingToIndex.Get(INDEX_NONE), State.Show.NextIndex.Get(INDEX_NONE), State.Show.bIsNextReady, State.Show.bIsLoading));
			}

			return bHolds;
		};
		const FPerihelionStageState State = Stage->GetState();

		if (!Holds(TEXT("every track is there in the end"), IsSettled()) || !Holds(TEXT("the track that plays is in the list"), State.Show.Tracks.IsValidIndex(State.Show.TrackIndex.Get(INDEX_NONE))))
		{
			return;
		}

		const FString Track = State.Show.Tracks[*State.Show.TrackIndex].Track;
		const bool bIsOver = State.Phase == EPerihelionPhase::Over;
		Holds(TEXT("a show that is to play is not over"), !bIsOver || !Rules.bIsToPlay);
		Holds(TEXT("the last word on playing holds"), bIsOver || !Rules.bPlays || *Rules.bPlays == State.bIsPlaying);
		// A list that was on its way as the jump came may lack its track.
		const bool bIsInList = State.Show.Tracks.ContainsByPredicate([&Rules](const FPerihelionShowTrackState& Each) {
			return Each.Track == Rules.Target;
		});
		Holds(TEXT("it is where it was sent to"), !bIsInList || Rules.Target == Track);

		if (bIsOver)
		{
			return;
		}

		Stage->SetTransport({.bIsPlaying = true});
		Run(0.4);
		const FPerihelionStageState Heard = Stage->GetState();
		const int32 Place = Heard.Show.TrackIndex.Get(INDEX_NONE);

		if (Heard.Phase == EPerihelionPhase::Show && Place == *State.Show.TrackIndex && Heard.Seconds > 0.35)
		{
			const int32 Number = static_cast<int32>(Track[0] - TEXT('1'));
			const double Pitch = Number == 3 ? PitchOfFourth : Pitches[Number];
			Holds(TEXT("the state names what is heard"), FMath::IsNearlyEqual(Perihelion::SoundSamples::Pitch(Rendered->Samples(), Rendered->Rendered() - 12000, Rendered->Rendered()), Pitch, 12.0));
		}

		// Every order is heard, but the way to the end is the same from the same place, and is gone once.
		FString Way = FString::Printf(TEXT("%d %d %d"), Place, static_cast<int32>(Heard.Phase), FMath::RoundToInt32(Heard.Seconds));

		for (const FPerihelionShowTrackState& Each : Heard.Show.Tracks)
		{
			Way += Each.Track[0];
		}

		bool bIsKnown = false;
		Ended.Add(Way, &bIsKnown);

		if (bIsKnown)
		{
			return;
		}

		Stage->SetTransport({.bIsPlaying = true, .Rate = 8.0});

		for (int32 Step = 0; Step < 40 && Stage->GetState().Phase != EPerihelionPhase::Over; ++Step)
		{
			Run(0.1);
		}

		Holds(TEXT("it comes to its end"), Stage->GetState().Phase == EPerihelionPhase::Over);
	};

	const int32 Orders = FMath::RoundToInt32(FMath::Pow(static_cast<double>(Commands.Num()), Length));
	const bool bIsOver = FCString::Strcmp(From, TEXT("over")) == 0;
	const bool bIsPause = FCString::Strcmp(From, TEXT("in the pause")) == 0;

	for (int32 Order = 0; Order < Orders; ++Order)
	{
		if (!Beginnings.Contains(Order % Commands.Num()))
		{
			continue;
		}

		Stage->UnloadTrack({});
		Stage->LoadShow(Three());
		SettleSoon();
		Stage->SetTransport({.TrackIndex = bIsOver ? 2 : 1, .Seconds = bIsOver || bIsPause ? TrackSeconds - 0.05 : 1.0, .bIsPlaying = true, .Rate = 1.0});
		SettleSoon();
		Run(0.2);
		FRules Rules{.bPlays = !bIsOver};
		FString Name = From;

		for (int32 Each = 0, Rest = Order; Each < Length; ++Each, Rest /= Commands.Num())
		{
			const FCommand& Command = Commands[Rest % Commands.Num()];
			Name += FString(TEXT(", ")) + Command.Name;
			Command.Send(Rules);
		}

		SettleSoon();
		Run(0.05);
		Check(Name, Rules);
	}
}

END_DEFINE_SPEC(FStageShowSpec)

void FStageShowSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Launcher = MakeUnique<FStandInLauncher>(++Port);
		TestTrue(TEXT("It listens"), Launcher->Listens());
		// A fetch that has enough, or is no longer wanted, hangs up, and the engine's server then may say so.
		AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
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

	It(TEXT("goes from track to track, dark and silent in the pause, and is over after the last"), [this]() {
		LoadThree();
		const double Length = 3.0 * TrackSeconds + PauseSeconds;
		TestEqual(TEXT("How long the show is, seconds"), Stage->GetState().ShowLengthSeconds, Length, 1e-9);
		TestEqual(TEXT("How long its first track is, seconds"), Stage->GetState().LengthSeconds, TrackSeconds, 1e-9);

		Stage->StartShow({.bHasOpening = false});
		Run(2.0);
		TestStands(TEXT("in the first"), 0, 2.0, 2.0);
		TestHears(TEXT("in the first"), Pitches[0]);

		Run(2.5);
		TestStands(TEXT("in the second"), 1, 1.5, 4.5);
		TestHears(TEXT("in the second"), Pitches[1]);

		Run(2.0);
		TestTrue(TEXT("Then it is in the pause"), Stage->GetState().Phase == EPerihelionPhase::Pause);
		TestTrue(TEXT("Which plays"), Stage->GetState().bIsPlaying);
		TestStands(TEXT("in the pause"), 1, TrackSeconds, 6.5);

		// The hall has rung out by then.
		Run(3.0);
		TestTrue(TEXT("It is silent"), Rendered->Peak(Rendered->Rendered() - 12000, Rendered->Rendered()) < 0.001f);

		Run(2.0);
		TestTrue(TEXT("The show goes on"), Stage->GetState().Phase == EPerihelionPhase::Show);
		TestStands(TEXT("in the third"), 2, 1.5, 11.5);
		TestHears(TEXT("in the third"), Pitches[2]);

		Run(2.0);
		TestTrue(TEXT("It is over"), Stage->GetState().Phase == EPerihelionPhase::Over);
		TestStands(TEXT("at the end"), 2, TrackSeconds, Length);

		Settle();
		Stage->SetTransport({.bIsPlaying = true});
		// The first track may still be on its way.
		Settle();
		const double Waited = Stage->GetState().Seconds;
		Run(1.0);
		TestStands(TEXT("started again"), 0, 1.0 + Waited, 1.0 + Waited);
		TestHears(TEXT("started again"), Pitches[0]);
	});

	It(TEXT("jumps to a moment of any track, and into the next by its acts, and starts at the first with its opening"), [this]() {
		LoadThree();

		for (const int32 Place : {2, 3})
		{
			const FString Call = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"SetTransport\", \"parameters\": {\"Command\": {\"TrackIndex\": {\"TrackIndex\": %d}}}}"), *Stage->GetPathName(), Place);
			TestEqual(FString::Printf(TEXT("Whether a client's jump to %d is refused"), Place), RemoteControlGuard::RefusalOf(TEXT("/remote/object/call"), EHttpServerRequestVerbs::VERB_PUT, Call).IsSet(), Place == 3);
		}

		Stage->SetTransport({.TrackIndex = 2, .Seconds = 1.0, .bIsPlaying = true});
		Settle();
		const double Waited = Stage->GetState().Seconds - 1.0;
		Run(0.5);
		TestStands(TEXT("after the jump"), 2, 1.5 + Waited, 11.5 + Waited);
		TestHears(TEXT("after the jump"), Pitches[2]);

		Stage->SetTransport({.TrackIndex = 1, .bIsPlaying = false});
		Settle();
		TestStands(TEXT("held at the second's start"), 1, 0.0, TrackSeconds);
		TestFalse(TEXT("It is held"), Stage->GetState().bIsPlaying);

		// The built-in Show has more acts than these three seconds last, so the next one is the next track's.
		Stage->NextAct({});
		Settle();
		TestStands(TEXT("in the next act"), 2, 1.25, 2.0 * TrackSeconds + PauseSeconds + 1.25);

		Stage->StartShow({.bHasOpening = true});
		Settle();
		TestTrue(TEXT("The opening plays"), Stage->GetState().Phase == EPerihelionPhase::Opening);
		TestEqual(TEXT("Before the first track"), Stage->GetState().Show.TrackIndex.Get(INDEX_NONE), 0);
	});

	It(TEXT("has what comes after the track that plays replaced without a break, and holds what the programmer holds over the change"), [this]() {
		LoadThree();
		FPerihelionFixture Held;
		Held.Id = 0;
		Held.Parameters.Dimmer = FPerihelionNumbers::Hard(0.25);
		Stage->SetFixtures({{Held}});
		Stage->StartShow({.bHasOpening = false});
		const int32 Steady = Rendered->Rendered() + 48000;
		Run(2.8);
		// The hall answers the tone with a little more as it goes on, so the same stretch of it is compared.
		const float Own = Rendered->LargestStep(Steady, Rendered->Rendered());
		Stage->SetTransport({.Seconds = 0.0, .bIsPlaying = false});
		Run(3.0);

		Stage->SetTransport({.bIsPlaying = true});
		Run(1.5);
		const int32 Before = Rendered->Rendered();
		Stage->LoadShow({.Tracks = {{.Track = IdOf(0)}, {.Track = IdOf(2)}}});
		Settle();
		Run(0.5);
		TestEqual(TEXT("The list is the new one"), Stage->GetState().Show.Tracks.Num(), 2);
		const float Largest = Rendered->LargestStep(Before, Rendered->Rendered());
		TestTrue(FString::Printf(TEXT("No step from sample to sample is larger than the tone's own: %.5f against %.5f, by %.2f s of the track"), Largest, Own, Stage->GetState().Seconds), Largest < 1.02f * Own);
		const double Stood = Stage->GetState().Seconds;
		Run(TrackSeconds - Stood + 1.0);
		TestStands(TEXT("after the change"), 1, 1.0, TrackSeconds + 1.0);
		TestHears(TEXT("after the change"), Pitches[2]);
		TestTrue(TEXT("The programmer still holds its head"), Stage->GetState().FixturesSource == EPerihelionControlSource::Programmer);
	});

	It(TEXT("plays what comes in during a pause, and the built-in show where the list is taken away in one"), [this]() {
		LoadThree();

		for (const bool bIsTakenAway : {false, true})
		{
			Stage->LoadShow(Three());
			Settle();
			Stage->SetTransport({.TrackIndex = 1, .Seconds = TrackSeconds - 0.25, .bIsPlaying = true});
			Settle();
			Run(1.0);
			TestTrue(TEXT("It stands in the pause"), Stage->GetState().Phase == EPerihelionPhase::Pause);

			if (bIsTakenAway)
			{
				Stage->UnloadTrack({});
			}
			else
			{
				Stage->LoadTrack({.Track = IdOf(2)});
				Settle();
			}

			Run(0.5);
			TestTrue(TEXT("The show plays"), Stage->GetState().Phase == EPerihelionPhase::Show);
			TestTrue(TEXT("It is not held"), Stage->GetState().bIsPlaying);
			TestEqual(TEXT("How many tracks it has"), Stage->GetState().Show.Tracks.Num(), bIsTakenAway ? 0 : 1);
		}
	});

	It(TEXT("holds where it is as it was told by a jump to a track that is gone before it came"), [this]() {
		LoadThree();
		Stage->StartShow({.bHasOpening = false});
		Run(1.0);
		Stage->SetTransport({.TrackIndex = 2, .bIsPlaying = false});
		Stage->LoadTrack({.Track = IdOf(0)});
		Settle();
		Run(0.5);
		TestFalse(TEXT("It plays"), Stage->GetState().bIsPlaying);
		TestStands(TEXT("held"), 0, 1.0, 1.0);
	});

	It(TEXT("lets a later command have the last word over a jump to a track that is gone"), [this]() {
		LoadThree();

		for (const bool bStartsAnew : {false, true})
		{
			Stage->LoadShow(Three());
			Settle();
			Stage->StartShow({.bHasOpening = false});
			Run(1.0);
			Stage->SetTransport({.TrackIndex = 2, .bIsPlaying = !bStartsAnew});
			Stage->LoadTrack({.Track = IdOf(0)});

			if (bStartsAnew)
			{
				Stage->StartShow({.bHasOpening = false});
			}
			else
			{
				Stage->SetTransport({.bIsPlaying = false});
			}

			Settle();
			Run(0.5);
			TestEqual(TEXT("Whether it plays"), Stage->GetState().bIsPlaying, bStartsAnew);
		}
	});

	It(TEXT("plays the track that stands there from its start, without the opening, where a jump to one that is gone comes in a pause or at the end"), [this]() {
		LoadThree();

		for (const bool bIsOver : {false, true})
		{
			for (const bool bIsNextAct : {false, true})
			{
				Stage->LoadShow(Three());
				Settle();
				Stage->StartShow({.bHasOpening = true});
				Stage->SetFlashes({.bIsWarningGiven = true});
				Stage->SetTransport({.TrackIndex = bIsOver ? 2 : 1, .Seconds = TrackSeconds - 0.25, .bIsPlaying = true});
				Settle();
				Run(1.0);
				TestTrue(TEXT("It stands where it should"), Stage->GetState().Phase == (bIsOver ? EPerihelionPhase::Over : EPerihelionPhase::Pause));

				if (bIsNextAct)
				{
					Stage->NextAct({});
				}
				else
				{
					Stage->SetTransport({.TrackIndex = 0, .bIsPlaying = true});
				}

				Stage->LoadTrack({.Track = IdOf(bIsOver ? 2 : 1)});
				Settle();
				Run(0.5);
				TestTrue(TEXT("The track plays, and no opening"), Stage->GetState().Phase == EPerihelionPhase::Show);
				TestTrue(TEXT("It is not held"), Stage->GetState().bIsPlaying);
				TestTrue(TEXT("It is near its start"), Stage->GetState().Seconds < 1.0);
			}
		}
	});

	It(TEXT("goes on from a pause to what follows it where a jump to a track that is gone comes in it"), [this]() {
		LoadThree();
		Stage->SetTransport({.TrackIndex = 1, .Seconds = TrackSeconds - 0.25, .bIsPlaying = true});
		Settle();
		Run(1.0);
		Stage->SetTransport({.TrackIndex = 0, .bIsPlaying = true});
		FPerihelionShowLoad List = Three();
		List.Tracks.RemoveAt(0);
		Stage->LoadShow(List);
		Settle();
		Run(0.5);
		TestTrue(TEXT("The pause goes on"), Stage->GetState().Phase == EPerihelionPhase::Pause);
		TestEqual(TEXT("The place"), Stage->GetState().Show.TrackIndex.Get(INDEX_NONE), 0);
		Run(4.0);
		TestEqual(TEXT("The place after it"), Stage->GetState().Show.TrackIndex.Get(INDEX_NONE), 1);
	});

	It(TEXT("plays the first track of a new list from its start where the show stands past its end"), [this]() {
		LoadThree();
		Serve(3, FStandInLauncher::Tone(Pitches[0], 1.0));
		Stage->SetTransport({.Seconds = 2.0, .bIsPlaying = false});
		Stage->LoadShow({.Tracks = {{.Track = IdOf(3)}, {.Track = IdOf(1)}}});
		Settle();
		TestStands(TEXT("in the new list"), 0, 0.0, 0.0);
		TestTrue(TEXT("It is no pause"), Stage->GetState().Phase == EPerihelionPhase::Show);
	});

	It(TEXT("waits for the answer to the flash warning where the next act is another track's"), [this]() {
		LoadThree();
		Stage->SetTransport({.TrackIndex = 1, .bIsPlaying = true});
		Settle();

		/**
		 * Goes to the next act with the warning up, and expects the show to play only once it is answered.
		 */
		const auto TestWaits = [this](const TCHAR* const From, const int32 Place) {
			Stage->SetFlashes({.bIsWarningGiven = false});
			Stage->NextAct({});
			Settle();
			TestEqual(FString::Printf(TEXT("The place it goes to from %s"), From), Stage->GetState().Show.TrackIndex.Get(INDEX_NONE), Place);
			TestFalse(FString::Printf(TEXT("It plays from %s before the answer"), From), Stage->GetState().bIsPlaying);
			Stage->SetFlashes({.bIsWarningGiven = true});
			TestTrue(FString::Printf(TEXT("It plays from %s after the answer"), From), Stage->GetState().bIsPlaying);
		};

		TestWaits(TEXT("the second track"), 2);
		Stage->SetTransport({.Seconds = TrackSeconds, .bIsPlaying = true});
		Settle();
		TestTrue(TEXT("It is over"), Stage->GetState().Phase == EPerihelionPhase::Over);
		TestWaits(TEXT("the end"), 0);
	});

	It(TEXT("plays on where the next act led after a start, as a new list with that track comes in"), [this]() {
		LoadThree();
		Stage->LoadShow({.Tracks = {{.Track = IdOf(2)}, {.Track = IdOf(1)}}});
		Stage->StartShow({.bHasOpening = false});
		Stage->NextAct({});
		Settle();
		TestEqual(TEXT("How many tracks the list has"), Stage->GetState().Show.Tracks.Num(), 2);
		TestEqual(TEXT("The place"), Stage->GetState().Show.TrackIndex.Get(INDEX_NONE), 1);
	});

	It(TEXT("keeps the show waiting for the flash warning as the next act takes the place of a jump"), [this]() {
		LoadThree();
		Stage->StartShow({.bHasOpening = false});
		Run(0.5);
		// The third is not ready yet, so the jump waits.
		Stage->SetTransport({.TrackIndex = 2, .bIsPlaying = true});
		Stage->SetFlashes({.bIsWarningGiven = false});
		Stage->NextAct({});
		Settle();
		Run(0.2);
		TestFalse(TEXT("It plays before the answer"), Stage->GetState().bIsPlaying);
		Stage->SetFlashes({.bIsWarningGiven = true});
		TestTrue(TEXT("It plays after the answer"), Stage->GetState().bIsPlaying);
	});

	It(TEXT("plays at last what a held show was told by a jump to a track that is gone, once the warning is answered"), [this]() {
		LoadThree();
		Stage->SetTransport({.Seconds = 1.0, .bIsPlaying = false});
		Stage->SetTransport({.TrackIndex = 2, .bIsPlaying = true, .Rate = 0.5});
		Stage->SetFlashes({.bIsWarningGiven = false});
		Stage->LoadTrack({.Track = IdOf(0)});
		Settle();
		TestFalse(TEXT("It plays before the answer"), Stage->GetState().bIsPlaying);
		Stage->SetFlashes({.bIsWarningGiven = true});
		TestTrue(TEXT("It plays after the answer"), Stage->GetState().bIsPlaying);
		TestEqual(TEXT("The rate"), Stage->GetState().Rate, 0.5, 1e-9);
	});

	It(TEXT("plays the built-in show where a track is loaded alone in the pause after it and taken away at once"), [this]() {
		LoadThree();
		Stage->SetTransport({.TrackIndex = 1, .Seconds = TrackSeconds - 0.25, .bIsPlaying = true});
		Settle();
		Run(1.0);
		Stage->LoadTrack({.Track = IdOf(1)});
		Stage->UnloadTrack({});
		Run(0.5);
		TestTrue(TEXT("The show plays"), Stage->GetState().Phase == EPerihelionPhase::Show && Stage->GetState().bIsPlaying);
	});

	It(TEXT("goes to the same act by a start and the next act, whether the first track is there or still to come"), [this]() {
		LoadThree();

		for (const bool bHasOpening : {false, true})
		{
			TOptional<double> There;

			for (const int32 From : {0, 2})
			{
				Stage->SetTransport({.TrackIndex = From, .bIsPlaying = true});
				Settle();
				Stage->StartShow({.bHasOpening = bHasOpening});
				Stage->NextAct({});
				// Held, it stands at the act while a track comes.
				Stage->SetTransport({.bIsPlaying = false});
				Settle();
				const double ShowSeconds = Stage->GetState().ShowSeconds;
				TestTrue(TEXT("It is in no opening"), Stage->GetState().Phase == EPerihelionPhase::Show);
				TestEqual(TEXT("The moment in the show, seconds"), ShowSeconds, There.Get(ShowSeconds), 1e-6);
				There = ShowSeconds;
			}
		}
	});

	for (const TCHAR* const From : {TEXT("playing"), TEXT("in the pause"), TEXT("over")})
	{
		It(*FString::Printf(TEXT("keeps its rules in every order of two commands that come at once: %s"), From), [this, From]() {
			TestOrders(From, {0, 1, 2, 3, 4, 5, 6, 7}, 2);
		});

		// Every order of three takes half an hour, so they run only where they are asked for.
		if (FPlatformMisc::GetEnvironmentVariable(TEXT("PERIHELION_TEST_ALL_ORDERS")).IsEmpty())
		{
			continue;
		}

		for (int32 Beginning = 0; Beginning < 8; ++Beginning)
		{
			It(*FString::Printf(TEXT("keeps its rules in every order of three: %s, %d"), From, Beginning), [this, From, Beginning]() {
				TestOrders(From, {Beginning}, 3);
			});
		}
	}

	It(TEXT("comes to the end of ninety minutes at eight times the speed, through a whole track and the first and last minute of five more"), [this]() {
		// The output's own, so that no track is brought to another rate.
		constexpr int32 FileRate = FRenderedSound::SampleRate;
		constexpr int32 Tracks = 6;
		constexpr double Longest = 900.0;
		constexpr double Minute = 60.0;
		TArray<int16> Samples;
		Samples.SetNumZeroed(static_cast<int32>(Longest) * FileRate);
		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Samples.GetData()), static_cast<int32>(Samples.NumBytes()), 1, FileRate);
		Serve(0, File);
		FPerihelionShowLoad List;

		for (int32 Place = 0; Place < Tracks; ++Place)
		{
			List.Tracks.Add({.Track = IdOf(0)});
		}

		Stage->LoadShow(List);
		Settle();
		TestEqual(TEXT("How long the show is, seconds"), Stage->GetState().ShowLengthSeconds, 5400.0, 1e-6);
		Stage->StartShow({.bHasOpening = false});
		Stage->SetTransport({.bIsPlaying = true, .Rate = 8.0});
		double Last = 0.0;
		double LargestStep = 0.0;
		double World = 0.0;
		TSet<int32> Played;

		while (Stage->GetState().Phase != EPerihelionPhase::Over && World < 700.0)
		{
			const FPerihelionStageState State = Stage->GetState();

			// The file comes in real time, which this show outruns.
			if (State.Show.NextIndex && !State.Show.bIsNextReady)
			{
				Stage->SetTransport({.bIsPlaying = false});
				Settle();
				Stage->SetTransport({.bIsPlaying = true});
			}

			if (State.Show.TrackIndex.Get(0) > 0 && State.Seconds >= Minute && State.Seconds < Longest - Minute)
			{
				Stage->SetTransport({.Seconds = Longest - Minute, .bIsPlaying = true});
				Last = Stage->GetState().ShowSeconds;
			}

			Stage->Tick(0.25f);
			World += 0.25;
			const double Now = Stage->GetState().ShowSeconds;
			LargestStep = FMath::Max(LargestStep, FMath::Abs(Now - Last));
			Last = Now;
			Played.Add(Stage->GetState().Show.TrackIndex.Get(INDEX_NONE));
		}

		TestTrue(TEXT("It is over"), Stage->GetState().Phase == EPerihelionPhase::Over);
		TestEqual(TEXT("Every track played"), Played.Num(), Tracks);
		TestEqual(TEXT("It stands at its end, seconds"), Last, 5400.0, 1e-6);
		TestEqual(TEXT("How long it took, seconds of the world"), World, 187.5, 0.5);
		TestTrue(FString::Printf(TEXT("It never leapt: %.3f s at most"), LargestStep), LargestStep < 2.1);
	});
}

#endif
