#include "Clips/TrussPart.h"

#include "RigLayout.h"
#include "Stage/Mirrors.h"

namespace Perihelion
{
	FTrussState FTrussPart::AtRest(const int32 Id)
	{
		return RigLayout::RestState(RigLayout::MovingCarriers()[Id]);
	}

	bool FTrussPart::HasLight(const FTrussState& /*Truss*/)
	{
		// A truss fades all of its pose at any time, as what has light does.
		return true;
	}

	bool FTrussPart::IsLighting(const FPerihelionTrussParameters& /*Held*/)
	{
		return false;
	}

	void FTrussPart::BlendLight(const FTrussState& /*From*/, const FTrussState& /*To*/, const double /*Share*/, FTrussState& /*Truss*/)
	{
	}

	FTrussState FTrussPart::Blended(const FTrussState& From, const FTrussState& To, const double Share)
	{
		// The bindings only count the model's fields, so one added or
		// removed stops the build here until the blend follows.
		[[maybe_unused]] const auto& [Height, Tilt, Travel] = To;

		return {.Height = FMath::Lerp(From.Height, To.Height, Share), .Tilt = FMath::Lerp(From.Tilt, To.Tilt, Share), .Travel = FMath::Lerp(From.Travel, To.Travel, Share)};
	}

	void FTrussPart::LayOver(const FPerihelionTrussParameters& Held, const FColorPresets& /*Colors*/, const FClipReading& /*Reading*/, FTrussState& Truss)
	{
		Mirrors::LayOver(Held, Truss);
	}
}
