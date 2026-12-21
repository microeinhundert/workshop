#include "Image/ImageExposure.h"

namespace Perihelion::ImageExposure
{
	double Iso(const EPerihelionView View)
	{
		switch (View)
		{
			// Where a concert's broadcast camera sits for the stage's light: ISO 1,500 at f/2.8 and 1/120 s, 75 nits at
			// white, so one flagship head's narrow shaft reads at a tenth of white side-on and burns toward its lens,
			// and the wall's full white at its show level (600 nits) sits three stops over white on the tone curve's
			// shoulder, where only the brightest parts of its picture lie.
			case EPerihelionView::Floor:
			case EPerihelionView::InCrowd:
			case EPerihelionView::Crane:
			case EPerihelionView::Stage:
			case EPerihelionView::FrontRow:
			case EPerihelionView::Booth:
			case EPerihelionView::Hall:
				return 1500.0;

			// The solo set stands apart from the wall in a single spot, and is exposed for that spot, a stop more
			// sensitive.
			case EPerihelionView::Solo:
			default:
				return 3000.0;
		}
	}

	double Ev100(const EPerihelionView View)
	{
		return FMath::Log2(FMath::Square(ViewCamera::Aperture) / ViewCamera::ShutterSeconds) - FMath::Log2(Iso(View) / 100.0);
	}
}
