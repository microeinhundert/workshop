#include "Stage/ColorPresets.h"

#include "Stage/StoreRoom.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A preset of a name and a linear colour.
		 */
		FPerihelionColorPreset PresetOf(const TCHAR* const Name, const FLinearColor& Color)
		{
			FPerihelionColorPreset Preset;
			Preset.Name = Name;
			Preset.Color.Take(Color);

			return Preset;
		}
	}

	bool FColorPresets::IsPalette(const FStringView Name)
	{
		return Name.Equals(KeyName, ESearchCase::IgnoreCase) || Name.Equals(AccentName, ESearchCase::IgnoreCase);
	}

	void FColorPresets::Harden(FPerihelionColor& Color, const FPerihelionColorPreset& Removed)
	{
		if (Removed == FStringView(Color.Preset))
		{
			Color.Preset.Reset();
			static_cast<FPerihelionColorValue&>(Color) = Removed.Color;
		}
	}

	void FColorPresets::Harden(const TArrayView<FPerihelionColor> Colors, const FPerihelionColorPreset& Removed)
	{
		for (FPerihelionColor& Color : Colors)
		{
			Harden(Color, Removed);
		}
	}

	void FColorPresets::Store(const FPerihelionColorPreset& Preset)
	{
		if (FPerihelionColorPreset* const Held = Stored.FindByKey(FStringView(Preset.Name)))
		{
			Held->Color = Preset.Color;
		}
		else
		{
			Stored.Add(Preset);
		}
	}

	TOptional<FPerihelionColorPreset> FColorPresets::Remove(const FStringView Name)
	{
		const int32 Place = Stored.IndexOfByKey(Name);

		if (Place == INDEX_NONE)
		{
			return {};
		}

		FPerihelionColorPreset Removed = Stored[Place];
		Stored.RemoveAt(Place);

		return Removed;
	}

	bool FColorPresets::IsStored(const FStringView Name) const
	{
		return Stored.FindByKey(Name) != nullptr;
	}

	int32 FColorPresets::Num() const
	{
		return Stored.Num();
	}

	TOptional<int32> FColorPresets::FirstWithoutRoom(const TConstArrayView<FString> Names) const
	{
		return StoreRoom::FirstWithout(Names, Num(), MostStored, [this](const FString& Name) {
			return IsStored(Name);
		});
	}

	FLinearColor FColorPresets::ColorOf(const FPerihelionColor& Color, const FShowPalette& Palette) const
	{
		if (Color.Preset.IsEmpty())
		{
			return Color.Linear();
		}

		if (IsPalette(Color.Preset))
		{
			return Color.Preset.Equals(KeyName, ESearchCase::IgnoreCase) ? Palette.Primary : Palette.Secondary;
		}

		const FPerihelionColorPreset* const Preset = Stored.FindByKey(FStringView(Color.Preset));

		// The rules take no name the desk does not hold, and a removal leaves none behind.
		return ensure(Preset) ? Preset->Color.Linear() : FLinearColor::Black;
	}

	TArray<FPerihelionColorPreset> FColorPresets::All(const FShowPalette& Palette) const
	{
		TArray<FPerihelionColorPreset> Presets = {PresetOf(KeyName, Palette.Primary), PresetOf(AccentName, Palette.Secondary)};
		Presets.Append(Stored);

		return Presets;
	}
}
