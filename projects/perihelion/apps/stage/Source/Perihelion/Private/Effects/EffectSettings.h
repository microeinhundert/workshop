#pragma once

#include "CoreMinimal.h"

#include "JetLights.h"

/**
 * What the console says of the effect devices, as the parts that draw them read it (`UPerihelionEffectsPart`,
 * `UPerihelionJetFogPart`), and the judging lights that one of the settings turns on.
 *
 * A held stage shows its parts no new frame, so each part shows its last one again where a setting it reads changes.
 */
namespace Perihelion::EffectSettings
{
	/**
	 * Whether the effect devices draw and light at all (`Perihelion.Effects.Shown`).
	 */
	bool AreShown();

	/**
	 * Whether the CO2 jets are marched as the medium they are, or drawn as lit puffs (`Perihelion.Effects.JetMarched`).
	 */
	bool AreJetsMarched();

	/**
	 * The output of each judging light, lumens, 0 while they are off (`Perihelion.Effects.JudgingLumens`).
	 */
	float JudgingLumens();

	/**
	 * The half angle of a judging light's beam, degrees.
	 */
	inline constexpr double JudgingConeDegrees = 18.0;

	/**
	 * The half angle a judging light's beam is at full over, degrees.
	 */
	inline constexpr double JudgingFlatDegrees = 12.0;

	/**
	 * Where the judging lights look, metres in the stage plan: the middle of the apron's plumes.
	 */
	inline const FVector JudgingTarget(0.0, 3.5, 5.2);

	/**
	 * Where the judging lights hang, metres in the stage plan: over the front of house and upstage.
	 */
	inline const TStaticArray<FVector, 2> JudgingMounts = {FVector(0.0, 9.0, 24.0), FVector(-3.0, 11.0, -3.0)};

	/**
	 * The judging lights as heads, for what no light of the scene reaches; none while they are off.
	 */
	TArray<JetLights::FJetLight> JudgingHeads();
}
