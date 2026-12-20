#include "Image/ImageExposure.h"

namespace Perihelion::ImageExposure
{
	double Ev100(const EPerihelionView View)
	{
		switch (View)
		{
			// Facing the stage: 154 nits at white, so the wall's full white sits two stops over it on the tone curve's shoulder (bright, saturated, not clipped across its face), its content's
			// mean in the middle of the curve and the beams' cores toward their lenses bright; the shafts seen side-on are a few stops under white, faint as a camera sees them.
			case EPerihelionView::Floor:
			case EPerihelionView::InCrowd:
			case EPerihelionView::Crane:
			case EPerihelionView::Stage:
			case EPerihelionView::FrontRow:
				return 7.0;

			// Looking out from the stage, the wall is behind the camera and lights the whole depth of the hall's haze: a stop and a half darker, so the lit haze reads as a glow and not a wash.
			case EPerihelionView::Booth:
			case EPerihelionView::Hall:
				return 8.5;

			// The solo set stands apart from the wall in a single spot, and is exposed for that spot.
			case EPerihelionView::Solo:
			default:
				return 5.0;
		}
	}
}
