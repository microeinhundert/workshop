#pragma once

#include "CoreMinimal.h"

#include "StageAssets.h"
#include "Surfaces/TextureBaker.h"

/**
 * The textures of the stage's surfaces and screens, each a tile of a stated size in metres that a material repeats over
 * its mesh's first texture coordinate, which is in metres. Each is baked at about a millimetre a texel, what the
 * closest View resolves on the deck and the equipment.
 */
namespace Perihelion::SurfaceTextures
{
	/**
	 * The turbulence the screens' content moves with (`StageAssets::TurbulenceTexture`), which the runtime reads too.
	 */
	inline constexpr const TCHAR* Turbulence = StageAssets::TurbulenceTexture;

	/**
	 * The grain every surface varies by: red the fine albedo grain, green the slow roughness variation, blue the dust's
	 * speckle, alpha fine scratches.
	 */
	inline constexpr const TCHAR* Grain = TEXT("T_Grain");

	/**
	 * The grain's tile, metres.
	 */
	inline constexpr double GrainMetres = 0.5;

	/**
	 * How much larger the grain's second, slower reading is than its tile: an irrational ratio, so the two readings
	 * never line up into a visible repeat.
	 */
	inline constexpr double GrainMacroRatio = 7.31;

	/**
	 * The smudges on glossy plastic and glass: red fingerprints, green wiped smears.
	 */
	inline constexpr const TCHAR* Smudge = TEXT("T_Smudge");

	/**
	 * The smudges' tile, metres.
	 */
	inline constexpr double SmudgeMetres = 0.3;

	/**
	 * The fine streaks of brushed metal, running along u.
	 */
	inline constexpr const TCHAR* BrushedRelief = TEXT("T_Brushed_N");

	/**
	 * The brushed streaks' tile, metres.
	 */
	inline constexpr double BrushedMetres = 0.2;

	/**
	 * A stage deck panel's build: red its joints, green its bolt heads.
	 */
	inline constexpr const TCHAR* DeckPanel = TEXT("T_DeckPanel");

	/**
	 * A deck panel's relief: the coating's grit alone, the joints and bolts being the platform mesh's own.
	 */
	inline constexpr const TCHAR* DeckPanelRelief = TEXT("T_DeckPanel_N");

	/**
	 * A deck panel's size, metres: the 2 by 1 m (8 by 4 ft) platform of a touring stage.
	 */
	inline const FVector2D DeckPanelMetres(2.0, 1.0);

	/**
	 * The life on a touring deck: red the coating worn to the ply, green the soles' scuffs, blue gaffer tape and spike
	 * marks.
	 */
	inline constexpr const TCHAR* DeckWear = TEXT("T_DeckWear");

	/**
	 * The deck wear's tile, metres.
	 */
	inline constexpr double DeckWearMetres = 6.0;

	/**
	 * A floor tile's joints and wear.
	 */
	inline constexpr const TCHAR* FloorTile = TEXT("T_FloorTile");

	/**
	 * A floor tile's relief.
	 */
	inline constexpr const TCHAR* FloorTileRelief = TEXT("T_FloorTile_N");

	/**
	 * A floor tile's size, metres.
	 */
	inline constexpr double FloorTileMetres = 2.0;

	/**
	 * A wall panel's gaps and frame.
	 */
	inline constexpr const TCHAR* WallPanel = TEXT("T_WallPanel");

	/**
	 * A wall panel's relief.
	 */
	inline constexpr const TCHAR* WallPanelRelief = TEXT("T_WallPanel_N");

	/**
	 * A wall panel's size, metres.
	 */
	inline constexpr double WallPanelMetres = 2.35;

	/**
	 * Fair-faced concrete as its formwork left it: red the joints between the shuttering's panels, green the plugged
	 * holes of its ties, blue the clouds and runs in its face.
	 */
	inline constexpr const TCHAR* Formwork = TEXT("T_Formwork");

	/**
	 * That concrete's relief.
	 */
	inline constexpr const TCHAR* FormworkRelief = TEXT("T_Formwork_N");

	/**
	 * A panel of the shuttering, metres: two ties across and two up.
	 */
	inline const FVector2D FormworkMetres(2.0, 2.5);

	/**
	 * The crystals of zinc on hot-dipped steel: blue how bright each one shines.
	 */
	inline constexpr const TCHAR* Spangle = TEXT("T_Spangle");

	/**
	 * The zinc crystals' tile, metres.
	 */
	inline constexpr double SpangleMetres = 0.3;

	/**
	 * Rubber's albedo and roughness grain.
	 */
	inline constexpr const TCHAR* Rubber = TEXT("T_Rubber");

	/**
	 * Rubber's pebbled relief.
	 */
	inline constexpr const TCHAR* RubberRelief = TEXT("T_Rubber_N");

	/**
	 * Rubber's tile, metres.
	 */
	inline constexpr double RubberMetres = 0.1;

	/**
	 * The weave of cloth: the brushed pile of molton and the tight weave of grille cloth, as a relief.
	 */
	inline constexpr const TCHAR* WeaveRelief = TEXT("T_Weave_N");

	/**
	 * The weave's tile, metres: 1 mm threads.
	 */
	inline constexpr double WeaveMetres = 0.032;

	/**
	 * A perforated plate, one channel: 1 on the plate, 0 in a hole.
	 */
	inline constexpr const TCHAR* Perforation = TEXT("T_Perforation");

	/**
	 * A perforated plate's relief.
	 */
	inline constexpr const TCHAR* PerforationRelief = TEXT("T_Perforation_N");

	/**
	 * The hole pitches across a perforation tile, in a staggered pattern.
	 */
	inline constexpr double PerforationCells = 2.0;

	/**
	 * One LED panel, one channel: its seams.
	 */
	inline constexpr const TCHAR* LedModule = TEXT("T_LedModule");

	/**
	 * An exit sign's whole face, one channel: 1 where it is white and 0 where it is green (`ExitSign::IsWhite`).
	 */
	inline constexpr const TCHAR* ExitSignFace = TEXT("T_ExitSign");

	/**
	 * Every texture's pattern.
	 */
	TArray<FTexturePattern> Patterns();
}
