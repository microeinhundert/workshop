#include "Misc/AutomationTest.h"

#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Misc/Paths.h"

#include "HallSound/HallSoundComponent.h"
#include "PerihelionStage.h"
#include "RenderedSound.h"
#include "Score.h"
#include "Score/Eclipse.h"
#include "Score/Opening.h"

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

	It(TEXT("beats a heart as the opening begins, together with its light, and never clips"), [this]() {
		Stage->StartShow({.bHasOpening = true});
		TArray<TPair<int32, double>> Lights;
		Rendered->Run(Opening::LengthSeconds + 4.0, [this, &Lights](const double Frame) {
			Stage->Tick(static_cast<float>(Frame));
			Lights.Emplace(Rendered->Rendered(), Opening::LengthSeconds - Stage->GetState().OpeningSecondsLeft);
		});
		const FString File = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Agent/opening-sound.wav"));
		TestTrue(TEXT("What was rendered is kept for an ear"), Rendered->Save(File));

		const TOptional<int32> First = Rendered->FirstLouder(0.001f);

		if (!TestTrue(TEXT("It is heard"), First.IsSet()))
		{
			return;
		}

		const TPair<int32, double>* const Light = Lights.FindByPredicate([&First](const TPair<int32, double>& Seen) {
			return Seen.Key >= *First;
		});
		TestEqual(TEXT("Where the light stands at the first stroke, seconds"), Light ? Light->Value : -1.0, 0.0, FRenderedSound::FrameSeconds);

		const float Loudest = Rendered->Peak(0, Rendered->Rendered());
		AddInfo(FString::Printf(TEXT("The loudest sample is %.1f dB of full scale; the file is %s"), 20.0 * FMath::LogX(10.0f, Loudest), *File));
		TestTrue(TEXT("Loud, and well below full scale"), Loudest > 0.1f && Loudest < 0.9f);

		constexpr double BeatFrames = 60.0 / Score::Tempo * FRenderedSound::SampleRate;
		const TArray<Eclipse::FStroke> Strokes = Eclipse::Strokes();
		const int32 Third = *First + FMath::RoundToInt32(Strokes[2].Beat * BeatFrames);
		TestTrue(TEXT("It beats again, out of near silence"), Rendered->Peak(Third, Third + 2400) > 3.0f * Rendered->Peak(Third - 1200, Third - 100));
		const int32 Still = *First + FMath::RoundToInt32((Strokes.Last().Beat + 8.0) * BeatFrames);
		TestTrue(TEXT("Nothing is heard once the light no longer beats"), Rendered->Peak(Still, Rendered->Rendered()) < 0.001f);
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
