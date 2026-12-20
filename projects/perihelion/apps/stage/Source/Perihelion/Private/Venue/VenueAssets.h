#pragma once

#include "CoreMinimal.h"

// Beside this header, so the editor module, which includes it by its path below `Source/`, finds it too.
#include "VenueLayout.h"

/**
 * The names of the venue's meshes that `StageAssets` lacks, shared by the Generator's venue step, which writes them, the venue part, which places them, and the props, which place the venue's
 * trusses too; `StageAssets::MeshPath` gives each one's package. The editor module includes this header by its path below `Source/`.
 */
namespace Perihelion::VenueAssets
{
	/** A truss of a kind: `SM_Truss_<length in centimetres>` for the standard section (as `StageAssets::TrussMesh` names it), `SM_TrussTower_<cm>` and `SM_TrussStand_<cm>` for the slimmer ones. */
	PERIHELION_API FString TrussMesh(const VenueLayout::FTrussType& Type);

	/** One roof girder with its flanges, the hall's length, instanced 11 times. */
	inline constexpr const TCHAR* RoofGirderMesh = TEXT("SM_RoofGirder");

	/** One crossed pair of roof braces between two girders, instanced 120 times. */
	inline constexpr const TCHAR* RoofBraceMesh = TEXT("SM_RoofBrace");

	/** One wall column with its corbel and base, instanced 17 times per side. */
	inline constexpr const TCHAR* WallColumnMesh = TEXT("SM_WallColumn");

	/** The hall's emissive faces (not Nanite): the LED wall, its wings, the booth's LED panel, the balcony strips, the roof spines and the washes' canopies. */
	inline constexpr const TCHAR* ScreensMesh = TEXT("SM_Screens");

	/** One rail's LED strip (not Nanite), moved with its rail. */
	inline constexpr const TCHAR* RailScreenMesh = TEXT("SM_RailScreen");

	/** One flown batten's two ribbon screens (not Nanite), moved with its batten. */
	inline constexpr const TCHAR* BattenScreenMesh = TEXT("SM_BattenScreen");

	/** The material slots of the venue's meshes that are not drawn with a finish, each named after the material that draws it. */
	namespace Slots
	{
		inline constexpr const TCHAR* Baffle = TEXT("Baffle");
		inline constexpr const TCHAR* Black = TEXT("Black");
		inline constexpr const TCHAR* Canopy = TEXT("Canopy");
		inline constexpr const TCHAR* Ceiling = TEXT("Ceiling");
		inline constexpr const TCHAR* Floor = TEXT("Floor");
		inline constexpr const TCHAR* Led = TEXT("Led");
		inline constexpr const TCHAR* Ribbon = TEXT("Ribbon");
		inline constexpr const TCHAR* SpineLed = TEXT("SpineLed");
		inline constexpr const TCHAR* Strip = TEXT("Strip");
		inline constexpr const TCHAR* Wall = TEXT("Wall");
	}
}
