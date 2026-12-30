#include "Misc/AutomationTest.h"

#include "Components/RectLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "PerihelionStage.h"
#include "Score.h"
#include "Score/Opening.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The lights over the front rows that stand in for the screens' own in the opening.
 */
BEGIN_DEFINE_SPEC(FScreenSpillPartSpec, "Perihelion.ScreenSpillPart", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * Plays the opening from its start up to a beat of it.
 */
void PlayTo(double Beat) const;

/**
 * The lumens of the three lights, from the left to the right, 0 for one that is out.
 */
TArray<float> Lumens() const;

END_DEFINE_SPEC(FScreenSpillPartSpec)

void FScreenSpillPartSpec::PlayTo(const double Beat) const
{
	constexpr int32 Steps = 64;
	const double Seconds = Beat * 60.0 / Perihelion::Score::Tempo;
	Stage->StartShow({.bHasOpening = true});

	for (int32 Step = 0; Step < Steps; ++Step)
	{
		Stage->Tick(static_cast<float>(Seconds / Steps));
	}
}

TArray<float> FScreenSpillPartSpec::Lumens() const
{
	TArray<float> Given;

	for (int32 Index = 0; Index < 3; ++Index)
	{
		const URectLightComponent* const Light = FindObjectFast<URectLightComponent>(Stage, FName(*FString::Printf(TEXT("ScreenSpill%d"), Index)));
		Given.Add(Light && Light->IsVisible() ? Light->Intensity : 0.0f);
	}

	return Given;
}

void FScreenSpillPartSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("ScreenSpillPartSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("lights the front rows from the skin on every screen, and from the right alone as the Earth comes"), [this]() {
		PlayTo(18.5);

		for (const float Given : Lumens())
		{
			TestTrue(TEXT("Lit by the skin"), Given > 0.0f);
		}

		PlayTo(25.5);
		const TArray<float> Crossed = Lumens();
		TestTrue(TEXT("The sun lights the middle"), Crossed[1] > 0.0f);
		TestTrue(TEXT("The Earth is over the left"), Crossed[0] < 0.1f * Crossed[2]);
	});

	It(TEXT("is out in the black and in the show"), [this]() {
		PlayTo(Opening::BlackBeat + 0.5);
		TestEqual(TEXT("In the black"), Lumens(), TArray<float>({0.0f, 0.0f, 0.0f}));

		Stage->SetTransport({.Seconds = 20.0, .bIsPlaying = false});
		Stage->Tick(0.0f);
		TestEqual(TEXT("In the show"), Lumens(), TArray<float>({0.0f, 0.0f, 0.0f}));
	});
}

#endif
