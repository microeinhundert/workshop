#include "Stage/ScreenMasks.h"

#include "UObject/UnrealType.h"

#include "Stage/ScreenEffects.h"

namespace Perihelion::ScreenMasks
{
	TConstArrayView<EPerihelionScreenEffectKind> Effects()
	{
		static const TArray<EPerihelionScreenEffectKind> Fitting = [] {
			TArray<EPerihelionScreenEffectKind> Kinds;

			for (int32 Kind = 0; Kind < static_cast<int32>(EScreenEffect::Count); ++Kind)
			{
				if (FScreenEffectKind::Of(static_cast<EScreenEffect>(Kind)).bFitsMask)
				{
					Kinds.Add(static_cast<EPerihelionScreenEffectKind>(Kind));
				}
			}

			return Kinds;
		}();

		return Fitting;
	}

	FPerihelionScreenLayerParameters AsLayer(const FPerihelionScreenMask& Mask)
	{
		FPerihelionScreenLayerParameters Layer;

		for (TFieldIterator<FProperty> Field(FPerihelionScreenMask::StaticStruct()); Field; ++Field)
		{
			// Its inversion has none.
			if (const FProperty* const Twin = FPerihelionScreenLayerParameters::StaticStruct()->FindPropertyByName(Field->GetFName()))
			{
				check(Twin->SameType(*Field));
				Twin->CopyCompleteValue(Twin->ContainerPtrToValuePtr<void>(&Layer), Field->ContainerPtrToValuePtr<void>(&Mask));
			}
		}

		return Layer;
	}
}
