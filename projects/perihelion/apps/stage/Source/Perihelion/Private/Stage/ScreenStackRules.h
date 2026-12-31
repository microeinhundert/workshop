#pragma once

#include "Misc/Optional.h"

#include "PerihelionScreenUse.h"
#include "Stage/Refusal.h"

/**
 * What a stack of the screens may hold, whoever gives it: its layers and the overrides a use lays over them, with their
 * masks, effects and elements. The values themselves are for the rules of every command (`CommandRules`), and how much
 * the stack draws for its budget (`ScreenStackBudget`). A refusal names the field by its path in the command.
 */
namespace Perihelion::ScreenStackRules
{
	/**
	 * Why a layer may not be taken: it has no name or no generator, too many colours or effects, no drawing where it is
	 * to show or to mask with one, one that its generator does not read, too many elements or one of them twice. The
	 * generator is named as whoever gives the layer wrote it; empty where they gave none.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenLayer& Layer, const FString& Generator, const FString& Path);

	/**
	 * Why an override may not be taken: it has no name, or too many of
	 * what a layer has, whatever the layer of its name does with drawings.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenOverride& Override, const FString& Path);

	/**
	 * Why an effect may not be taken: it names no kind, gives a
	 * field its kind does not read or leaves the kind's range.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenEffect& Effect, bool bHasKind, const FString& Path);

	/**
	 * Why the mask of a layer or an override may not be taken: it has too many effects, or one of them works on colours
	 * or light. Whether it has to name a drawing hangs on what it masks.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenMask& Mask, const FString& Path);

	/**
	 * Why what a layer changes on an element of its drawing may not be taken: it names none.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenDrawingElement& Element, const FString& Path);

	/**
	 * Why the layers a preset or a use lists make no stack: there are too few or too many, or two have one name.
	 */
	TOptional<FRefusal> RefusalOfStack(TConstArrayView<FPerihelionScreenLayer> Layers, const FString& EntryPath);

	/**
	 * Why a use may not lay some overrides over its stack: there are too many, or two have one name.
	 */
	TOptional<FRefusal> RefusalOfOverrides(TConstArrayView<FPerihelionScreenOverride> Overrides, const FString& UsePath);
}
