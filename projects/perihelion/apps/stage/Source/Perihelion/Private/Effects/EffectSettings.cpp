#include "Effects/EffectSettings.h"

#include "HAL/IConsoleManager.h"

namespace Perihelion::EffectSettings
{
	namespace
	{
		/**
		 * Whether the devices draw and light, to measure what they cost.
		 */
		TAutoConsoleVariable<bool> Shown(TEXT("Perihelion.Effects.Shown"), true, TEXT("Whether the effect devices draw and light at all, to measure what they cost: 0 hides them as the solo View does."));

		/**
		 * Which of the two ways a jet is drawn, to compare what they show and cost.
		 */
		TAutoConsoleVariable<bool> JetMarched(TEXT("Perihelion.Effects.JetMarched"), true, TEXT("Whether the CO2 jets are marched as the medium they are; 0 draws them as lit puffs."));

		/**
		 * The judging lights' output, off in the show.
		 */
		TAutoConsoleVariable<float> Judging(TEXT("Perihelion.Effects.JudgingLumens"), 0.0f,
			TEXT("The output of two spots, lumens, that light the apron from the front of house and from behind for judging the ") TEXT("effects under real fixture output (a flagship head gives about 50,000); 0 leaves them off."));
	}

	bool AreShown()
	{
		return Shown.GetValueOnGameThread();
	}

	bool AreJetsMarched()
	{
		return JetMarched.GetValueOnGameThread();
	}

	float JudgingLumens()
	{
		return Judging.GetValueOnGameThread();
	}

	TArray<JetLights::FJetLight> JudgingHeads()
	{
		TArray<JetLights::FJetLight> Heads;

		if (JudgingLumens() <= 0.0f)
		{
			return Heads;
		}

		const double Outer = FMath::DegreesToRadians(JudgingConeDegrees);
		const double Inner = FMath::DegreesToRadians(JudgingFlatDegrees);
		const float Candelas = JudgingLumens() / static_cast<float>(UE_DOUBLE_TWO_PI * (1.0 - FMath::Cos(Outer)));

		for (const FVector& Mount : JudgingMounts)
		{
			const FVector Axis = (JudgingTarget - Mount).GetSafeNormal();
			Heads.Add({
				.Beam = {.Apex = Mount, .Axis = Axis, .TanHalfAngle = FMath::Tan(Outer), .End = RigLights::Reach},
				.FlatShare = FMath::Tan(Inner) / FMath::Tan(Outer),
				.Candelas = FLinearColor(Candelas, Candelas, Candelas),
			});
		}

		return Heads;
	}
}
