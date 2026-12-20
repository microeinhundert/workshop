#pragma once

#include "CoreMinimal.h"

#include "Surfaces/TextureBaker.h"

namespace Perihelion
{
	/** The textures the stage's surfaces and screens sample, which the `SurfaceTextures` step bakes, and the size each tile covers in the world. */
	namespace SurfaceTextures
	{
		/** Four independent fields of soft turbulence in its channels, one tile 4 periods wide: the motion of the screens' content. */
		inline constexpr const TCHAR* Turbulence = TEXT("T_Turbulence");

		/** The grain of a surface: red a fine grain, green broad blotches, blue a speckle; one tile covers `GrainMetres`. */
		inline constexpr const TCHAR* Grain = TEXT("T_Grain");

		/** The metres one tile of `Grain` covers. */
		inline constexpr double GrainMetres = 0.5;

		/** The streaks of brushed metal, as a relief; one tile covers `BrushedMetres`. */
		inline constexpr const TCHAR* BrushedRelief = TEXT("T_Brushed_N");

		/** The metres one tile of `BrushedRelief` covers. */
		inline constexpr double BrushedMetres = 0.2;

		/** A deck panel, 2 m across and 1 m deep: red its joints, green its bolt heads, blue its wear. */
		inline constexpr const TCHAR* DeckPanel = TEXT("T_DeckPanel");

		/** The relief of a deck panel: the grooves of its joints and the domes of its bolts. */
		inline constexpr const TCHAR* DeckPanelRelief = TEXT("T_DeckPanel_N");

		/** The size of a deck panel in metres, across and deep. */
		inline const FVector2D DeckPanelMetres(2.0, 1.0);

		/** A floor tile, 2 m square: red its joints, blue its wear. */
		inline constexpr const TCHAR* FloorTile = TEXT("T_FloorTile");

		/** The relief of a floor tile: the grooves of its joints. */
		inline constexpr const TCHAR* FloorTileRelief = TEXT("T_FloorTile_N");

		/** The size of a floor tile in metres. */
		inline constexpr double FloorTileMetres = 2.0;

		/** An acoustic wall panel, 2.35 m square: red the gaps between panels, green the aluminium frame. */
		inline constexpr const TCHAR* WallPanel = TEXT("T_WallPanel");

		/** The relief of a wall panel: its fabric-covered ribs and the frame around them. */
		inline constexpr const TCHAR* WallPanelRelief = TEXT("T_WallPanel_N");

		/** The size of a wall panel in metres. */
		inline constexpr double WallPanelMetres = 2.35;

		/** Rubber: red its albedo grain, green its roughness grain; one tile covers `RubberMetres`. */
		inline constexpr const TCHAR* Rubber = TEXT("T_Rubber");

		/** The pebbled relief of rubber. */
		inline constexpr const TCHAR* RubberRelief = TEXT("T_Rubber_N");

		/** The metres one tile of `Rubber` covers. */
		inline constexpr double RubberMetres = 0.1;

		/** A perforated plate, two by two staggered cells: red is 1 on the plate and 0 in a hole. */
		inline constexpr const TCHAR* Perforation = TEXT("T_Perforation");

		/** The relief of a perforated plate: the holes' bevelled edges. */
		inline constexpr const TCHAR* PerforationRelief = TEXT("T_Perforation_N");

		/** The cells one tile of `Perforation` covers along each side. */
		inline constexpr double PerforationCells = 2.0;

		/** One diode of the LED wall and the black face around it: red the diode's light. */
		inline constexpr const TCHAR* LedDiode = TEXT("T_LedDiode");

		/** The diodes per metre of the LED wall. */
		inline constexpr double LedDiodesPerMetre = 43.0;

		/** The share of a diode's pitch its light covers: the mean of `LedDiode`, which the wall's material divides by so the wall seen from afar shines at its set luminance. */
		double LedDiodeFill();

		/** One module of the LED wall, 0.5 m square: red 1 inside and lower along the seams. */
		inline constexpr const TCHAR* LedModule = TEXT("T_LedModule");

		/** The size of an LED wall module in metres. */
		inline constexpr double LedModuleMetres = 0.5;

		/** A Fresnel lens: red its concentric facets, green its collar. */
		inline constexpr const TCHAR* Lens = TEXT("T_Lens");

		/** The relief of a Fresnel lens's facets. */
		inline constexpr const TCHAR* LensRelief = TEXT("T_Lens_N");

		/** Every pattern the step bakes. */
		TArray<FTexturePattern> Patterns();
	}
}
