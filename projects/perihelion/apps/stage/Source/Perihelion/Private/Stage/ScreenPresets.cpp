#include "Stage/ScreenPresets.h"

#include "Algo/AnyOf.h"

#include "Stage/ColorPresets.h"

namespace Perihelion
{
	void FScreenPresets::Store(const FPerihelionScreenPreset& Preset)
	{
		if (FPerihelionScreenPreset* const Held = Stored.FindByKey(FStringView(Preset.Name)))
		{
			Held->Layers = Preset.Layers;
		}
		else
		{
			Stored.Add(Preset);
		}
	}

	TOptional<FPerihelionScreenPreset> FScreenPresets::Remove(const FStringView Name)
	{
		const int32 Place = Stored.IndexOfByKey(Name);

		if (Place == INDEX_NONE)
		{
			return {};
		}

		FPerihelionScreenPreset Removed = MoveTemp(Stored[Place]);
		Stored.RemoveAt(Place);

		return Removed;
	}

	void FScreenPresets::Harden(const FPerihelionColorPreset& Removed)
	{
		for (FPerihelionScreenPreset& Preset : Stored)
		{
			for (FPerihelionScreenLayer& Layer : Preset.Layers)
			{
				Harden(Layer, Removed);
			}
		}
	}

	void FScreenPresets::Harden(FPerihelionScreenLayerParameters& Layer, const FPerihelionColorPreset& Removed)
	{
		FColorPresets::Harden(Layer.Palette, Removed);

		for (FPerihelionScreenDrawingElement& Element : Layer.Elements)
		{
			if (Element.Color)
			{
				FColorPresets::Harden(*Element.Color, Removed);
			}
		}
	}

	bool FScreenPresets::Shows(const FString& Drawing) const
	{
		return Algo::AnyOf(Stored, [&Drawing](const FPerihelionScreenPreset& Preset) {
			return Algo::AnyOf(Preset.Layers, [&Drawing](const FPerihelionScreenLayer& Layer) {
				return Layer.Drawing.Equals(Drawing, ESearchCase::IgnoreCase);
			});
		});
	}

	const FPerihelionScreenPreset* FScreenPresets::Find(const FStringView Name) const
	{
		return Stored.FindByKey(Name);
	}

	bool FScreenPresets::IsStored(const FStringView Name) const
	{
		return Find(Name) != nullptr;
	}

	int32 FScreenPresets::Num() const
	{
		return Stored.Num();
	}

	const TArray<FPerihelionScreenPreset>& FScreenPresets::All() const
	{
		return Stored;
	}
}
