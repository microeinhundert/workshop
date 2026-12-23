#include "Confetti/ConfettiLight.h"

#include "RigLayout.h"
#include "Smoke/SmokeFrame.h"
#include "VenueLayout.h"

namespace Perihelion::ConfettiLight
{
	namespace
	{
		/**
		 * How many regions a flown screen is parted in, side by side.
		 */
		constexpr int32 FlownRegions = 2;

		/**
		 * Adds a flown screen, held by its carrier.
		 */
		void AddFlown(TArray<FRegion>& Regions, const VenueLayout::FPanel& Panel, const FTransform& Carrier)
		{
			const double Wide = Panel.Width / FlownRegions;

			for (int32 Across = 0; Across < FlownRegions; ++Across)
			{
				const FVector Middle = Panel.Centre + FVector((Across + 0.5) * Wide - Panel.Width / 2.0, 0.0, 0.0);
				Regions.Add({.Place = FVector3f(Carrier.TransformPosition(Middle)), .Area = static_cast<float>(Wide * Panel.Height), .Normal = FVector3f(Carrier.TransformVectorNoScale(FVector::ZAxisVector)), .Wide = static_cast<float>(Wide)});
			}
		}
	}

	TArray<FRegion> RegionsOf(const FShowFrame& Frame)
	{
		const TConstArrayView<SmokeAir::FSmokeRegion> Standing = SmokeAir::ScreenRegions();
		TArray<FRegion> Regions;
		Regions.Reserve(Standing.Num() + FlownRegions * (RailCount + FlownBattenCount));

		for (const SmokeAir::FSmokeRegion& Region : Standing)
		{
			Regions.Add({.Place = Region.Place, .Area = Region.Wide * Region.High, .Normal = FVector3f(FVector::ZAxisVector), .Wide = Region.Wide});
		}

		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			AddFlown(Regions, VenueLayout::RailScreen(), RigLayout::CarrierTransform(ECarrier::Rail, Rail, Frame.Rails[Rail]));
		}

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			AddFlown(Regions, VenueLayout::BattenScreen(), RigLayout::CarrierTransform(ECarrier::FlownBatten, Batten, Frame.Flown[Batten]));
		}

		return Regions;
	}

	TArray<FVector4f> FiresOf(const FShowFrame& Frame)
	{
		TArray<FVector4f> Rows;

		for (const SmokeAir::FSmokeLight& Fire : SmokeAir::FiresOf(Frame))
		{
			Rows.Add(FVector4f(Fire.Apex, 0.0f));
			Rows.Add(FVector4f(Fire.Candelas, 0.0f));
		}

		return Rows;
	}
}
