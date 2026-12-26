#pragma once

#include "CoreMinimal.h"

#include "PerihelionSelectionOrder.generated.h"

/**
 * What a selection counts of the heads, projectors or LED panels an entry names. The rig's rows stand in lines: a rail,
 * a flown batten, a ladder and a gap column are one each, and the apron, the rear truss and the back row are a single
 * one. LED panels stand in lines too (`EPerihelionScreenSurfaces`).
 */
UENUM(BlueprintType)
enum class EPerihelionSelectionOrder : uint8
{
	/**
	 * Each head, projector or panel by itself, line after line.
	 */
	Heads,

	/**
	 * The lines: all of a line shares one place.
	 */
	Lines,

	/**
	 * The places within a line: the first of every line shares one place, and so on along it.
	 */
	Cells,
};
