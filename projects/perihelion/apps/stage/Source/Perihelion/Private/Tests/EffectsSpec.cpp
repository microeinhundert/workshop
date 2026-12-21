#include "Misc/AutomationTest.h"

#include "Components/PointLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "PerihelionStage.h"
#include "PropsLayout.h"
#include "Score.h"
#include "StagePart.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FEffectsSpec, "Perihelion.Effects", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The world the stage stands in while a test runs. */
UWorld* World = nullptr;

/** The stage. */
APerihelionStage* Stage = nullptr;

/** Hands a frame to every part, as the stage's tick does. */
void Show(const Perihelion::FShowFrame& Frame) const
{
	for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
	{
		Part->ShowFrame(Frame);
	}
}

END_DEFINE_SPEC(FEffectsSpec)

void FEffectsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The fireballs' light"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("EffectsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("stands over each flame unit and burns as bright as the flame level, dark between bursts"), [this]() {
			const TArray<FVector> Jets = PropsLayout::PyroJets();
			TArray<UPointLightComponent*> Fireballs;

			for (int32 Index = 0; Index < Jets.Num(); ++Index)
			{
				UPointLightComponent* const Fireball = FindObjectFast<UPointLightComponent>(Stage, *FString::Printf(TEXT("Fireball%d"), Index));

				if (!TestNotNull(*FString::Printf(TEXT("fireball %d"), Index), Fireball))
				{
					return;
				}

				TestEqual(*FString::Printf(TEXT("fireball %d's height over its unit, cm"), Index), Fireball->GetRelativeLocation().Z - StageSpace::Position(Jets[Index]).Z, 250.0, 1.0);
				TestEqual(*FString::Printf(TEXT("fireball %d's place across, cm"), Index), Fireball->GetRelativeLocation().Y, StageSpace::Position(Jets[Index]).Y, 0.1);
				Fireballs.Add(Fireball);
			}

			// A moment the fireballs rise through, and one between bursts.
			TOptional<double> Rising;
			TOptional<double> Between;

			for (double Seconds = 0.0; Seconds < 120.0 && (!Rising || !Between); Seconds += 0.05)
			{
				const double Level = Score::FrameAt(Seconds, false).Show.Effects.FlameLevel;

				if (!Rising && Level > 0.1 && Level < 0.9)
				{
					Rising = Seconds;
				}

				if (!Between && Level == 0.0 && Seconds > 1.0)
				{
					Between = Seconds;
				}
			}

			if (!TestTrue(TEXT("the score has a burst and a pause"), Rising.IsSet() && Between.IsSet()))
			{
				return;
			}

			const FShowFrame Burst = Score::FrameAt(*Rising, false);
			Show(Burst);

			for (const UPointLightComponent* const Fireball : Fireballs)
			{
				TestTrue(TEXT("a fireball burns"), Fireball->IsVisible());
				TestEqual(TEXT("its flux, lumens, at 60,000 times the flame level"), static_cast<double>(Fireball->Intensity), 60000.0 * Burst.Show.Effects.FlameLevel, 1.0);
			}

			Show(Score::FrameAt(*Between, false));

			for (const UPointLightComponent* const Fireball : Fireballs)
			{
				TestFalse(TEXT("a fireball is dark between bursts"), Fireball->IsVisible());
			}
		});
	});
}

#endif
