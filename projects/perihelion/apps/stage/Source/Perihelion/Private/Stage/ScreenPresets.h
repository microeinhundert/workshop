#pragma once

#include "PerihelionColorPreset.h"
#include "PerihelionScreenPreset.h"

namespace Perihelion
{
	/**
	 * The desk's screen presets: stacks of layers under names, which whatever names one shows. The Director stores and
	 * removes them.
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
		 * The preset stored under a name; none where there is none.
		 */
		const FPerihelionScreenPreset* Find(FStringView Name) const;

		/**
		 * Whether a preset is stored under a name.
		 */
		bool IsStored(FStringView Name) const;

		/**
		 * How many are stored.
		 */
		int32 Num() const;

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
