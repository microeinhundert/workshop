#pragma once

#include "CoreMinimal.h"

#include "JetLights.h"

class UMaterialInstanceDynamic;

/**
 * A CO2 jet's fog as the stage draws it: a box around the jet whose material marches each view ray through the jet's
 * plume (`Shaders/StageJet.ush`).
 *
 * The fog is a medium: it is seen through where it is thin, takes the colour of the beams that cross it and has no
 * surface. The plume is the one the beams read (`PlumeBlock`), so what a beam loses in it and what it lights are the
 * same fog. Positions are metres in the stage plan's frame.
 */
namespace Perihelion::JetFog
{
	/**
	 * The fog's material. The Generator writes it.
	 */
	inline constexpr const TCHAR* Material = TEXT("M_JetFog");

	/**
	 * The material's parameter for which plume of the block is this jet's.
	 */
	inline constexpr const TCHAR* PlumeParameter = TEXT("Plume");

	/**
	 * The material's parameter for the jet's outlet.
	 */
	inline constexpr const TCHAR* OutletParameter = TEXT("Outlet");

	/**
	 * The material's parameter for the light of the heads that the hall scatters onto the fog, nits. The LED wall's
	 * light the material works out itself, from the picture the wall shows.
	 */
	inline constexpr const TCHAR* HallParameter = TEXT("Hall");

	/**
	 * The material's parameter for how many heads light the fog.
	 */
	inline constexpr const TCHAR* LightCountParameter = TEXT("LightCount");

	/**
	 * How many vectors a head takes: its beam's apex and half angle's tangent; its axis and flat share; its candela and
	 * focus, metres; its image's right and tile in the images' atlas, -1 for a disc; its frosts' share and spread, and
	 * the share of its light that passes the image.
	 */
	inline constexpr int32 VectorsPerLight = 5;

	/**
	 * The box a jet's fog stays in, metres: about its outlet across, and from it up.
	 */
	inline const FVector BoxSize(5.0, 9.5, 5.0);

	/**
	 * The parameter that holds one of the heads' vectors, by its place among all of them.
	 */
	PERIHELION_API FString LightName(int32 Index);

	/**
	 * Hands a jet's fog the heads that light it.
	 */
	PERIHELION_API void Light(UMaterialInstanceDynamic& Fog, TConstArrayView<JetLights::FJetLight> Lights);
}
