#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawingPaint.generated.h"

/**
 * Which colours a drawing on the screens has: `EScreenDrawingPaint`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenDrawingPaint : uint8
{
	/**
	 * Those of its file.
	 */
	Own,

	/**
	 * The layer's palette, from the drawing's first shape to its last.
	 */
	Palette,

	/**
	 * The layer's palette by how light each of the file's colours is.
	 */
	Luminance,
};
