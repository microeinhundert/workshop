#include "ViewExposure.h"

namespace Perihelion
{
	double FCameraExposure::Ev100() const
	{
		return FMath::Log2(FMath::Square(Aperture) / ViewCamera::ShutterSeconds) - FMath::Log2(Iso / 100.0);
	}

	namespace ViewExposure
	{
		namespace
		{
			/**
			 * The Views' line-ups, in `EPerihelionView`'s order: f/4 for all, so a camera has a stop of its iris left
			 * to open by, and about what an eye's pupil of 4.5 mm makes of its 17 mm.
			 */
			constexpr FCameraExposure LineUps[ViewCount] = {
				{.Iso = 3200.0, .Aperture = 4.0},
				{.Iso = 3200.0, .Aperture = 4.0},
				{.Iso = 3200.0, .Aperture = 4.0},
				{.Iso = 8000.0, .Aperture = 4.0},
				{.Iso = 6400.0, .Aperture = 4.0},
				{.Iso = 8000.0, .Aperture = 4.0},
				{.Iso = 6400.0, .Aperture = 4.0},
			};
		}

		bool IsPerson(const EPerihelionView View)
		{
			return View == EPerihelionView::InCrowd || View == EPerihelionView::FrontRow;
		}

		FCameraExposure LineUp(const EPerihelionView View)
		{
			return LineUps[static_cast<int32>(View)];
		}

		FCameraExposure Opened(const EPerihelionView View, const double Stops)
		{
			FCameraExposure Exposure = LineUp(View);
			const double LensStops = IsPerson(View) ? 0.0 : FMath::Min(Stops, 2.0 * FMath::Log2(Exposure.Aperture / WidestAperture));
			Exposure.Aperture *= FMath::Exp2(-LensStops / 2.0);
			Exposure.Iso *= FMath::Exp2(Stops - LensStops);

			return Exposure;
		}
	}
}
