#include "Image/ImageExposure.h"

namespace Perihelion::ImageExposure
{
	double Ev100(const EPerihelionView View)
	{
		switch (View)
		{
			// Where a concert camera works, ISO 1,600 to 3,200 at f/2.8 and 1/200 s: 77 nits at white, so one flagship
			// head's narrow shaft reads at a tenth of white side-on and burns toward its lens, and the wall's full
			// white at its show level (600 nits) sits three stops over white on the tone curve's shoulder, where only
			// the brightest parts of its picture lie.
			case EPerihelionView::Floor:
			case EPerihelionView::InCrowd:
			case EPerihelionView::Crane:
			case EPerihelionView::Stage:
			case EPerihelionView::FrontRow:
			case EPerihelionView::Booth:
			case EPerihelionView::Hall:
				return 6.0;

			// The solo set stands apart from the wall in a single spot, and is exposed for that spot.
			case EPerihelionView::Solo:
			default:
				return 5.0;
		}
	}
}
