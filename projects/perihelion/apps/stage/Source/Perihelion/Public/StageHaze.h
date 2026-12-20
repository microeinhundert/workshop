#pragma once

#include "CoreMinimal.h"

/**
 * The haze the hazers keep in the hall, drawn into the volumetric fog by a volume material over a box that holds the hall, and into each moving head's shaft by the beams' material: a thin fill
 * from wall to wall that thickens with height (the warm haze rises and hangs among the rig under the roof) and a denser bank over the stage, drifting and layering with the show's time
 * (`Shaders/StageHaze.ush`). The droplets of a show haze, about a micrometre across, absorb almost nothing, so each extinction here is also the haze's scattering coefficient. Positions are metres
 * in the stage plan's frame.
 */
namespace Perihelion::StageHaze
{
	/** The haze's material: a volume material whose extinction is the haze's at each point and time, scattering white light forward. The Generator writes it. */
	inline constexpr const TCHAR* HazeMaterial = TEXT("M_StageHaze");

	/** The material's scalar parameter that scales every density: the share of the design's haze in the air (`Perihelion.Air.Haze`). */
	inline constexpr const TCHAR* AmountParameter = TEXT("Amount");

	/**
	 * The fill's extinction at the floor, per metre: a meteorological visibility of about 300 m, through which the LED wall keeps about three fifths of its light from the back of the floor 45 m
	 * away. The haze a beam show runs: its shafts read from every seat while the wall stays clear.
	 */
	inline constexpr double HallExtinction = 0.012;

	/** What the rig's layer adds to the fill from 2 m up to its full under the roof at 16 m, per metre: the rig hangs in two to three times the floor's haze, as in a hall the hazers have filled. */
	inline constexpr double RigExtinction = 0.02;

	/** What the bank over the stage adds, per metre: the hazers stand on the deck, so the air over it, up to the rig, is the densest in the hall. */
	inline constexpr double StageBankExtinction = 0.012;

	/**
	 * The haze's mean extinction along a beam, per metre: the fill and half the rig's layer, which a beam between the rig and the deck crosses on average. A beam loses its light to the haze at
	 * this rate on its way, in its shaft and in the pool it lands, so what the shaft scatters out the pool no longer has.
	 */
	inline constexpr double BeamExtinction = HallExtinction + 0.5 * RigExtinction;

	/** The haze's anisotropy: its droplets throw light mostly forward, so a beam glows brightest seen toward its source and thin seen side-on. */
	inline constexpr double ForwardScattering = 0.7;

	/** The densities as the haze's HLSL takes them (`StageHazeExtinction`): the fill, the rig's layer and the stage's bank. */
	inline const FLinearColor Densities(static_cast<float>(HallExtinction), static_cast<float>(RigExtinction), static_cast<float>(StageBankExtinction));

	/** The box that holds the haze: the hall from wall to wall, from the floor to the roof, and from the upstage end to the back wall. */
	inline const FVector BoxCentre(0.0, 12.0, 26.3);
	inline const FVector BoxSize(66.0, 24.0, 92.6);
}
