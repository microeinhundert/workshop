#include "Misc/AutomationTest.h"

#include "AudioDevice.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "Misc/App.h"

#include "HallSound/HallAcoustics.h"
#include "HallSound/HallSoundComponent.h"
#include "HallSound/OutputLatency.h"
#include "RenderedSound.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The PA in the hall as the engine's mixer renders it: when a run
 * is heard, how loud it is at each View and what the hall adds.
 */
BEGIN_DEFINE_SPEC(FHallSoundSpec, "Perihelion.HallSound", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world and its sound, while a test runs.
 */
TUniquePtr<Perihelion::FRenderedSound> Rendered;

/**
 * The PA in it.
 */
UPerihelionHallSoundComponent* Pa = nullptr;

/**
 * A noise that is alike at every moment, some seconds long.
 */
static TArray<Perihelion::FSoundCue> Noise(const double Seconds, const float Peak)
{
	const TSharedRef<Perihelion::FSoundClip> Clip = MakeShared<Perihelion::FSoundClip>();
	const FRandomStream Random(7);

	for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * Clip->SampleRate); ++Frame)
	{
		Clip->Samples.Add(Perihelion::SoundClips::SampleOf(Random.FRandRange(-Peak, Peak)));
	}

	return {{.Clip = Clip}};
}

/**
 * Plays the sound on without anything else.
 */
void Run(const double Seconds) const
{
	Rendered->Run(Seconds, [](double) {});
}

/**
 * How loud a noise is at a place of the stage plan, metres, dB of full scale.
 */
double LevelAt(const FVector& Place) const
{
	Rendered->Listen(Place);
	Pa->Lay(Noise(1.0, 0.5f));
	Pa->Play(0.0);
	const int32 From = Rendered->Rendered();
	Run(1.0);

	return Rendered->Decibels(From + Perihelion::FRenderedSound::SampleRate / 2, Rendered->Rendered());
}

/**
 * Makes a world with the PA in it, open, and a listener on the floor.
 */
void Open()
{
	Rendered = MakeUnique<Perihelion::FRenderedSound>();
	AActor* const Owner = Rendered->World().SpawnActor<AActor>();
	Pa = NewObject<UPerihelionHallSoundComponent>(Owner);
	Pa->RegisterComponent();
	Pa->Open();
	Rendered->Listen(FVector(0.0, 1.7, 30.0));
}

/**
 * Ends the world, and the PA with it.
 */
void Close()
{
	Pa->Close();
	Pa = nullptr;
	Rendered.Reset();
}

END_DEFINE_SPEC(FHallSoundSpec)

void FHallSoundSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Open();
	});

	AfterEach([this]() {
		Close();
	});

	It(TEXT("is silent until it plays"), [this]() {
		Run(0.2);

		TestEqual(TEXT("The loudest sample"), Rendered->Peak(0, Rendered->Rendered()), 0.0f);
		TestFalse(TEXT("No moment is heard"), Pa->Heard().IsSet());
	});

	It(TEXT("is heard within two blocks of being asked for, at the moment it says"), [this]() {
		Run(0.1);
		const int32 Asked = Rendered->Rendered();
		// A cue a quarter of a second into the run, so the way from the start to it is measured too.
		TArray<FSoundCue> Cues = Noise(0.2, 0.5f);
		Cues[0].Seconds = 5.25;
		Pa->Lay(Cues);
		Pa->Play(5.0);
		Run(0.1);
		const TOptional<double> Heard = Pa->Heard();
		const int32 At = Rendered->Rendered();
		Run(0.4);
		const TOptional<int32> First = Rendered->FirstLouder(0.0f, Asked);

		if (TestTrue(TEXT("It is heard"), Heard.IsSet() && First.IsSet()))
		{
			TestTrue(TEXT("It started within two blocks"), *First - Asked >= FRenderedSound::SampleRate / 4 && *First - Asked <= FRenderedSound::SampleRate / 4 + 2 * FRenderedSound::BlockFrames);
			// The cue is 5.25 s in, and stood so far ahead of what was heard when the moment was asked for. The
			// mixer's resampler smears a start by a few samples.
			TestEqual(TEXT("The moment it said, seconds"), *Heard, 5.25 - static_cast<double>(*First - At) / FRenderedSound::SampleRate, 0.001);
		}
	});

	It(TEXT("says the moment that is heard, which is behind the one it renders by what the output takes"), [this]() {
		Pa->AskLatency([](const FAudioDevice&) {
			return 0.1;
		});
		Run(0.1);
		const int32 Asked = Rendered->Rendered();
		TArray<FSoundCue> Cues = Noise(0.2, 0.5f);
		Cues[0].Seconds = 5.25;
		Pa->Lay(Cues);
		Pa->Play(5.0);
		Run(0.05);
		TestFalse(TEXT("Nothing of the run is heard while its first sample is on its way"), Pa->Heard().IsSet());
		Run(0.15);
		const TOptional<double> Heard = Pa->Heard();
		const int32 At = Rendered->Rendered();
		Run(0.4);
		const TOptional<int32> First = Rendered->FirstLouder(0.0f, Asked);

		if (TestTrue(TEXT("It is heard"), Heard.IsSet() && First.IsSet()))
		{
			// The cue is 5.25 s in; what is heard is what was rendered a tenth of a second before.
			TestEqual(TEXT("The moment it said, seconds"), *Heard, 5.25 - static_cast<double>(*First - At) / FRenderedSound::SampleRate - 0.1, 0.001);
		}
	});

	It(TEXT("lays a cue over a run that plays, which goes on untouched, and lifts it for the runs after"), [this]() {
		/**
		 * Plays a second of noise in a world of its own and, a tenth of a second in, lays a louder noise over it that
		 * starts at half a second, or lays nothing. Gives what was rendered.
		 */
		const auto Played = [this](const bool bIsLaidOver) {
			Close();
			Open();
			Pa->Lay(Noise(1.0, 0.1f));
			Pa->Play(0.0);
			Run(0.1);

			if (bIsLaidOver)
			{
				TArray<FSoundCue> Over = Noise(0.2, 0.5f);
				Over[0].Seconds = 0.5;
				TestTrue(TEXT("A cue at half a second can be heard whole"), Pa->Reachable().Get(1.0) < 0.5 && Pa->Reachable().Get(0.0) > 0.1);
				Pa->LayOver(Over);
			}

			Run(0.9);

			return TArray<float>(Rendered->Samples());
		};

		TestFalse(TEXT("Nothing can be laid over while nothing plays"), Pa->Reachable().IsSet());
		const TArray<float> Alone = Played(false);
		const TArray<float> Over = Played(true);
		const TOptional<int32> First = SoundSamples::FirstLouder(Over, 0.15f);
		const int32 Half = FRenderedSound::SampleRate / 2;
		TestFalse(TEXT("The noise alone is never as loud as the cue"), SoundSamples::FirstLouder(Alone, 0.15f).IsSet());

		if (TestTrue(TEXT("The cue that was laid over is heard"), First.IsSet()))
		{
			TestTrue(TEXT("At half a second, within two blocks"), *First >= Half && *First <= Half + 2 * FRenderedSound::BlockFrames);
			TestEqual(TEXT("What is heard until then is what plays without it"), TArray<float>(MakeArrayView(Over).Left((*First - 64) * 2)), TArray<float>(MakeArrayView(Alone).Left((*First - 64) * 2)));
		}

		// Until the hall has rung out.
		Pa->Silence();
		Run(8.0);
		const int32 Again = Rendered->Rendered();
		Pa->Lay(Noise(1.0, 0.1f));
		Pa->Play(0.0);
		Run(1.0);
		TestTrue(TEXT("The noise is heard again"), Rendered->Peak(Again, Rendered->Rendered()) > 0.01f);
		TestFalse(TEXT("A run after another was laid out is without the cue"), Rendered->FirstLouder(0.15f, Again).IsSet());
	});

	It(TEXT("lets a cue be laid over a run only a quarter second after its start, also before the run has said anything"), [this]() {
		Pa->Lay(Noise(4.0, 0.1f));
		Pa->Play(2.0);
		// The thread that renders may have taken the order and rendered blocks of it before it is heard to say so.
		TestEqual(TEXT("The earliest moment a cue can be laid over at before anything is rendered, seconds"), Pa->Reachable().Get(0.0), 2.25);
		Run(0.1);
		const double Later = Pa->Reachable().Get(0.0);
		// What the thread last said is a block or two old, and it says the start of the block it renders.
		TestTrue(FString::Printf(TEXT("A tenth of a second on it is as much later, within the two blocks its word is old by: %.3f s"), Later), Later > 2.35 - 2.0 * FRenderedSound::BlockFrames / FRenderedSound::SampleRate && Later <= 2.35);
	});

	It(TEXT("takes no cue whose clip has another rate than the device's, so nothing is converted as it is laid over"), [this]() {
		Pa->Lay(Noise(1.0, 0.1f));
		Pa->Play(0.0);
		Run(0.1);
		TArray<FSoundCue> Over = Noise(0.2, 0.5f);
		const TSharedRef<FSoundClip> Slower = MakeShared<FSoundClip>(*Over[0].Clip);
		Slower->SampleRate = FRenderedSound::SampleRate / 2;
		Over[0] = {.Clip = Slower, .Seconds = 0.5};
		Pa->LayOver(Over);
		Run(0.9);

		TestTrue(TEXT("The noise that was laid out is heard"), Rendered->Peak(0, Rendered->Rendered()) > 0.01f);
		TestFalse(TEXT("The louder cue is not"), Rendered->FirstLouder(0.15f, 0).IsSet());
	});

	It(TEXT("takes the hall's answer off the device as it closes"), [this]() {
		Run(0.1);
		TestNotNull(TEXT("What answers while it is open"), Rendered->Device().GetCurrentReverbEffect());
		Pa->Close();
		Run(0.1);

		TestNull(TEXT("What answers once it is closed"), Rendered->Device().GetCurrentReverbEffect());
	});

	It(TEXT("is softer the farther a listener stands, and at half the front's level at the hall's far end at the least"), [this]() {
		const double Front = LevelAt(FVector(0.0, 1.67, 12.0));
		const double Floor = LevelAt(FVector(0.0, 2.58, 34.0));
		const double Far = LevelAt(FVector(0.0, 16.0, 74.0));
		AddInfo(FString::Printf(TEXT("Front %.1f dB, Floor %.1f dB, far end %.1f dB"), Front, Floor, Far));

		TestTrue(TEXT("Softer at the Floor than at the front"), Floor < Front);
		TestTrue(TEXT("Softer still at the far end"), Far < Floor);
		TestTrue(TEXT("By no more than the sheet's fall"), Far > Front + HallAcoustics::FarDecibels - 0.5);
	});

	It(TEXT("plays the left channel to the audience's left, and to the right of who faces it from the deck"), [this]() {
		TArray<FSoundCue> Cues = Noise(0.5, 0.5f);
		const TSharedRef<FSoundClip> Left = MakeShared<FSoundClip>();
		Left->Channels = ESoundChannels::Stereo;

		for (const int16 Sample : Cues[0].Clip->Samples)
		{
			Left->Samples.Add(Sample);
			Left->Samples.Add(0);
		}

		/**
		 * By how much the left ear hears more than the right, a ratio of their power.
		 */
		const auto LeftOverRight = [this, &Left](const FVector& Place, const bool bIsTurned) {
			Rendered->Listen(Place, bIsTurned);
			const int32 From = Rendered->Rendered();
			Pa->Lay({{{.Clip = Left}}});
			Pa->Play(0.0);
			Run(0.4);
			double Powers[2] = {0.0, 0.0};

			for (int32 Sample = (From + 4800) * 2; Sample < Rendered->Rendered() * 2; ++Sample)
			{
				Powers[Sample % 2] += FMath::Square(static_cast<double>(Rendered->Samples()[Sample]));
			}

			return Powers[0] / FMath::Max(Powers[1], 1e-12);
		};

		TestTrue(TEXT("From the floor"), LeftOverRight(FVector(0.0, 1.7, 30.0), false) > 1.2);
		TestTrue(TEXT("From the front row, turned to the audience"), LeftOverRight(FVector(0.0, 1.78, 20.0), true) < 1.0 / 1.2);
	});

	It(TEXT("rings on in the hall when it ends, falling as the sheet has it, and is silent then"), [this]() {
		Pa->Lay(Noise(1.0, 0.5f));
		Pa->Play(0.0);
		Run(1.0);
		const int32 End = Rendered->Rendered();
		const double Playing = Rendered->Decibels(End - 9600, End - 2400);
		Pa->Silence();
		Run(4.0);
		constexpr int32 Tenth = FRenderedSound::SampleRate / 10;
		const double Early = Rendered->Decibels(End + 2 * Tenth, End + 3 * Tenth);
		const double Later = Rendered->Decibels(End + 22 * Tenth, End + 23 * Tenth);
		const double Last = Rendered->Decibels(End + 39 * Tenth, End + 40 * Tenth);
		AddInfo(FString::Printf(TEXT("Playing %.1f dB, 0.2 s after %.1f, 2.2 s after %.1f, 3.9 s after %.1f"), Playing, Early, Later, Last));

		TestTrue(TEXT("The hall is heard under the sound, not over it"), Early < Playing - 6.0 && Early > Playing - 30.0);
		TestEqual(TEXT("How long it takes to fall by 60 dB, seconds"), 2.0 * 60.0 / (Early - Later), HallAcoustics::DecaySeconds, 0.3);
		TestTrue(TEXT("Silent in the end"), Last < -80.0);
	});

	It(TEXT("does not wait for hardware there is none of, and believes no output more than the longest wait"), [this]() {
		TestEqual(TEXT("The engine's share, seconds"), OutputLatency::OfEngine(Rendered->Device()), 0.0);
		TestEqual(TEXT("All of it, seconds"), OutputLatency::Of(Rendered->Device()), 0.0);
		TestTrue(TEXT("The machine's output"), OutputLatency::OfHardware() >= 0.0 && OutputLatency::OfHardware() <= OutputLatency::LongestSeconds);
		AddInfo(FString::Printf(TEXT("This machine's output takes %.1f ms"), 1000.0 * OutputLatency::OfHardware()));
	});

	It(TEXT("counts every buffer the engine queues for an output, and the one that plays"), [this]() {
		TestEqual(TEXT("Two buffers of 1,024 frames at 48 kHz, seconds"), OutputLatency::OfBuffers(2, 1024, 48000.0), 0.064, 1e-9);
	});

	It(TEXT("keeps the stage's sound when another app stands in front of it"), [this]() {
		TestEqual(TEXT("What the engine turns an app down to that is not in front"), FApp::GetUnfocusedVolumeMultiplier(), 1.0f);
	});
}

#endif
