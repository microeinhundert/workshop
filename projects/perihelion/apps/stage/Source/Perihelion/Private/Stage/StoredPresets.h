#pragma once

#include "Stage/ColorPresets.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	/**
	 * Every preset the desk holds, by which the guard knows the names a command may use.
	 */
	struct FStoredPresets
	{
		/**
		 * The colours'.
		 */
		const FColorPresets& Colors;

		/**
		 * The screens'.
		 */
		const FScreenPresets& Screens;
	};
}
