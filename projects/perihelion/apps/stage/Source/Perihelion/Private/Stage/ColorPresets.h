#pragma once

#include "PerihelionColor.h"
#include "PerihelionColorPreset.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The desk's colour presets: colours under names, which whatever names one follows. The Director stores and removes
	 * them; two more, the key and the accent, are the palette's, which playback writes each act.
	 */
	class FColorPresets
	{
	public:
		/**
		 * The most presets the Director stores.
		 */
		static constexpr int32 MostStored = 64;

		/**
		 * The name the palette's key colour goes by.
		 */
		static constexpr const TCHAR* KeyName = TEXT("Key");

		/**
		 * The name the palette's accent colour goes by.
		 */
		static constexpr const TCHAR* AccentName = TEXT("Accent");

		/**
		 * Whether a name is one of the palette's two.
		 */
		static bool IsPalette(FStringView Name);

		/**
		 * Gives a colour that follows a removed preset the colour it had last, as its own.
		 */
		static void Harden(FPerihelionColor& Color, const FPerihelionColorPreset& Removed);

		/**
		 * Gives the colours of a list that follow it that.
		 */
		static void Harden(TArrayView<FPerihelionColor> Colors, const FPerihelionColorPreset& Removed);

		/**
		 * Stores a colour under a name, in place of the one it had.
		 */
		void Store(const FPerihelionColorPreset& Preset);

		/**
		 * Removes a stored preset, and gives it as it was; none where the name is not stored.
		 */
		TOptional<FPerihelionColorPreset> Remove(FStringView Name);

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
		 * The colour a command's colour is now, under a palette.
		 */
		FLinearColor ColorOf(const FPerihelionColor& Color, const FShowPalette& Palette) const;

		/**
		 * Every preset a colour may name, under a palette: the key, the
		 * accent, then the stored ones in the order they were first stored.
		 */
		TArray<FPerihelionColorPreset> All(const FShowPalette& Palette) const;

	private:
		/**
		 * The stored presets, each name once.
		 */
		TArray<FPerihelionColorPreset> Stored;
	};
}
