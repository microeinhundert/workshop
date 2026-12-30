#pragma once

#include "CoreMinimal.h"

#include "HallLayout.h"
#include "VenueLayout.h"

/**
 * How the hall's air lies and moves: the shaders' own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::StageAirLayout
{
#include "StageAirLayout.ush"
}

/**
 * The haze the hazers keep in the hall, one air for every light that crosses it (`Shaders/StageHaze.ush`):
 * the volumetric fog has it from a volume material over a box that holds the hall, the moving heads'
 * shafts and the lasers from their own materials. A thin fill from wall to wall thickens with height,
 * since the warm haze rises and hangs among the rig, and the hazers' fresh haze drifts off the stage. The
 * droplets of a show's haze, about a micrometre across, absorb almost nothing, so each extinction here is
 * also the haze's scattering coefficient. Positions are metres in the stage plan's frame.
 */
namespace Perihelion::StageHaze
{
	/**
	 * The haze's material: a volume material whose extinction is the haze's at each
	 * point and time, scattering white light forward. The Generator writes it.
	 */
	inline constexpr const TCHAR* HazeMaterial = TEXT("M_StageHaze");

	/**
	 * The material's scalar parameter that scales every density: the
	 * share of the design's haze in the air (`Perihelion.Air.Haze`).
	 */
	inline constexpr const TCHAR* AmountParameter = TEXT("Amount");

	/**
	 * The material's colour for the light the haze beside the LED wall glows with,
	 * nits: the wall's own in the opening, black in the show, whose lamps light the haze.
	 */
	inline constexpr const TCHAR* WallGlowParameter = TEXT("WallGlow");

	/**
	 * The same beside the wings.
	 */
	inline constexpr const TCHAR* WingGlowParameter = TEXT("WingGlow");

	/**
	 * The share of the wings' glow the left ones have, 0 to 1.
	 */
	inline constexpr const TCHAR* LeftGlowParameter = TEXT("LeftGlow");

	/**
	 * How far from the LED wall its glow falls to a third, metres.
	 */
	inline constexpr double WallGlowReach = 4.0;

	/**
	 * How far from the wings theirs does, metres: it is gone well before
	 * the wall's picture, so that the black round the name stays black.
	 */
	inline constexpr double WingGlowReach = 1.2;

	/**
	 * How much light a gram of the haze's droplets scatters, square metres, by Mie's calculation for droplets of oil or
	 * glycol about 0.6 µm across (`projects/perihelion/docs/research/hall-air.md`).
	 */
	inline constexpr double SquareMetresPerGram = 4.9;

	/**
	 * The fill's extinction at the floor, per metre: 0.8 mg of droplets a cubic metre, through which
	 * the LED wall keeps five sixths of its light to the back of the floor 45 m away. The floor's
	 * haze is the thinnest in the hall, since the hazers' warm haze rises. With what the rig's layer
	 * and the hazers add, the hall holds as much as four hazers keep up against its ventilation.
	 */
	inline constexpr double HallExtinction = 0.004;

	/**
	 * What the rig's layer adds to the fill from 2 m up to its full under the roof at 16
	 * m, per metre: the rig hangs in 2 mg a cubic metre, through which one sees 390 m.
	 */
	inline constexpr double RigExtinction = 0.006;

	/**
	 * What each hazer adds where its fan has spread its haze, per metre: the
	 * hazers blow through the deck (`StageAirLayout`), so the air over it, where
	 * the beams of the apron and the rails stand, is the densest in the hall.
	 */
	inline constexpr double FreshExtinction = 0.048;

	/**
	 * The haze's anisotropy, the mean of its phase function's two lobes: its droplets throw light mostly forward, so a
	 * beam glows brightest seen toward its source and thin seen side-on.
	 */
	inline const double ForwardScattering = (1.0 - StageAirLayout::HazeBackwardShare) * StageAirLayout::HazeForward + StageAirLayout::HazeBackwardShare * StageAirLayout::HazeBackward;

	/**
	 * What a beam loses per metre on its way, in its shaft and in the pool it lands: the haze's mean extinction along a
	 * beam (the fill and half the rig's layer, which a beam between the rig and the deck crosses on average) reduced by
	 * its forward peak, since the light a droplet throws a few degrees forward stays in the beam (the transport
	 * approximation, extinction times one less the anisotropy). What the shaft scatters out the pool no longer has.
	 */
	inline const double BeamExtinction = (HallExtinction + 0.5 * RigExtinction) * (1.0 - ForwardScattering);

	/**
	 * The densities as the haze's HLSL takes them (`StageHazeMean`):
	 * the fill, the rig's layer and a hazer's fresh haze.
	 */
	inline const FLinearColor Densities(static_cast<float>(HallExtinction), static_cast<float>(RigExtinction), static_cast<float>(FreshExtinction));

	/**
	 * How much of the design's haze hangs in the hall: every density here is taken times it (`Perihelion.Air.Haze`), 1
	 * unless the console says otherwise. The game thread asks.
	 */
	PERIHELION_API double Share();

	/**
	 * The block of folded fog that repeats through the hall as the folds in its haze
	 * (`StageHazeFolds` in `Shaders/StageHaze.ush`): a volume texture whose red is the
	 * fog's density, its mean stored as `StageAirLayout::AirMean`, and whose other channels
	 * are the way a swirl of the air carries what floats there. The Generator writes it.
	 */
	inline constexpr const TCHAR* AirTexture = TEXT("T_StageAir");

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
