#include "Stage/HardenedPhasers.h"

#include "Algo/AnyOf.h"

#include "Stage/ColorPresets.h"

namespace Perihelion
{
	FHardenedPhasers::FHardenedPhasers(FPerihelionColorPreset InRemoved) : Preset(MoveTemp(InRemoved))
	{
	}

	const FPerihelionColorPreset& FHardenedPhasers::Removed() const
	{
		return Preset;
	}

	TSharedPtr<const FPerihelionColorPhaser> FHardenedPhasers::Of(const TSharedPtr<const FPerihelionColorPhaser>& Phaser)
	{
		if (const TSharedPtr<const FPerihelionColorPhaser>* const Known = Asked.Find(Phaser))
		{
			return *Known;
		}

		const bool bFollows = Algo::AnyOf(Phaser->Steps, [this](const FPerihelionColorStep& Step) {
			return Preset == FStringView(Step.Value.Preset);
		});

		if (!bFollows)
		{
			return Asked.Add(Phaser, Phaser);
		}

		const TSharedRef<FPerihelionColorPhaser> Hardened = MakeShared<FPerihelionColorPhaser>(*Phaser);

		for (FPerihelionColorStep& Step : Hardened->Steps)
		{
			FColorPresets::Harden(Step.Value, Preset);
		}

		return Asked.Add(Phaser, Hardened);
	}
}
