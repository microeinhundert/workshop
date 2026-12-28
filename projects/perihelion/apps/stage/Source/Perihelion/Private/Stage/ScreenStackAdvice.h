#pragma once

#include "PerihelionScreenUse.h"
#include "Stage/ScreenDrawings.h"

/**
 * What to do about a stack of the screens that draws too much and shows a drawing or masks a layer with one.
 */
namespace Perihelion::ScreenStackAdvice
{
	/**
	 * Every way that by itself lowers what a stack draws in a use, whose overrides are laid over it, as an answer says
	 * it. A way counts as `ScreenStackCost` counts the stack without it, so none is named that the stack does not have
	 * or that would leave it as dear. The use has the overrides and the panels, and not always the stack.
	 */
	FString WaysToLess(TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings);
}
