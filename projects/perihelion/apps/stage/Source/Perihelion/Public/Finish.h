#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The finishes of the stage's props and fixtures: each is a material slot of the meshes that carry it, drawn with
	 * and named as the finish's instance of the finish material (`StageAssets::FinishMaterial`). A mesh's triangles
	 * pick their finish by material id, `FinishMaterialId`; no texture coordinate carries it.
	 */
	enum class EFinish : uint8
	{
		/**
		 * 0: the fixtures' coated body, roughness .32.
		 */
		CoatedBody,

		/**
		 * 1: machined trim, bare metal.
		 */
		MachinedTrim,

		/**
		 * 2: matte, roughness .54.
		 */
		Matte,

		/**
		 * 3: a perforated grille, 88 by 32 cells.
		 */
		PerforatedGrille,

		/**
		 * 4: a lit control, cyan.
		 */
		LitControlCyan,

		/**
		 * 5: a lit control, amber.
		 */
		LitControlAmber,

		/**
		 * 6: a lit control, green.
		 */
		LitControlGreen,

		/**
		 * 7: a marker tinted with the stage's colours.
		 */
		StageTintedMarker,

		/**
		 * 8: lens glass.
		 */
		LensGlass,

		/**
		 * 9: a waveform screen.
		 */
		WaveformScreen,

		/**
		 * 10: meter bars.
		 */
		MeterBars,

		/**
		 * 11: red anodised metal.
		 */
		RedAnodised,

		/**
		 * 12: brushed aluminium.
		 */
		BrushedAluminium,

		/**
		 * 13: dark composite.
		 */
		DarkComposite,

		/**
		 * 14: a fine grille, 141 by 130 cells.
		 */
		FineGrille,

		/**
		 * 15: brass.
		 */
		Brass,

		/**
		 * 16: a screen of a show desk, turned down for a dark hall.
		 */
		DeskSheet,
	};

	/**
	 * The finishes, `EFinish`'s values.
	 */
	inline constexpr int32 FinishCount = 17;

	/**
	 * A finish's name in PascalCase (`CoatedBody`), which names its material slot and its material instance.
	 */
	PERIHELION_API const TCHAR* FinishName(EFinish Finish);

	/**
	 * The material id of a mesh's triangles in a finish: its index, 0 to 16, at which `MeshAssetWriter::FinishSlots`
	 * holds its slot.
	 */
	inline constexpr int32 FinishMaterialId(const EFinish Finish)
	{
		return static_cast<int32>(Finish);
	}

	/**
	 * The finish of a material id, 0 to 16; empty for any other id.
	 */
	PERIHELION_API TOptional<EFinish> FinishFromId(int32 Id);
}
