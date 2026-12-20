#include "Venue/VenueAssets.h"

#include "StageAssets.h"

namespace Perihelion::VenueAssets
{
	FString TrussMesh(const VenueLayout::FTrussType& Type)
	{
		const int32 Centimetres = FMath::RoundToInt32(Type.Length * 100.0);

		switch (Type.Section)
		{
			case VenueLayout::ETrussSection::Standard:
				return StageAssets::TrussMesh(Type.Length);
			case VenueLayout::ETrussSection::Tower:
				return FString::Printf(TEXT("SM_TrussTower_%d"), Centimetres);
			case VenueLayout::ETrussSection::Stand:
				return FString::Printf(TEXT("SM_TrussStand_%d"), Centimetres);
		}

		checkNoEntry();

		return FString();
	}
}
