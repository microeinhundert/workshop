#include "Stage/DrawingHolders.h"

#include "Algo/AnyOf.h"

#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether a stack, with what a use's overrides change in it, names a drawing to show or to mask with.
		 */
		bool IsNamedIn(const TConstArrayView<FPerihelionScreenLayer> Stack, const TConstArrayView<FPerihelionScreenOverride> Overrides, const FStringView Drawing)
		{
			/**
			 * Whether a layer or an override does.
			 */
			const auto Names = [Drawing](const FPerihelionScreenLayerParameters& Asked) {
				return Drawing.Equals(Asked.Drawing, ESearchCase::IgnoreCase) || Drawing.Equals(Asked.Mask.Drawing, ESearchCase::IgnoreCase);
			};

			return Algo::AnyOf(Stack, Names) || Algo::AnyOf(Overrides, Names);
		}
	}

	FDrawingHolders FDrawingHolders::Of(const FStringView Drawing, const FScreenPresets& Presets, const TConstArrayView<const FPerihelionScreenUse*> Uses)
	{
		FDrawingHolders Holders;

		for (const FPerihelionScreenPreset& Preset : Presets.All())
		{
			if (IsNamedIn(Preset.Layers, {}, Drawing))
			{
				Holders.Presets.Add(&Preset);
			}
		}

		for (const FPerihelionScreenUse* const Use : Uses)
		{
			if (IsNamedIn(Presets.StackOf(*Use), Use->Overrides, Drawing))
			{
				Holders.Uses.Add(Use);
			}
		}

		return Holders;
	}

	bool FDrawingHolders::IsEmpty() const
	{
		return Presets.IsEmpty() && Uses.IsEmpty();
	}
}
