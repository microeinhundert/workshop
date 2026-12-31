#include "Stage/ScreenPresets.h"

#include "Stage/ColorPresets.h"
#include "Stage/StoreRoom.h"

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

	const FPerihelionScreenPreset* FScreenPresets::Find(const FStringView Name) const
	{
		return Stored.FindByKey(Name);
	}

	const TArray<FPerihelionScreenLayer>& FScreenPresets::StackOf(const FPerihelionScreenUse& Use) const
	{
		const FPerihelionScreenPreset* const Preset = Use.Preset.IsEmpty() ? nullptr : Find(Use.Preset);

		return Preset ? Preset->Layers : Use.Layers;
	}

	bool FScreenPresets::IsStored(const FStringView Name) const
	{
		return Find(Name) != nullptr;
	}

	int32 FScreenPresets::Num() const
	{
		return Stored.Num();
	}

	TOptional<int32> FScreenPresets::FirstWithoutRoom(const TConstArrayView<FString> Names) const
	{
		return StoreRoom::FirstWithout(Names, Num(), MostStored, [this](const FString& Name) {
			return IsStored(Name);
		});
	}

	const TArray<FPerihelionScreenPreset>& FScreenPresets::All() const
	{
		return Stored;
	}
}
