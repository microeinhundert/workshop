#pragma once

#include "CoreMinimal.h"

#include "PlumeBlock.h"
#include "RigLights.h"
#include "ShowFrame.h"

/**
 * The heads that light a CO2 jet's fog.
 *
 * The fog is marched in its own material (`Shaders/StageJet.ush`), which no light of the scene reaches, so the jet is
 * handed the beams that cross it, as the rig's own material draws their shafts from them (`RigLights`): the strongest
 * few, since the rest add nothing an eye finds beside them. Positions are metres in the stage plan's frame.
 */
namespace Perihelion::JetLights
{
	/**
	 * How many heads light a jet at most: `STAGE_JET_LIGHTS` of the shader.
	 */
	inline constexpr int32 Capacity = 8;

	/**
	 * One head's beam and what it throws.
	 */
	struct FJetLight
	{
		/**
		 * The cone it fills.
		 */
		RigLights::FHeadBeam Beam;

		/**
		 * The share of its field's radius it is flat over.
		 */
		double FlatShare = 0.0;

		/**
		 * Its intensity on the axis, linear colour times candela.
		 */
		FLinearColor Candelas = FLinearColor::Black;

		/**
		 * The share of its beam's light its image lets through (`RigLights::PassedShare`): what the fog beside the beam
		 * and the hall round it glow with.
		 */
		double Passes = 1.0;

		/**
		 * Which head it is, in `RigLayout::Fixtures()` order; none for a light that is no head's.
		 */
		int32 Head = INDEX_NONE;

		/**
		 * The image it carries, which the rig knows (`UPerihelionRigLightsPart::ShownImage`); an open disc until it is
		 * asked.
		 */
		RigLights::FShownImage Image;
	};

	/**
	 * Every head of a frame that shines, with its beam as far as the rig reaches, each as an open disc.
	 */
	PERIHELION_API TArray<FJetLight> LitHeads(const FShowFrame& Frame);

	/**
	 * The strongest of the lit heads whose beams cross a plume, at most `Capacity`, the strongest first, each less what
	 * the haze scatters out of its beam before it reaches the plume.
	 */
	PERIHELION_API TArray<FJetLight> LightsOn(const PlumeBlock::FPlume& Plume, TConstArrayView<FJetLight> Lit);

	/**
	 * What the hall's haze and surfaces scatter of every lit head's light onto a jet, nits as an average over all
	 * directions. Dense fog scatters nearly all it takes, so where no beam meets it, it is as bright as this and the
	 * LED wall's light together (`Shaders/StageWallLight.ush`).
	 */
	PERIHELION_API FLinearColor HallLight(TConstArrayView<FJetLight> Lit);

	/**
	 * What they scatter of the light the lamps under the roof show in a frame, alike.
	 */
	PERIHELION_API FLinearColor RoofLight(const FShowFrame& Frame);
}
