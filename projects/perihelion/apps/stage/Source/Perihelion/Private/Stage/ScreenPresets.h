#pragma once

#include "PerihelionColorPreset.h"
#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUse.h"

namespace Perihelion
{
	/**
	 * The desk's screen presets: stacks of layers under names, which
	 * whatever names one shows. The Director stores and removes them.
	 */
	class FScreenPresets
	{
	public:
		/**
		 * The most presets the Director stores.
		 */
		static constexpr int32 MostStored = 64;

		/**
		 * Stores a stack under a name, in place of the one it had.
		 */
		void Store(const FPerihelionScreenPreset& Preset);

		/**
		 * Removes a stored preset, and gives it as it was; none where the name is not stored.
		 */
		TOptional<FPerihelionScreenPreset> Remove(FStringView Name);

		/**
		 * Gives the colours that follow a removed colour preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Gives the colours of a layer or an override that follow it
		 * that: its palette's, and those of its drawing's elements.
		 */
		static void Harden(FPerihelionScreenLayerParameters& Layer, const FPerihelionColorPreset& Removed);

		/**
		 * The preset stored under a name; none where there is none.
		 */
		const FPerihelionScreenPreset* Find(FStringView Name) const;

		/**
		 * The stack a use shows, without its overrides: that of the stored preset it names, or its own layers.
		 */
		const TArray<FPerihelionScreenLayer>& StackOf(const FPerihelionScreenUse& Use) const;

		/**
		 * Whether a preset is stored under a name.
		 */
		bool IsStored(FStringView Name) const;

		/**
		 * How many are stored.
		 */
		int32 Num() const;

		/**
		 * The place among some names of the first there is no room to store a preset under; none where all have room.
		 */
		TOptional<int32> FirstWithoutRoom(TConstArrayView<FString> Names) const;

		/**
		 * Every stored preset, in the order they were first stored.
		 */
		const TArray<FPerihelionScreenPreset>& All() const;

	private:
		/**
		 * The stored presets, each name once.
		 */
		TArray<FPerihelionScreenPreset> Stored;
	};
}
