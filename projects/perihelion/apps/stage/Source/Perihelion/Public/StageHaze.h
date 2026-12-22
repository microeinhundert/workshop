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
	 * The fill's extinction at the floor, per metre: a meteorological visibility (3.912 over the extinction) of about 100 m, through which the LED wall keeps about a sixth of its light from the
	 * back of the floor 45 m away; the floor's haze is the thinnest in the hall, since the hazers' warm haze rises.
	 */
	inline constexpr double HallExtinction = 0.04;

	/**
	 * What the rig's layer adds to the fill from 2 m up to its full under the roof at 16 m, per metre: the rig hangs in a visibility of about 50 m, the dense end of what festival-grade hazers hold
	 * in a hall (a visibility of 40 to 50 m, an extinction of 0.08 to 0.1 per metre), where a flagship head's narrow shaft reads at tens of nits side-on.
	 */
	inline constexpr double RigExtinction = 0.04;

	/** What the bank over the stage adds, per metre: the hazers stand on the deck, so the air over it, up to the rig, is the densest in the hall. */
	inline constexpr double StageBankExtinction = 0.03;

	/** The haze's anisotropy: its droplets throw light mostly forward, so a beam glows brightest seen toward its source and thin seen side-on. */
	inline constexpr double ForwardScattering = 0.7;

	/**
	 * What a beam loses per metre on its way, in its shaft and in the pool it lands: the haze's mean extinction along a beam (the fill and half the rig's layer, which a beam between the rig and the
	 * deck crosses on average) reduced by its forward peak, since the light a droplet throws a few degrees forward stays in the beam (the transport approximation, extinction times one less the
	 * anisotropy). What the shaft scatters out the pool no longer has.
	 */
	inline constexpr double BeamExtinction = (HallExtinction + 0.5 * RigExtinction) * (1.0 - ForwardScattering);

	/** The densities as the haze's HLSL takes them (`StageHazeExtinction`): the fill, the rig's layer and the stage's bank. */
	inline const FLinearColor Densities(static_cast<float>(HallExtinction), static_cast<float>(RigExtinction), static_cast<float>(StageBankExtinction));

	/**
	 * How much of the design's haze hangs in the hall: every density here is taken times it (`Perihelion.Air.Haze`), 1
	 * unless the console says otherwise. The game thread asks.
	 */
	PERIHELION_API double Share();

	/**
	 * The block of folded fog that repeats through the hall as the mist in its air (`StageHazeMist` in
	 * `Shaders/StageHaze.ush`): a volume texture whose red is the fog's density, its mean stored as `AirMean`, and
	 * whose other channels are the way a swirl of the air carries what floats there. The Generator writes it.
	 */
	inline constexpr const TCHAR* AirTexture = TEXT("T_StageAir");

	/**
	 * How many voxels lie along each side of that block, as `StageAirVoxels` in the HLSL has it.
	 */
	inline constexpr int32 AirVoxels = 128;

	/**
	 * The share of a voxel's largest value that the mean density is stored as, as `StageAirMean` in the HLSL has it:
	 * the densest thread, under four times the mean, still fits.
	 */
	inline constexpr float AirMean = 0.25f;

	/** The box that holds the haze: the hall from wall to wall, from the floor to the roof, and from the upstage end to the back wall. */
	inline const FVector BoxCentre(0.0, 12.0, 26.3);
	inline const FVector BoxSize(66.0, 24.0, 92.6);
}
