#pragma once

#include "Misc/Optional.h"

#include "PerihelionScreenUse.h"
#include "Stage/Refusal.h"
#include "Stage/ScreenDrawings.h"

/**
 * Whether the stage has time to draw a stack of the screens (`ScreenLimits::MostPictures`).
 */
namespace Perihelion::ScreenStackBudget
{
	/**
	 * Why a stack may not be drawn in a use, whose overrides are laid over it: it draws more pictures
	 * than the stage has time for (`ScreenStackCost`). The refusal is of the field at `Path` and says
	 * what to do about it (`ScreenStackAdvice`); `Where` says after the count what draws the stack so
	 * (` with its overrides`). The use has the overrides and the panels, and not always the stack.
	 */
	TOptional<FRefusal> RefusalOf(TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings, const FString& Path, const FString& Where);
}
