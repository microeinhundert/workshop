#include "Misc/AutomationTest.h"

#include "Algo/BinarySearch.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"

#include "HallSound/HallSoundComponent.h"
#include "HallSound/OpeningCues.h"
#include "HallSound/SoundConductor.h"
#include "OpeningSound.h"
#include "RenderedSound.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningGlitch.h"
#include "Score/OpeningHeart.h"
#include "Stage/Desk.h"
#include "Stage/ShowPart.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * Sound and light together: a desk that plays the opening and the sound that plays with it, both read from what they
 * give. The sound is a tick on every beat, so that any stretch of it tells the moment it is of.
 */
BEGIN_DEFINE_SPEC(FSoundConductorSpec, "Perihelion.SoundConductor", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How long a beat of the opening is, seconds.
 */
static constexpr double BeatSeconds = 60.0 / Perihelion::Score::Tempo;

/**
 * How far past a tick's start the next one is looked for, frames of sound: half a beat.
 */
static constexpr int32 HalfBeatFrames = 11250;

/**
 * A level that a tick is over and the hall's answer to it under.
 */
static constexpr float TickLevel = 0.1f;

/**
 * Where the light stood as a frame began: the frame of sound that was rendered next, and
 * the moment on the opening's clock, on which the show starts where the opening ends.
 */
struct FLight
{
	/**
	 * How many frames of sound had been rendered.
	 */
	int32 Frame = 0;

	/**
	 * The moment, seconds.
	 */
	double Moment = 0.0;
};

/**
 * The world and its sound, while a test runs.
 */
TUniquePtr<Perihelion::FRenderedSound> Rendered;

/**
 * The PA in it.
 */
UPerihelionHallSoundComponent* Pa = nullptr;

/**
 * The desk.
 */
TUniquePtr<Perihelion::FDesk> Desk;

/**
 * What keeps the two together.
 */
TUniquePtr<Perihelion::FSoundConductor> Conductor;

/**
 * Where the light stood at every frame.
 */
TArray<FLight> Lights;

/**
 * How long the tracks before the one that plays were, with their pauses, seconds.
 */
double TracksBefore = 0.0;

/**
 * How long the track that plays is, seconds.
 */
double PlaysFor = 0.0;

/**
 * How long the pause after it is, seconds.
 */
double PausesFor = 0.0;

/**
 * How long the track after that is, seconds.
 */
double NextPlaysFor = 0.0;

/**
 * One tick.
 */
static TSharedRef<const Perihelion::FSoundClip> MakeTick()
{
	const TSharedRef<Perihelion::FSoundClip> Tick = MakeShared<Perihelion::FSoundClip>();

	for (int32 Frame = 0; Frame < 480; ++Frame)
	{
		Tick->Samples.Add(Perihelion::SoundClips::SampleOf((Frame % 24 < 12 ? 0.8f : -0.8f) * (1.0f - static_cast<float>(Frame) / 480.0f)));
	}

	return Tick;
}

/**
 * A tick on every beat of the opening and of what it rings on for, but for the first.
 */
static TArray<Perihelion::FSoundCue> Ticks()
{
	using namespace Perihelion;

	const TSharedRef<const FSoundClip> Tick = MakeTick();
	TArray<FSoundCue> Cues;

	for (int32 Beat = 1; Beat < Opening::Beats + Opening::RingBeats; ++Beat)
	{
		Cues.Add({.Clip = Tick, .Seconds = Beat * BeatSeconds});
	}

	return Cues;
}

/**
 * Plays the desk and the sound on together.
 */
void Run(const double Seconds)
{
	Rendered->Run(Seconds, [this](const double Frame) {
		const uint32 Turns = Desk->Turns();
		Desk->Advance(Conductor->Follow(*Desk, Frame));

		if (Desk->Turns() != Turns)
		{
			Conductor->Turn();
			TracksBefore += PlaysFor + PausesFor;
			PlaysFor = NextPlaysFor;
		}

		const Perihelion::FShowMoment Moment = Desk->Now();
		const double InTrack = Moment.IsPause() ? PlaysFor + Moment.OverSeconds : Moment.Seconds;
		Lights.Add({.Frame = Rendered->Rendered(), .Moment = Moment.IsOpening() ? *Moment.OpeningSeconds : Perihelion::Opening::LengthSeconds + TracksBefore + InTrack});
	});
}

/**
 * A track of some seconds: a tick on every beat of a show, the first included.
 */
static TSharedRef<const Perihelion::FSoundClip> TickingTrack(const double Seconds)
{
	const TSharedRef<const Perihelion::FSoundClip> Tick = MakeTick();
	const TSharedRef<Perihelion::FSoundClip> Track = MakeShared<Perihelion::FSoundClip>();
	Track->Samples.SetNumZeroed(FMath::RoundToInt32(Seconds * Track->SampleRate));

	for (int32 Start = 0; Start + Tick->Samples.Num() <= Track->Samples.Num(); Start += FMath::RoundToInt32(BeatSeconds * Track->SampleRate))
	{
		FMemory::Memcpy(Track->Samples.GetData() + Start, Tick->Samples.GetData(), Tick->Samples.NumBytes());
	}

	return Track;
}

/**
 * A track of some seconds that ticks once, at a moment of the show, seconds.
 */
static TSharedRef<const Perihelion::FSoundClip> TrackWithOneTick(const double Seconds, const double At)
{
	const TSharedRef<const Perihelion::FSoundClip> Tick = MakeTick();
	const TSharedRef<Perihelion::FSoundClip> Track = MakeShared<Perihelion::FSoundClip>();
	Track->Samples.SetNumZeroed(FMath::RoundToInt32(Seconds * Track->SampleRate));
	FMemory::Memcpy(Track->Samples.GetData() + FMath::RoundToInt32(At * Track->SampleRate), Tick->Samples.GetData(), Tick->Samples.NumBytes());

	return Track;
}

/**
 * A track of some seconds that hums one low tone, in which any cut is heard as a click.
 */
static TSharedRef<const Perihelion::FSoundClip> HummingTrack(const double Seconds)
{
	const TSharedRef<Perihelion::FSoundClip> Track = MakeShared<Perihelion::FSoundClip>();
	Track->Samples.SetNumUninitialized(FMath::RoundToInt32(Seconds * Track->SampleRate));

	for (int32 Frame = 0; Frame < Track->Samples.Num(); ++Frame)
	{
		Track->Samples[Frame] = Perihelion::SoundClips::SampleOf(static_cast<float>(0.9 * FMath::Sin(UE_DOUBLE_TWO_PI * 100.0 * Frame / Track->SampleRate)));
	}

	return Track;
}

/**
 * The most that a step from one left sample to the next differs from the step before it, between two frames.
 */
float LargestBend(const int32 From, const int32 To) const
{
	const TConstArrayView<float> Samples = Rendered->Samples();
	float Largest = 0.0f;

	for (int32 Frame = From + 1; Frame + 1 < To; ++Frame)
	{
		Largest = FMath::Max(Largest, FMath::Abs(Samples[2 * Frame + 2] - 2.0f * Samples[2 * Frame] + Samples[2 * Frame - 2]));
	}

	return Largest;
}

/**
 * Has the desk and the sound play the built-in show to a track, as the stage does once one is loaded.
 */
void PlayTo(const TSharedRef<const Perihelion::FSoundClip>& Track)
{
	TracksBefore = 0.0;
	PlaysFor = Track->Seconds();
	Desk->PlayScore(Perihelion::Score::BuiltIn(), Track->Seconds());
	Conductor->PlayTrack({.Clip = Track});
}

/**
 * Has another track follow on the desk and in the sound, as the stage does once it is ready.
 */
void FollowWith(const TSharedRef<const Perihelion::FSoundClip>& Track, const double PauseSeconds)
{
	PausesFor = PauseSeconds;
	NextPlaysFor = Track->Seconds();
	Desk->FollowWith(Perihelion::FFollowing{.PauseSeconds = PauseSeconds, .Part = Perihelion::FShowPart{.Score = Perihelion::Score::BuiltIn(), .ForSeconds = Track->Seconds(), .EntersAt = 0.0}});
	Conductor->PlayNext(Perihelion::FNextSound{.Sound = {.Clip = Track}, .PauseSeconds = PauseSeconds});
}

/**
 * Sends the show to one of its moments, seconds, and has it play from there.
 */
void GoTo(const double Seconds) const
{
	Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = true});
}

/**
 * The moment the light stood at while a frame of sound was heard, seconds, on its way from one picture to the next.
 */
double LightAt(const int32 Frame) const
{
	const int32 Next = FMath::Clamp(Algo::LowerBoundBy(Lights, Frame, &FLight::Frame), 1, Lights.Num() - 1);
	const FLight& From = Lights[Next - 1];
	const FLight& To = Lights[Next];
	const double Way = static_cast<double>(Frame - From.Frame) / FMath::Max(To.Frame - From.Frame, 1);

	return FMath::Lerp(From.Moment, To.Moment, Way);
}

/**
 * The furthest that the light moved on from one frame to the next, seconds.
 */
double LargestStride() const
{
	double Largest = 0.0;

	for (int32 Index = 1; Index < Lights.Num(); ++Index)
	{
		Largest = FMath::Max(Largest, Lights[Index].Moment - Lights[Index - 1].Moment);
	}

	return Largest;
}

/**
 * Checks every tick that is heard from a frame of sound on: that it falls on a
 * beat, by the light, within a frame of the picture. Gives how many there were.
 */
int32 TestTogether(const TCHAR* const What, const int32 From)
{
	int32 Heard = 0;
	double Worst = 0.0;
	TOptional<int32> Tick = Rendered->FirstLouder(TickLevel, From);

	while (Tick)
	{
		const double Beats = LightAt(*Tick) / BeatSeconds;
		Worst = FMath::Max(Worst, FMath::Abs(Beats - FMath::RoundToDouble(Beats)) * BeatSeconds);
		++Heard;
		// Past this tick's own end, and short of the next.
		Tick = Rendered->FirstLouder(TickLevel, *Tick + HalfBeatFrames);
	}

	TestTrue(FString::Printf(TEXT("%s: the light is within a frame of all %d beats heard; the furthest off is %.1f ms"), What, Heard, 1000.0 * Worst), Worst <= Perihelion::FRenderedSound::FrameSeconds);

	return Heard;
}

/**
 * Whether no tick is heard from a frame of sound on.
 */
bool IsSilentFrom(const int32 Frame) const
{
	return !Rendered->FirstLouder(TickLevel, Frame).IsSet();
}

/**
 * Starts the opening at one of its moments, seconds.
 */
void Start(const double Seconds) const
{
	Desk->StartShow({.OpeningSeconds = Seconds});
}

/**
 * Has the desk hold, or play on from where it stands.
 */
void SetPlaying(const bool bIsPlaying) const
{
	Desk->SetTransport({.bIsPlaying = bIsPlaying});
}

END_DEFINE_SPEC(FSoundConductorSpec)

void FSoundConductorSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("StepToward"), [this]() {
		constexpr double Frame = 1.0 / 60.0;

		It(TEXT("moves on by the frame where light and sound are together, and a little more or less where they are nearly"), [this, Frame]() {
			TestEqual(TEXT("Together"), FSoundConductor::StepToward(5.0 + Frame, 5.0, Frame), Frame, 1e-9);
			TestEqual(TEXT("10 ms behind"), FSoundConductor::StepToward(5.01 + Frame, 5.0, Frame), Frame + 0.001, 1e-9);
			TestEqual(TEXT("10 ms ahead"), FSoundConductor::StepToward(4.99 + Frame, 5.0, Frame), Frame - 0.001, 1e-9);
		});

		It(TEXT("goes to the sound at once where they are far apart, and never back"), [this, Frame]() {
			TestEqual(TEXT("Behind, as after a frame that took long"), FSoundConductor::StepToward(5.4, 5.0, Frame), 0.4, 1e-9);
			TestEqual(TEXT("Ahead"), FSoundConductor::StepToward(4.5, 5.0, Frame), 0.0);
		});
	});

	It(TEXT("beats the heart where the light does, as strongly, softer as the sun comes and under the name, and leaves the strokes the glitch tears to the bed"), [this]() {
		const TArray<OpeningSound::FHeartBeat> Beats = OpeningSound::HeartBeats();
		const TArray<FSoundCue> Cues = OpeningCues::Heart(MakeShared<const FSoundClip>());
		const TConstArrayView<Opening::FStroke> Strokes = Opening::Strokes();

		if (!TestEqual(TEXT("Its strokes"), Beats.Num(), Strokes.Num()))
		{
			return;
		}

		const double First = Beats[0].Gain / Strokes[0].Strength;
		int32 Cue = 0;

		for (int32 Index = 0; Index < Beats.Num(); ++Index)
		{
			const double Beat = Beats[Index].Seconds / BeatSeconds;
			TestEqual(FString::Printf(TEXT("Stroke %d falls on the light's beat"), Index), Beat, Strokes[Index].Beat, 1e-9);
			TestTrue(FString::Printf(TEXT("The light swells at beat %.2f"), Beat), Opening::HeartAt(Beat + 0.1) > Opening::HeartAt(Beat));
			const double Share = Beats[Index].Gain / Strokes[Index].Strength / First;
			const bool bIsAsTheSunComes = Beat > Opening::CrossingBeat && Beat < 22.0;
			const double BesideTheSun = Beat < Opening::NameBeat ? 1.0 : 0.78;
			TestEqual(FString::Printf(TEXT("Its share at beat %.2f"), Beat), Share, bIsAsTheSunComes ? 0.45 : BesideTheSun, 1e-6);
			TestEqual(FString::Printf(TEXT("Torn at beat %.2f"), Beat), Beats[Index].bIsTorn, Opening::GlitchAt(Beat).IsSet());

			if (Beats[Index].bIsTorn)
			{
				continue;
			}

			if (TestTrue(TEXT("It has a cue"), Cues.IsValidIndex(Cue)))
			{
				TestEqual(FString::Printf(TEXT("The cue at beat %.2f"), Beat), Cues[Cue].Seconds, Beats[Index].Seconds, 1e-9);
				TestEqual(FString::Printf(TEXT("How loud it is at beat %.2f"), Beat), Cues[Cue].Gain, static_cast<float>(OpeningSound::Level * Beats[Index].Gain), 1e-6f);
			}

			++Cue;
		}

		TestEqual(TEXT("No other cue"), Cues.Num(), Cue);
	});

	It(TEXT("answers the name a breath after the announcement's end, no sooner than a beat after the name, and has died away by the dark"), [this]() {
		const double Name = Opening::NameBeat * BeatSeconds;
		const double Dark = Opening::BlackBeat * BeatSeconds;
		const double Longest = Opening::WelcomeBeat * BeatSeconds + OpeningSound::LongestWelcomeSeconds + OpeningSound::WelcomeToleranceSeconds;
		TestEqual(TEXT("After a welcome of three seconds"), OpeningSound::AnswerAt(20.0), 20.155, 1e-9);
		TestEqual(TEXT("After one that is over before the name"), OpeningSound::AnswerAt(17.4), Name + BeatSeconds, 1e-9);
		TestTrue(TEXT("After the longest there may be"), OpeningSound::AnswerAt(Longest) >= Longest);
		TestTrue(TEXT("Where none is known"), OpeningSound::AnswerAt() >= Opening::WelcomeBeat * BeatSeconds + OpeningSound::LongestWelcomeSeconds);

		for (const double SpokenUntil : {17.4, 20.0, 21.5, Longest})
		{
			TestTrue(FString::Printf(TEXT("Over by the dark after %.2f s"), SpokenUntil), OpeningSound::AnswerAt(SpokenUntil) + OpeningSound::AnswerSeconds <= Dark + 1e-9);
		}
	});

	Describe(TEXT("with a desk"), [this]() {
		BeforeEach([this]() {
			Rendered = MakeUnique<FRenderedSound>();
			AActor* const Owner = Rendered->World().SpawnActor<AActor>();
			Pa = NewObject<UPerihelionHallSoundComponent>(Owner);
			Pa->RegisterComponent();
			Pa->Open();
			Rendered->Listen(FVector(0.0, 1.7, 20.0));
			Desk = MakeUnique<FDesk>();
			Desk->SetFlashes([] {
				FPerihelionFlashes Flashes;
				Flashes.bIsWarningGiven = true;

				return Flashes;
			}());
			Conductor = MakeUnique<FSoundConductor>(*Pa, Ticks());
			Lights.Reset();
			Run(0.1);
		});

		AfterEach([this]() {
			Conductor.Reset();
			Desk.Reset();
			Pa->Close();
			Pa = nullptr;
			Rendered.Reset();
			Lights.Reset();
		});

		It(TEXT("is silent in a show that no opening led into"), [this]() {
			Run(1.0);

			TestEqual(TEXT("The loudest sample"), Rendered->Peak(0, Rendered->Rendered()), 0.0f);
		});

		It(TEXT("plays the opening with its light, from its start and from any moment of it"), [this]() {
			Start(0.0);
			Run(4.0);
			TestEqual(TEXT("The beats heard from the start"), TestTogether(TEXT("From the start"), 0), 8);

			const int32 Jumped = Rendered->Rendered();
			Start(12.3);
			Run(3.0);
			TestTrue(TEXT("Beats are heard from a moment of it"), TestTogether(TEXT("From 12.3 s"), Jumped + 2 * FRenderedSound::BlockFrames) >= 5);
		});

		It(TEXT("has the light go ahead of the sound by what a picture takes until it is seen"), [this]() {
			constexpr double Ahead = 0.2;
			Conductor->GoAhead(Ahead);
			Start(0.0);
			Run(4.0);
			TOptional<int32> Tick = Rendered->FirstLouder(TickLevel, 0);
			int32 Heard = 0;

			while (Tick)
			{
				const double Beats = (LightAt(*Tick) - Ahead) / BeatSeconds;
				TestEqual(TEXT("A beat, by the light less what it is ahead, seconds"), Beats * BeatSeconds, FMath::RoundToDouble(Beats) * BeatSeconds, FRenderedSound::FrameSeconds);
				++Heard;
				Tick = Rendered->FirstLouder(TickLevel, *Tick + HalfBeatFrames);
			}

			TestEqual(TEXT("The beats heard"), Heard, 8);
		});

		It(TEXT("skips nothing of light or sound where the light goes ahead: as a track starts, holds, goes on and is sent elsewhere"), [this]() {
			constexpr double Ahead = 0.3;
			Conductor->GoAhead(Ahead);
			PlayTo(TickingTrack(60.0));
			GoTo(0.0);
			const int32 Started = Rendered->Rendered();
			Lights.Reset();
			Run(2.0);
			SetPlaying(false);
			Run(0.5);
			SetPlaying(true);
			Run(2.0);
			TestTrue(TEXT("The light runs on without a leap"), LargestStride() <= 2.0 * FRenderedSound::FrameSeconds);

			int32 Beat = 0;

			for (TOptional<int32> Tick = Rendered->FirstLouder(TickLevel, Started); Tick; Tick = Rendered->FirstLouder(TickLevel, *Tick + HalfBeatFrames))
			{
				const double Shown = LightAt(*Tick) - Opening::LengthSeconds - Ahead;
				TestEqual(FString::Printf(TEXT("Beat %d is the next one heard, by the light, seconds"), Beat), Shown, Beat * BeatSeconds, 2.0 * FRenderedSound::FrameSeconds);
				++Beat;
			}

			TestTrue(TEXT("Beats are heard on both sides of the hold"), Beat >= 7);

			GoTo(20.0);
			Lights.Reset();
			Run(2.0);
			TestEqual(TEXT("Where the light goes on from, seconds"), Lights[0].Moment - Opening::LengthSeconds, 20.0, FRenderedSound::FrameSeconds);
			TestTrue(TEXT("It runs on without a leap from there"), LargestStride() <= 2.0 * FRenderedSound::FrameSeconds);
		});

		It(TEXT("plays a track to its end though the light is over it already and no sound comes next, and lets go of it then"), [this]() {
			Conductor->GoAhead(0.3);
			constexpr double Seconds = 4.0;
			TSharedPtr<const FSoundClip> Track = TrackWithOneTick(Seconds, Seconds - 0.1);
			const TWeakPtr<const FSoundClip> Held = Track;
			PlayTo(Track.ToSharedRef());
			Track.Reset();
			NextPlaysFor = 20.0;
			Desk->FollowWith(FFollowing{.Part = FShowPart{.Score = Score::BuiltIn(), .ForSeconds = 20.0, .EntersAt = 0.0}});
			GoTo(2.0);
			const int32 Sent = Rendered->Rendered();
			Run(3.0);
			TestEqual(TEXT("How often the desk went over"), Desk->Turns(), 1U);
			TestTrue(TEXT("The tick at its end is heard"), Rendered->FirstLouder(TickLevel, Sent).IsSet());
			TestFalse(TEXT("It is held after that"), Held.IsValid());
		});

		It(TEXT("answers the name once in each run, played to or jumped to, where none is announced"), [this]() {
			Conductor = MakeUnique<FSoundConductor>(*Pa, TArray<FSoundCue>(), TOptional<int32>(), MakeTick());

			for (const double From : {OpeningSound::AnswerAt() - 1.5, OpeningSound::AnswerAt() - 0.5})
			{
				const int32 Began = Rendered->Rendered() + 2 * FRenderedSound::BlockFrames;
				Start(From);
				Run(2.5);
				const TOptional<int32> Heard = Rendered->FirstLouder(TickLevel, Began);

				if (TestTrue(TEXT("It is heard"), Heard.IsSet()))
				{
					TestEqual(TEXT("Where the light stands, seconds"), LightAt(*Heard), OpeningSound::AnswerAt(), FRenderedSound::FrameSeconds);
					TestTrue(TEXT("Once"), IsSilentFrom(*Heard + HalfBeatFrames));
				}
			}
		});

		It(TEXT("falls silent when the desk holds, and goes on with the light from there"), [this]() {
			Start(0.0);
			Run(2.0);
			SetPlaying(false);
			const int32 Held = Rendered->Rendered();
			const double HeldAt = Desk->Now().Position();
			Run(2.0);
			TestTrue(TEXT("No beat is heard"), IsSilentFrom(Held + 2 * FRenderedSound::BlockFrames + 480));
			TestEqual(TEXT("The light stands, seconds"), Desk->Now().Position(), HeldAt, 1e-9);

			SetPlaying(true);
			const int32 Resumed = Rendered->Rendered();
			Run(2.0);
			TestTrue(TEXT("Beats are heard again"), TestTogether(TEXT("Resumed"), Resumed) >= 3);
		});

		It(TEXT("goes with a skip to the breath before the hit, without a click, and strikes the show's first beat with the light"), [this]() {
			Start(3.0);
			Run(2.0);
			const int32 Skipped = Rendered->Rendered();
			const float Before = Rendered->LargestStep(0, Skipped);
			Desk->SkipOpening();
			Run(3.0);
			TestTrue(TEXT("Beats are heard on both sides of the hit"), TestTogether(TEXT("Skipped"), Skipped + 2 * FRenderedSound::BlockFrames) >= 4);
			TestTrue(TEXT("No step in it is larger than a tick's own"), Rendered->LargestStep(Skipped, Skipped + 1000) <= Before);
			TestFalse(TEXT("The show plays"), Desk->Now().IsOpening());
		});

		It(TEXT("rings out over the hand-over in real time, whatever the show's rate, and ends with it"), [this]() {
			Desk->SetTransport({.bIsPlaying = true, .Rate = 2.0});
			Start(Opening::LengthSeconds - 1.0);
			const int32 Started = Rendered->Rendered();
			Run(1.0 + Opening::RingSeconds + 1.0);
			TArray<int32> Beats;

			for (TOptional<int32> Tick = Rendered->FirstLouder(TickLevel, Started); Tick; Tick = Rendered->FirstLouder(TickLevel, *Tick + HalfBeatFrames))
			{
				Beats.Add(*Tick);
			}

			TestEqual(TEXT("The beats heard: two before the hit, the hit and those it rings on for"), Beats.Num(), 2 + Opening::RingBeats);

			for (int32 Beat = 1; Beat < Beats.Num(); ++Beat)
			{
				TestEqual(FString::Printf(TEXT("How long beat %d is, seconds"), Beat), static_cast<double>(Beats[Beat] - Beats[Beat - 1]) / FRenderedSound::SampleRate, BeatSeconds, 0.002);
			}
		});

		It(TEXT("ends when the show is sent elsewhere"), [this]() {
			Start(2.0);
			Run(1.0);
			FPerihelionTransport Transport;
			Transport.Seconds = 30.0;
			Transport.bIsPlaying = true;
			Desk->SetTransport(Transport);
			const int32 Sent = Rendered->Rendered();
			Run(2.0);

			TestTrue(TEXT("No beat is heard"), IsSilentFrom(Sent + 2 * FRenderedSound::BlockFrames + 480));
			TestEqual(TEXT("The show plays by the world's time, seconds"), Desk->Seconds(), 32.0, 0.001);
		});

		It(TEXT("has the light catch up with the sound after a frame that took long"), [this]() {
			Start(0.0);
			Run(1.0);
			// The sound plays on while the game stands still for most of a second.
			Rendered->Run(0.8, [](double) {});
			const int32 Back = Rendered->Rendered();
			Run(2.0);

			// Two frames are all it takes: no step of the desk is longer than half a second.
			TestTrue(TEXT("Beats are heard after it"), TestTogether(TEXT("After it"), Back + FRenderedSound::SampleRate / 20) >= 3);
		});

		It(TEXT("lets the light play on by itself where no sound comes"), [this]() {
			AddExpectedMessagePlain(TEXT("The sound is not heard"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
			Start(0.0);
			// The desk alone moves on, and the device renders nothing.
			constexpr double Frame = FRenderedSound::FrameSeconds;
			constexpr int32 Frames = 180;
			double Waited = 0.0;

			for (int32 Index = 0; Index < Frames; ++Index)
			{
				Desk->Advance(Conductor->Follow(*Desk, Frame));
				Waited += Desk->Now().Position() > 0.0 ? 0.0 : Frame;
			}

			TestEqual(TEXT("How long it waited, seconds"), Waited, FSoundConductor::PatienceSeconds, 0.05);
			TestEqual(TEXT("Where it stands, seconds"), Desk->Now().Position(), Frames * Frame - Waited, 0.001);
		});

		It(TEXT("plays a track at the moment the show stands at, wherever it is sent"), [this]() {
			PlayTo(TrackWithOneTick(120.0, 100.0));

			for (const double Before : {3.0, 0.5, 1.7})
			{
				const int32 Sent = Rendered->Rendered();
				GoTo(100.0 - Before);
				Run(Before + 0.5);
				const TOptional<int32> Heard = Rendered->FirstLouder(TickLevel, Sent);

				if (TestTrue(TEXT("Its tick is heard"), Heard.IsSet()))
				{
					TestEqual(TEXT("Where the light stands then, seconds of the show"), LightAt(*Heard) - Opening::LengthSeconds, 100.0, FRenderedSound::FrameSeconds);
				}
			}

			const int32 Away = Rendered->Rendered();
			GoTo(10.0);
			Run(3.0);
			TestTrue(TEXT("It is not heard elsewhere"), IsSilentFrom(Away));
		});

		It(TEXT("leads from the opening into the track, whose first beat is the show's, without losing a beat"), [this]() {
			PlayTo(TickingTrack(120.0));
			Start(Opening::LengthSeconds - 2.0);
			const int32 Started = Rendered->Rendered();
			Run(Opening::RingSeconds + 6.0);
			// Four beats before the hit, and every one from it on:
			// 4 + 8 + 8 beats, and the one that waits for the output.
			TestTrue(TEXT("Every beat is heard"), TestTogether(TEXT("Over the hand-over"), Started) >= 4 + Opening::RingBeats + 7);
		});

		It(TEXT("takes a track in that is ready while the opening plays, and plays the opening on as if it had been there"), [this]() {
			// The track ticks on a beat, as all else that is heard.
			constexpr double TicksAt = 13.0 * BeatSeconds;

			/**
			 * Plays the end of an opening into a show with a track that is there
			 * from the start or comes after a second. Gives what was rendered.
			 */
			const auto Played = [this](const bool bIsLate) {
				const TSharedRef<const FSoundClip> Track = TrackWithOneTick(60.0, TicksAt);
				const int32 Started = Rendered->Rendered();
				Start(Opening::LengthSeconds - 3.0);

				if (!bIsLate)
				{
					PlayTo(Track);
				}

				Run(1.0);

				if (bIsLate)
				{
					PlayTo(Track);
				}

				Run(1.5);
				const int32 InOpening = Rendered->Rendered();
				Run(7.0);
				TestTrue(TEXT("The opening's beats stay with the light"), TestTogether(TEXT("Before the hit"), Started) >= 4);
				const TOptional<int32> Heard = Rendered->FirstLouder(TickLevel, InOpening + FMath::RoundToInt32(5.0 * FRenderedSound::SampleRate));
				TestTrue(TEXT("The track is heard"), Heard.IsSet());
				TestEqual(TEXT("Where the light stands then, seconds of the show"), LightAt(Heard.Get(0)) - Opening::LengthSeconds, TicksAt, FRenderedSound::FrameSeconds);

				// Until the hall is silent again for the next.
				SetPlaying(false);
				Run(8.0);

				return TArray<float>(Rendered->Samples().Slice(2 * Started, 2 * (InOpening - Started)));
			};

			const TArray<float> There = Played(false);
			Desk->PlayScore(Score::BuiltIn());
			Conductor->PlayTrack({});
			Run(0.1);
			const TArray<float> Late = Played(true);
			TestEqual(TEXT("The largest step in the opening as the track comes in, as without that"), SoundSamples::LargestStep(Late, 0, Late.Num() / 2), SoundSamples::LargestStep(There, 0, There.Num() / 2), 0.02f);
		});

		It(TEXT("comes in where the show stands with a track that is ready meanwhile, changes it for another, and is silent once there is none"), [this]() {
			GoTo(20.0);
			Run(1.0);
			TestTrue(TEXT("Nothing is heard without one"), IsSilentFrom(0));
			PlayTo(TickingTrack(120.0));
			Run(3.0);
			TestTrue(TEXT("The track is heard"), TestTogether(TEXT("Once it is ready"), 0) >= 5);
			const int32 Changed = Rendered->Rendered();
			PlayTo(TrackWithOneTick(120.0, 26.0));
			Run(4.0);
			const TOptional<int32> Heard = Rendered->FirstLouder(TickLevel, Changed + 4 * FRenderedSound::BlockFrames);
			TestTrue(TEXT("The other is heard"), Heard.IsSet());
			TestEqual(TEXT("And nothing of the first: the light at the first tick, seconds of the show"), LightAt(Heard.Get(0)) - Opening::LengthSeconds, 26.0, FRenderedSound::FrameSeconds);
			const int32 Gone = Rendered->Rendered();
			Desk->PlayScore(Score::BuiltIn());
			Conductor->PlayTrack({});
			const double Stood = Desk->Seconds();
			Run(2.0);
			TestTrue(TEXT("Nothing is heard once there is none"), IsSilentFrom(Gone));
			TestEqual(TEXT("The show plays on by the world's time, seconds"), Desk->Seconds() - Stood, 2.0, 0.001);
		});

		It(TEXT("ends the show with its track, whose last beat is heard, and rings out without a click"), [this]() {
			const TSharedRef<const FSoundClip> Humming = HummingTrack(12.0);
			PlayTo(Humming);
			GoTo(10.0);
			Run(1.0);
			const float Own = Rendered->LargestStep(24000, 48000);
			Run(4.0);
			TestTrue(TEXT("The show is over"), Desk->Now().IsOver());
			TestTrue(TEXT("No step is larger than the tone's own and a fade's"), Rendered->LargestStep(0, Rendered->Rendered()) < 1.5f * Own);

			PlayTo(TickingTrack(20.1));
			Desk->SetTransport({.bIsPlaying = true});
			GoTo(15.0);
			const int32 Before = Rendered->Rendered();
			Run(8.0);
			// The beat it is sent to comes in with the fade; the ten after it are whole.
			TestEqual(TEXT("The beats of its last five seconds that are heard"), TestTogether(TEXT("Up to its end"), Before), 10);
			TestTrue(TEXT("Nothing is heard after it"), IsSilentFrom(Rendered->Rendered() - 2 * FRenderedSound::SampleRate));
		});

		It(TEXT("leaves a show that plays at another speed silent, and comes in where it stands once it plays at its own"), [this]() {
			PlayTo(TickingTrack(120.0));
			GoTo(10.0);
			Run(1.0);
			const int32 Faster = Rendered->Rendered();
			const double Stood = Desk->Seconds();
			Desk->SetTransport({.bIsPlaying = true, .Rate = 2.0});
			Run(2.0);
			TestTrue(TEXT("Nothing is heard"), IsSilentFrom(Faster + 4 * FRenderedSound::BlockFrames + 480));
			TestEqual(TEXT("How far the show has played, seconds"), Desk->Seconds() - Stood, 4.0, 0.05);
			const int32 Back = Rendered->Rendered();
			Desk->SetTransport({.bIsPlaying = true, .Rate = 1.0});
			Run(3.0);
			TestTrue(TEXT("The track is heard again"), TestTogether(TEXT("At its own speed"), Back) >= 5);
		});

		It(TEXT("starts, holds, goes on, jumps and lets go of a track without a click"), [this]() {
			PlayTo(HummingTrack(120.0));
			GoTo(10.0);
			Run(1.0);
			const int32 Playing = Rendered->Rendered();
			const float Own = Rendered->LargestStep(Playing - 24000, Playing);
			SetPlaying(false);
			Run(0.5);
			SetPlaying(true);
			Run(0.5);
			// Half a swing off, where a cut would be the largest.
			GoTo(40.005);
			Run(0.5);
			Conductor->PlayTrack({});
			Run(0.5);
			AddInfo(FString::Printf(TEXT("The largest step from sample to sample is %.5f in the tone, and %.5f in all that was heard"), Own, Rendered->LargestStep(0, Rendered->Rendered())));
			TestTrue(TEXT("The tone is heard"), Own > 0.0f);
			TestTrue(TEXT("No step is larger than the tone's own and a fade's"), Rendered->LargestStep(0, Rendered->Rendered()) < 1.5f * Own);
		});

		It(TEXT("plays the first sample of the next track right behind the last of the one before, and keeps the light with both"), [this]() {
			// Neither length is a whole number of the desk's steps, of blocks or of pictures.
			constexpr int32 FirstFrames = 12 * FRenderedSound::SampleRate + 1237;
			// One tone, cut in two: any frame that is lost, doubled or faded at the change is heard as a click.
			const TSharedRef<const FSoundClip> Whole = HummingTrack(30.0);
			const TSharedRef<FSoundClip> Before = MakeShared<FSoundClip>();
			Before->Samples = TArray<int16>(MakeArrayView(Whole->Samples).Left(FirstFrames));
			const TSharedRef<FSoundClip> After = MakeShared<FSoundClip>();
			After->Samples = TArray<int16>(MakeArrayView(Whole->Samples).RightChop(FirstFrames));

			PlayTo(Before);
			FollowWith(After, 0.0);
			GoTo(10.0);
			const int32 Started = Rendered->Rendered();
			Run(1.0);
			const float Own = Rendered->LargestStep(Started + 24000, Rendered->Rendered());
			const int32 Steady = Rendered->Rendered();
			Run(4.0);

			TestEqual(TEXT("How often the desk went over"), Desk->Turns(), 1U);
			TestEqual(TEXT("Where the next one stands, seconds"), Desk->Seconds(), 15.0 - Before->Seconds(), 0.1);
			const float Bend = LargestBend(Steady, Rendered->Rendered());
			AddInfo(FString::Printf(TEXT("The largest step from sample to sample is %.5f in the tone, and steps differ from the one before by %.6f at most over the change"), Own, Bend));
			TestTrue(TEXT("The tone is heard"), Own > 0.0f);
			// The tone is cut where it is steep: one frame too many or too few there bends it by nearly a whole step.
			TestTrue(TEXT("The tone goes on over the change, to the frame"), Bend < 0.1f * Own);
		});

		It(TEXT("keeps light and sound within a frame of each other before, over and after every change, with and without a pause"), [this]() {
			constexpr double TrackSeconds = 8.0 * BeatSeconds;

			for (const double Pause : {0.0, 4.0 * BeatSeconds})
			{
				const TSharedRef<const FSoundClip> Track = TickingTrack(TrackSeconds);
				PlayTo(Track);
				FollowWith(Track, Pause);
				GoTo(0.0);
				Lights.Reset();
				const int32 Started = Rendered->Rendered();

				for (int32 Change = 0; Change < 3; ++Change)
				{
					const uint32 Turns = Desk->Turns();
					// As long as a track and its pause last, and the wait for the output before the first.
					Run(TrackSeconds + Pause + (Change == 0 ? 0.3 : 0.0));
					TestEqual(TEXT("How often the desk went over in that time"), Desk->Turns(), Turns + 1);
					FollowWith(Track, Pause);
				}

				Run(2.0);
				// The first of all comes in with the run's own fade.
				TestTrue(FString::Printf(TEXT("The beats heard with a pause of %.1f s"), Pause), TestTogether(TEXT("Over three changes"), Started) >= 3 * 8 + 3);
				SetPlaying(false);
				Run(8.0);
			}
		});

		It(TEXT("is silent in a pause, lets what rang ring out, and starts the next track in time though it was ready only then"), [this]() {
			constexpr double PauseSeconds = 12.0 * BeatSeconds;
			PlayTo(TickingTrack(8.0 * BeatSeconds));
			Desk->FollowWith(FFollowing{.PauseSeconds = PauseSeconds});
			GoTo(2.0);
			Run(4.0);
			TestTrue(TEXT("It is a pause"), Desk->Now().IsPause());
			const int32 Dark = Rendered->Rendered();
			FollowWith(TickingTrack(20.0), PauseSeconds);
			Run(3.0);
			TestTrue(TEXT("Nothing is heard in it"), IsSilentFrom(Dark));
			Run(3.5);
			TestTrue(TEXT("The next one is heard, with the light"), TestTogether(TEXT("After the pause"), Dark) >= 3);
		});

		It(TEXT("does not play a next track that was taken back, and ends with the one that plays"), [this]() {
			PlayTo(TickingTrack(6.0));
			FollowWith(TickingTrack(20.0), 0.0);
			GoTo(3.0);
			Run(1.0);
			Desk->FollowWith({});
			Conductor->PlayNext({});
			Run(2.5);
			const int32 Ended = Rendered->Rendered();
			Run(3.0);
			TestTrue(TEXT("The show is over"), Desk->Now().IsOver());
			TestTrue(TEXT("Nothing is heard after it"), IsSilentFrom(Ended));
		});

		It(TEXT("holds no sound of a track that is over once the next one plays"), [this]() {
			TSharedPtr<const FSoundClip> Before = TickingTrack(4.0);
			const TWeakPtr<const FSoundClip> Held = Before;
			PlayTo(Before.ToSharedRef());
			Before.Reset();
			FollowWith(TickingTrack(20.0), 0.0);
			GoTo(2.0);
			Run(1.5);
			TestTrue(TEXT("It is held while it plays"), Held.IsValid());
			Run(1.5);
			TestFalse(TEXT("It is held after the change"), Held.IsValid());
		});

		It(TEXT("holds no sound of a track that is taken away, be the show over or not"), [this]() {
			for (const double From : {1.0, 3.5})
			{
				TSharedPtr<const FSoundClip> Track = TickingTrack(4.0);
				const TWeakPtr<const FSoundClip> Held = Track;
				PlayTo(Track.ToSharedRef());
				Track.Reset();
				GoTo(From);
				Run(1.0);
				TestTrue(TEXT("It is held while it is there"), Held.IsValid());
				Conductor->PlayTrack({});
				Run(0.5);
				TestFalse(TEXT("It is held after that"), Held.IsValid());
			}
		});

		It(TEXT("lets the show play on by itself where a track is not heard"), [this]() {
			AddExpectedMessagePlain(TEXT("The sound is not heard"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
			PlayTo(TickingTrack(60.0));
			GoTo(10.0);
			constexpr double Frame = FRenderedSound::FrameSeconds;

			for (int32 Index = 0; Index < 180; ++Index)
			{
				Desk->Advance(Conductor->Follow(*Desk, Frame));
			}

			TestEqual(TEXT("Where it stands after three seconds, seconds"), Desk->Seconds(), 13.0 - FSoundConductor::PatienceSeconds, 0.05);
		});

		It(TEXT("is heard again with the next track where the one before fell silent"), [this]() {
			AddExpectedMessagePlain(TEXT("The sound is not heard"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
			PlayTo(TickingTrack(12.0 * BeatSeconds));
			FollowWith(TickingTrack(20.0), 0.0);
			GoTo(3.0);
			Run(1.0);

			// The output stands still, as it does while the system changes it.
			for (int32 Index = 0; Index < 60; ++Index)
			{
				Desk->Advance(Conductor->Follow(*Desk, FRenderedSound::FrameSeconds));
			}

			Run(2.0);
			TestEqual(TEXT("How often the desk went over"), Desk->Turns(), 1U);
			// Its first beat comes in with the run's own fade, while the light waits for the output.
			const int32 Started = Rendered->Rendered();
			Run(3.0);
			TestTrue(TEXT("The next one is heard, with the light"), TestTogether(TEXT("After the silence"), Started) >= 3);
		});

		It(TEXT("keeps the light with a track over ten minutes: led in, held, played on, jumped and slowed by long frames"), [this]() {
			PlayTo(TickingTrack(660.0));
			Start(Opening::LengthSeconds - 2.0);
			Run(122.0);
			SetPlaying(false);
			Run(1.0);
			SetPlaying(true);
			Run(120.0);
			GoTo(400.3);
			Run(60.0);
			GoTo(130.1);
			Run(60.0);

			// A picture that comes four times as seldom, as on a machine that is busy.
			for (int32 Slow = 0; Slow < 900; ++Slow)
			{
				Rendered->Run(3.0 * FRenderedSound::FrameSeconds, [](double) {});
				Run(FRenderedSound::FrameSeconds);
			}

			Run(180.0);
			const int32 Heard = TestTogether(TEXT("Over ten minutes"), 0);
			TestTrue(FString::Printf(TEXT("%d beats are heard in %.0f s"), Heard, static_cast<double>(Rendered->Rendered()) / FRenderedSound::SampleRate), Heard > 1250);
		});
	});
}

#endif
