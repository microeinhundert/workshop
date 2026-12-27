#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
#include "PerihelionNumbers.h"

#include "PerihelionScreenDrawingElement.generated.h"

/**
 * What a layer changes on one element of its drawing and on every one within it. A field left out leaves the element as
 * the layer shows the drawing. The numbers give one value or one phase, as a layer's do.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenDrawingElement
{
	GENERATED_BODY()

	/**
	 * The element's `id` in the SVG, letter for letter, which no other entry of the list has. One the drawing does not
	 * have changes nothing, and works again once a drawing that has it is stored.
	 */
	UPROPERTY()
	FString Id;

	/**
	 * The colour it has in place of its own. The innermost element's counts.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Color;

	/**
	 * How strongly it shows, 0 to 1, times that of the elements round it. Its shapes fade as one and do not show
	 * through each other.
	 */
	UPROPERTY()
	FPerihelionNumbers Level;

	/**
	 * How much of its lines is drawn, 0 to 1, in place of the layer's `Draw`. The innermost element's counts.
	 */
	UPROPERTY()
	FPerihelionNumbers Draw;

	/**
	 * Whether two are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenDrawingElement& Other) const = default;
};
