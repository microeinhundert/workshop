#pragma once

#include "CoreMinimal.h"

#include "Views.h"

namespace Perihelion
{
	/**
	 * What a camera is exposed with, beside the one shutter every View's has
	 * (`ViewCamera::ShutterSeconds`). The stage's cine camera takes both as a real one
	 * does, so the lens that lets the light in also sets how deep the picture is sharp.
	 */
	struct FCameraExposure
	{
		/**
		 * The sensitivity, ISO.
		 */
		double Iso = 3200.0;

		/**
		 * The aperture, an f-number.
		 */
		double Aperture = 4.0;

		/**
		 * The exposure value at ISO 100 that follows from the two and the shutter as a light meter's does: log2(N²/t)
		 * less log2(ISO/100). A surface of 2^EV100 nits is 1 in the engine's scene colour, 215 of 255 on the tone
		 * curve; three stops over it show at 254 and four at 255, and a grey card of 18 % lit for it at 117.
		 */
		PERIHELION_API double Ev100() const;

		/**
		 * Whether two exposures are the same, number for number.
		 */
		bool operator==(const FCameraExposure& Other) const = default;
	};

	/**
	 * How each View's camera is exposed, as the design sheet has it (`projects/perihelion/docs/design-sheet/views.md`):
	 * its line-up, the exposure it is set to for what it frames before the show, and how it opens from there. A show's
	 * camera is opened on its lens, up to the widest aperture, and past that by its gain; a View that stands for a
	 * person in the hall is an eye, whose pupil holds and whose sensitivity adapts.
	 */
	namespace ViewExposure
	{
		/**
		 * The widest aperture of the Views' lenses, an f-number: a broadcast zoom's for a large sensor.
		 */
		inline constexpr double WidestAperture = 2.8;

		/**
		 * The least exposure value, EV100, any View is opened to. The engine keeps
		 * the picture in half floats, exposed, and the brightest thing it draws is a
		 * lit lens (`BrightestNits`): half a stop further open would still hold it.
		 */
		inline constexpr double LeastEv100 = 3.5;

		/**
		 * The brightest any head's lens is drawn, nits: past every View's white by ten stops
		 * and more, and under what a half float holds at the least exposure value, 65,504 ×
		 * 2^3.5. A strobe's bar is brighter and is drawn at what the View's picture holds.
		 */
		inline constexpr double BrightestNits = 500000.0;

		/**
		 * Whether a View stands for a person in the hall rather than for a camera of the show: In crowd and Front row.
		 */
		PERIHELION_API bool IsPerson(EPerihelionView View);

		/**
		 * The exposure a View is lined up at.
		 */
		PERIHELION_API FCameraExposure LineUp(EPerihelionView View);

		/**
		 * A View's exposure so many stops open of its line-up, or stopped down from it below 0.
		 */
		PERIHELION_API FCameraExposure Opened(EPerihelionView View, double Stops);
	}
}
