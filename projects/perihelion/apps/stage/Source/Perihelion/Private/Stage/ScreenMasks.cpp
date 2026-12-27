#include "Stage/ScreenMasks.h"

#include "UObject/UnrealType.h"

namespace Perihelion::ScreenMasks
{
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
