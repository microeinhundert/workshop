#include "Misc/AutomationTest.h"

#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

#include "HallSound/HallSoundComponent.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningHeart.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * What is heard of the stage itself, with the sounds the Generator built, in a world whose sound is rendered.
 */
BEGIN_DEFINE_SPEC(FStageSoundSpec, "Perihelion.StageSound", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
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
		Stage->Tick(static_cast<float>(Frame));
	});
}

END_DEFINE_SPEC(FStageSoundSpec)

void FStageSoundSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Rendered = MakeUnique<FRenderedSound>();
		Rendered->AddPlayer();
		Stage = Rendered->World().SpawnActor<APerihelionStage>();
		Stage->DispatchBeginPlay();
	});

	AfterEach([this]() {
		Stage->Destroy();
		Stage = nullptr;
		Rendered.Reset();
	});

	It(TEXT("beats a heart as the opening begins, together with its light, over a bed that is barely there"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		TArray<TPair<int32, double>> Lights;
		Rendered->Run(6.0, [this, &Lights](const double Frame) {
			Stage->Tick(static_cast<float>(Frame));
			Lights.Emplace(Rendered->Rendered(), Opening::LengthSeconds - Stage->GetState().OpeningSecondsLeft);
		});

		// The bed is under this level while the heart beats, and a stroke far over it.
		constexpr float Stroke = 0.02f;
		const TOptional<int32> First = Rendered->FirstLouder(Stroke);

		if (!TestTrue(TEXT("It is heard"), First.IsSet()))
		{
			return;
		}

		const TPair<int32, double>* const Light = Lights.FindByPredicate([&First](const TPair<int32, double>& Seen) {
			return Seen.Key >= *First;
		});
		TestEqual(TEXT("Where the light stands at the first stroke, seconds"), Light ? Light->Value : -1.0, 0.0, FRenderedSound::FrameSeconds);

		constexpr double BeatFrames = 60.0 / Score::Tempo * FRenderedSound::SampleRate;
		const TConstArrayView<Opening::FStroke> Strokes = Opening::Strokes();
		const int32 Third = *First + FMath::RoundToInt32(Strokes[2].Beat * BeatFrames);
		const float Between = Rendered->Peak(Third - 1200, Third - 100);
		AddInfo(FString::Printf(TEXT("A stroke is heard at %.1f dB of full scale at its loudest, and between two strokes the loudest sample is at %.1f dB"), 20.0 * FMath::LogX(10.0f, Rendered->Peak(Third, Third + 2400)), 20.0 * FMath::LogX(10.0f, Between)));
		TestTrue(TEXT("It beats again, out of near silence"), Rendered->Peak(Third, Third + 2400) > 3.0f * Between);
		TestTrue(TEXT("The bed is there between two strokes, barely"), Between > 0.0f && Between < Stroke);
	});

	It(TEXT("strikes with the sun and the name, is nearly silent between them, holds its breath in the dark, strikes the show's first beat with the light, and never clips"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		TOptional<int32> Struck;
		Rendered->Run(Opening::LengthSeconds + 6.0, [this, &Struck](const double Frame) {
			Stage->Tick(static_cast<float>(Frame));

			if (!Struck && Stage->GetState().OpeningSecondsLeft <= 0.0)
			{
				Struck = Rendered->Rendered();
			}
		});

		if (!TestTrue(TEXT("The show's first beat comes"), Struck.IsSet()))
		{
			return;
		}

		constexpr int32 Rate = FRenderedSound::SampleRate;
		constexpr double BeatFrames = 60.0 / Score::Tempo * Rate;

		/**
		 * The mean level between two beats of the opening, dB of full scale, counted back from the hit.
		 */
		const auto Level = [this, &Struck, BeatFrames](const double From, const double To) {
			return Rendered->Decibels(*Struck + FMath::RoundToInt32((From - Opening::Beats) * BeatFrames), *Struck + FMath::RoundToInt32((To - Opening::Beats) * BeatFrames));
		};

		const double Still = Level(7.0, 8.0);
		const double Sun = Level(Opening::CrossingBeat, Opening::CrossingBeat + 1.0);
		const double Ring = Level(Opening::WelcomeBeat, Opening::NameBeat - 1.5);
		const double Name = Level(Opening::NameBeat, Opening::NameBeat + 1.0);
		const double Risen = Level(Opening::BlackBeat - 1.0, Opening::BlackBeat);
		const double Dark = Level(Opening::BlackBeat + 0.5, Opening::Beats - 0.05);
		const double Hit = Rendered->Decibels(*Struck + Rate / 100, *Struck + Rate / 2);
		const float Loudest = Rendered->Peak(0, Rendered->Rendered());
		AddInfo(FString::Printf(TEXT("Mean levels, dB of full scale at the Floor View: after a stroke of the heart %.1f, the sun's first beat %.1f, the ring %.1f, the name's first beat %.1f, the last beat before the dark %.1f, the dark's second half %.1f, "
									 "the hit's first half second %.1f. The loudest sample is at %.1f dB."),
			Still, Sun, Ring, Name, Risen, Dark, Hit, 20.0 * FMath::LogX(10.0f, Loudest)));

		TestTrue(TEXT("The sun strikes"), Sun > Still + 6.0);
		TestTrue(TEXT("The ring is nearly silent"), Ring < Sun - 12.0);
		TestTrue(TEXT("The name strikes out of it"), Name > Ring + 10.0);
		TestTrue(TEXT("The bed climbs to the dark"), Risen > Ring + 6.0);
		// The bed itself is silent to the sample; what is heard in the dark is the hall's answer to the rise.
		TestTrue(TEXT("Only the hall is heard in the dark, far under the rise"), Dark < Risen - 20.0);
		TestTrue(TEXT("The hit is the loudest of all"), Hit > FMath::Max3(Sun, Name, Risen) + 2.0);

		const TOptional<int32> First = Rendered->FirstLouder(4.0f * Rendered->Peak(*Struck - Rate / 10, *Struck - Rate / 50), *Struck - Rate / 10);

		if (TestTrue(TEXT("The hit is heard"), First.IsSet()))
		{
			TestTrue(FString::Printf(TEXT("It falls on the show's first beat within a frame of the picture: %.1f ms off"), 1000.0 * (*First - *Struck) / Rate), FMath::Abs(*First - *Struck) <= FMath::RoundToInt32(FRenderedSound::FrameSeconds * Rate));
		}

		// 3 dB of room under full scale, for a View that stands nearer to the PA than the Floor.
		TestTrue(TEXT("Loud, and well below full scale"), Loudest > 0.1f && Loudest < 0.708f);
		TestTrue(TEXT("Nothing is heard once the hit has rung out"), Rendered->Peak(*Struck + FMath::RoundToInt32((Opening::RingSeconds + 1.5) * Rate), Rendered->Rendered()) < 0.01f);
	});

	It(TEXT("holds the bed without a click, and goes on with it as loud"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		// Onto the star's skin, whose roar is as loud after the hold as before.
		Run(7.9);
		const int32 Held = Rendered->Rendered();
		Stage->SetTransport({.bIsPlaying = false});
		Run(6.0);
		const int32 On = Rendered->Rendered();
		Stage->SetTransport({.bIsPlaying = true});
		Run(1.0);

		constexpr int32 Rate = FRenderedSound::SampleRate;
		const float Before = Rendered->LargestStep(Held - Rate / 2, Held);
		const double Playing = Rendered->Decibels(Held - Rate / 2, Held);
		AddInfo(FString::Printf(TEXT("The largest step from sample to sample is %.5f before the hold, %.5f over it and %.5f as it goes on"), Before, Rendered->LargestStep(Held, Held + Rate / 10), Rendered->LargestStep(On, On + Rate / 10)));
		TestTrue(TEXT("No step over the hold is larger than the bed's own"), Rendered->LargestStep(Held, Held + Rate / 10) <= 1.5f * Before);
		TestTrue(TEXT("Only the hall is heard while it is held, and ever less of it"), Rendered->Decibels(On - Rate, On) < Playing - 40.0);
		TestTrue(TEXT("No step is larger as it goes on"), Rendered->LargestStep(On, On + Rate / 10) <= 1.5f * Before);
		TestEqual(TEXT("It goes on as loud, dB"), Rendered->Decibels(On + Rate / 2, On + Rate), Playing, 4.0);
	});

	It(TEXT("leaves the last of the rise, the dark and the hit of an opening that is skipped"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		Run(10.0);
		const int32 Skipped = Rendered->Rendered();
		Stage->SkipOpening({});
		TOptional<int32> Struck;
		Rendered->Run(3.0, [this, &Struck](const double Frame) {
			Stage->Tick(static_cast<float>(Frame));

			if (!Struck && Stage->GetState().OpeningSecondsLeft <= 0.0)
			{
				Struck = Rendered->Rendered();
			}
		});

		if (!TestTrue(TEXT("The show's first beat comes within a second and a half"), Struck.IsSet() && *Struck - Skipped < 3 * FRenderedSound::SampleRate / 2))
		{
			return;
		}

		constexpr int32 Rate = FRenderedSound::SampleRate;
		constexpr int32 BeatFrames = 60 * Rate / Score::Tempo;
		const double Rise = Rendered->Decibels(*Struck - 7 * BeatFrames / 4, *Struck - BeatFrames);
		const double Dark = Rendered->Decibels(*Struck - BeatFrames / 2, *Struck - Rate / 50);
		const double Hit = Rendered->Decibels(*Struck + Rate / 100, *Struck + Rate / 2);
		AddInfo(FString::Printf(TEXT("Mean levels, dB of full scale: the last of the rise %.1f, the dark's second half %.1f, the hit's first half second %.1f"), Rise, Dark, Hit));
		TestTrue(TEXT("The last of the rise is heard"), Rise > -40.0);
		TestTrue(TEXT("The dark is far under it"), Dark < Rise - 15.0);
		TestTrue(TEXT("The hit is heard on the show's first beat"), Hit > Rise + 3.0 && Rendered->Peak(*Struck, *Struck + Rate / 4) > 4.0f * Rendered->Peak(*Struck - Rate / 10, *Struck - Rate / 50));
	});

	It(TEXT("moves the opening on with the sound that is heard, not by how long the picture's frames say they were"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		// Each frame says it took twice as long as the sound that came with it.
		Rendered->Run(2.0, [this](const double Frame) {
			Stage->Tick(static_cast<float>(2.0 * Frame));
		});

		TestEqual(TEXT("Where the opening stands after two seconds of sound, seconds"), Opening::LengthSeconds - Stage->GetState().OpeningSecondsLeft, 2.0, 3.0 * FRenderedSound::FrameSeconds);
	});

	It(TEXT("is heard from where the View's camera stands"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		Run(0.1);
		const FVector Listener = Rendered->Listener();
		AddInfo(FString::Printf(TEXT("The listener stands at %s"), *Listener.ToString()));

		// The Floor View of the design sheet, cm in the engine's frame.
		TestTrue(TEXT("At the Floor View, to a centimetre"), FVector::Dist(Listener, FVector(-3400.0, 0.0, 258.0)) < 1.0);
	});

	It(TEXT("is silent in a show that starts without the opening"), [this]() {
		Stage->StartShow({.bHasOpening = false});
		Run(1.0);

		TestEqual(TEXT("The loudest sample"), Rendered->Peak(0, Rendered->Rendered()), 0.0f);
	});

	It(TEXT("leaves no sound behind where it ends"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		Run(0.5);
		Stage->Destroy();
		const int32 Ended = Rendered->Rendered();
		Rendered->Run(4.0, [](double) {});

		TestTrue(TEXT("Silent once the hall has rung out"), Rendered->Peak(Ended + 3 * FRenderedSound::SampleRate, Rendered->Rendered()) < 0.001f);
	});
}

#endif
