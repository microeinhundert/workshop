#pragma once

#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUse.h"

namespace Perihelion
{
	class FScreenPresets;

	/**
	 * What shows a drawing, or masks a layer with it: by which a removed one is
	 * kept, and a new one under its name is held to the pictures a stack may draw.
	 */
	struct FDrawingHolders
	{
		/**
		 * The stored presets, in the order they were first stored.
		 */
		TArray<const FPerihelionScreenPreset*> Presets;

		/**
		 * The held uses, in their order: by the stack they show, a preset's or their own, or by an override.
		 */
		TArray<const FPerihelionScreenUse*> Uses;

		/**
		 * Those of a drawing among the presets and the uses the desk holds.
		 */
		static FDrawingHolders Of(FStringView Drawing, const FScreenPresets& Presets, TConstArrayView<const FPerihelionScreenUse*> Uses);

		/**
		 * Whether nothing shows it.
		 */
		bool IsEmpty() const;
	};
}
