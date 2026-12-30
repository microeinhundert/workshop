#include "HallSound/HallAcoustics.h"

#include "VenueLayout.h"

namespace Perihelion::HallAcoustics
{
	FVector PaCentre()
	{
		const TConstArrayView<VenueLayout::FPaCabinet> Cabinets = VenueLayout::PaCabinets();
		FVector Sum = FVector::ZeroVector;

		for (const VenueLayout::FPaCabinet& Cabinet : Cabinets)
		{
			Sum += Cabinet.Centre;
		}

		return Sum / Cabinets.Num();
	}

	double PaWidth()
	{
		double Inner = TNumericLimits<double>::Max();

		for (const double Array : VenueLayout::PaArrays())
		{
			Inner = FMath::Min(Inner, FMath::Abs(Array));
		}

		return 2.0 * Inner;
	}
}
