#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The finishes of the stage's equipment, by the `finishId` the design's assemblies record per vertex: each becomes a material slot of its own on a merged mesh, drawn with the finish's
	 * instance of the finish material (`StageAssets::FinishMaterial`). No texture coordinate carries the id.
	 */
	enum class EFinish : uint8
	{
		/** 0: the coated body, k .24, roughness .32. */
		CoatedBody,

		/** 1: machined trim, metallic. */
		MachinedTrim,

		/** 2: matte, roughness .54. */
		Matte,

		/** 3: a perforated grille, 88 by 32 cells. */
		PerforatedGrille,

		/** 4: a lit control, cyan. */
		LitControlCyan,

		/** 5: a lit control, amber. */
		LitControlAmber,

		/** 6: a lit control, green. */
		LitControlGreen,

		/** 7: a marker tinted with the stage's colours. */
		StageTintedMarker,

		/** 8: lens glass. */
		LensGlass,

		/** 9: a waveform screen. */
		WaveformScreen,

		/** 10: meter bars. */
		MeterBars,

		/** 11: red anodised metal. */
		RedAnodised,

		/** 12: brushed aluminium. */
		BrushedAluminium,

		/** 13: dark composite. */
		DarkComposite,

		/** 14: a fine grille, 141 by 130 cells. */
		FineGrille,

		/** 15: brass. */
		Brass,
	};

	/** The finishes, `EFinish`'s values. */
	inline constexpr int32 FinishCount = 16;

	/** A finish's name in PascalCase (`CoatedBody`), which names its material slot and its material instance. */
	PERIHELION_API const TCHAR* FinishName(EFinish Finish);

	/** The finish of an id of the original, 0 to 15; empty for any other id. */
	PERIHELION_API TOptional<EFinish> FinishFromId(int32 Id);
}
