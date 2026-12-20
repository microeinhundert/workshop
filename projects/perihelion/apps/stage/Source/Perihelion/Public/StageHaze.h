#pragma once

#include "CoreMinimal.h"

/**
 * The haze the hazers keep in the hall, drawn into the volumetric fog by a volume material over a box that holds the band of air between the floor and the rig: its density drifts and layers
 * with the show's time (`Shaders/StageHaze.ush`). Positions are metres in the stage plan's frame.
 */
namespace Perihelion::StageHaze
{
	/** The haze's material: a volume material whose extinction is the band's at each point and time, scattering white light forward. The Generator writes it. */
	inline constexpr const TCHAR* HazeMaterial = TEXT("M_StageHaze");

	/** The material's scalar parameter for the haze's peak extinction, per metre. */
	inline constexpr const TCHAR* PeakParameter = TEXT("Peak");

	/**
	 * The haze's peak extinction where the band is densest, per metre: a beam show's haze, through which the LED wall keeps about a fifth of its light from the back of the floor 45 m away (veiled
	 * and glowing, as in a hazed hall) while a beam's shaft reads end to end. The haze's droplets absorb almost nothing, so this is also its scattering coefficient. At 0.2 the wall and the rig
	 * vanished from the floor (captures `r9_*`); at 0.03 the shafts seen across their length did (`r10_*`).
	 */
	inline constexpr double PeakExtinction = 0.05;

	/** The haze's anisotropy: its droplets, about a micrometre across, throw light mostly forward, so a beam glows brightest seen toward its source. */
	inline constexpr double ForwardScattering = 0.7;

	/** The box that holds the haze: the hall from wall to wall and from the upstage end to the back wall, up to 20 m. */
	inline const FVector BoxCentre(0.0, 10.0, 26.3);
	inline const FVector BoxSize(66.0, 20.0, 92.6);
}
