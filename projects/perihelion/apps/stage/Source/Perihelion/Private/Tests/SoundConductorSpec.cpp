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
 * Where the light stood as a frame began: the frame of sound that was rendered next, and the moment of the opening.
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
 * One tick.
 */
static TSharedRef<const Perihelion::FSoundClip> MakeTick()
{
	const TSharedRef<Perihelion::FSoundClip> Tick = MakeShared<Perihelion::FSoundClip>();

	for (int32 Frame = 0; Frame < 480; ++Frame)
	{
		Tick->Samples.Add((Frame % 24 < 12 ? 0.8f : -0.8f) * (1.0f - static_cast<float>(Frame) / 480.0f));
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
		Desk->Advance(Conductor->Follow(*Desk, Frame));
		Lights.Add({.Frame = Rendered->Rendered(), .Moment = Desk->Now().Position()});
	});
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
	Desk->StartShow(Perihelion::FShowMoment{.OpeningSeconds = 0.0}.At(Seconds));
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
			AddExpectedMessagePlain(TEXT("The opening's sound is not heard"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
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
	});
}

#endif
