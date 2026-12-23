#pragma once

#include "CoreMinimal.h"

#include "HallLayout.h"
#include "VenueLayout.h"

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
	 * The fill's extinction at the floor, per metre: about 2 mg of glycol droplets a cubic metre, at the 4 square
	 * metres a gram that droplets of about a micrometre scatter (Mie, an efficiency near 2.5), in the range a venue's
	 * breathing zone measures during a show (0.05 to 17 mg a cubic metre, a mean of 0.7: the SHAPE study of British
	 * Columbia's entertainment industry, 2003). It is a meteorological visibility (3.912 over the extinction) of about
	 * 500 m, through which the LED wall keeps 70 % of its light to the back of the floor 45 m away. The floor's haze is
	 * the thinnest in the hall, since the hazers' warm haze rises.
	 */
	inline constexpr double HallExtinction = 0.008;

	/**
	 * What the rig's layer adds to the fill from 2 m up to its full under the roof at 16 m, per metre: the rig hangs in
	 * about 5 mg a cubic metre, a visibility of about 200 m, the haze a beam show keeps among its heads. A theatrical
	 * fog is the next step up (8 to 24 mg a cubic metre measured in heavy fog, Cohen for ESTA, 1997), in which the wall
	 * would sink into a glowing cloud. A flagship head's narrow shaft reads at about 8 nits side-on and at hundreds
	 * looking toward its lens.
	 */
	inline constexpr double RigExtinction = 0.012;

	/**
	 * What the bank over the stage adds, per metre: the hazers stand on the deck, so the air over it, up to the rig, is
	 * the densest in the hall.
	 */
	inline constexpr double StageBankExtinction = 0.008;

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

	/**
	 * The middle of the box that holds the haze: the whole hall, from outer wall to outer wall and from the floor to
	 * the roof's deck, so the air ends nowhere before the building does.
	 */
	inline const FVector BoxCentre(0.0, HallLayout::DeckHeight / 2.0, VenueLayout::HallMiddle);

	/**
	 * That box's size.
	 */
	inline const FVector BoxSize(2.0 * HallLayout::OuterWall, HallLayout::DeckHeight, VenueLayout::HallLength);
}
