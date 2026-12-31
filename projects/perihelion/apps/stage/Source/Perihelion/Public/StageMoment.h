#pragma once

#include "Views.h"

namespace Perihelion
{
	/**
	 * What the stage shows at one moment, in the few words a report of a fault needs.
	 */
	struct FStageMoment
	{
		/**
		 * The version of the stage's Remote Control API.
		 */
		int32 ApiVersion = 0;

		/**
		 * The act, counted from 0.
		 */
		int32 Act = 0;

		/**
		 * The view shown.
		 */
		EPerihelionView View = EPerihelionView::Floor;

		/**
		 * The transport's moment, seconds, from 0 up to the score's length.
		 */
		double Seconds = 0.0;
	};
}
