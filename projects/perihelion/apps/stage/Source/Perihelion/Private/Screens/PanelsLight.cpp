#include "PanelsLight.h"

#include "Algo/Accumulate.h"

namespace Perihelion
{
	int32 FPanelsLight::PlaceOf(const EPerihelionScreenSurfaces Group)
	{
		switch (Group)
		{
			case EPerihelionScreenSurfaces::Wall:
				return 0;
			case EPerihelionScreenSurfaces::Wings:
				return 1;
			case EPerihelionScreenSurfaces::Booth:
				return 2;
			case EPerihelionScreenSurfaces::Rails:
				return 3;
			case EPerihelionScreenSurfaces::Battens:
				return 4;
			case EPerihelionScreenSurfaces::All:
				break;
		}

		checkNoEntry();

		return 0;
	}

	FLinearColor FPanelsLight::Mean() const
	{
		return Algo::Accumulate(Groups, FLinearColor::Transparent);
	}

	FLinearColor FPanelsLight::MeanOf(const EPerihelionScreenSurfaces Group) const
	{
		const FLinearColor& Light = Groups[PlaceOf(Group)];

		return Light.A > 0.0f ? Light / Light.A : FLinearColor::Black;
	}

	FPanelsLight FPanelsLight::HeldTo(const TStaticArray<double, PanelGroupCount>& Shares) const
	{
		FPanelsLight Held;

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Held.Groups[Group] = (Groups[Group] * static_cast<float>(Shares[Group])).CopyWithNewOpacity(Groups[Group].A);
		}

		return Held;
	}

	FPanelsLight FPanelsLight::operator+(const FPanelsLight& Other) const
	{
		FPanelsLight Sum;

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Sum.Groups[Group] = Groups[Group] + Other.Groups[Group];
		}

		return Sum;
	}
}
