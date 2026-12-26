#pragma once

#include "PerihelionScreenUse.h"
#include "Stage/ColorPresets.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	/**
	 * Every preset the desk holds, by which the guard knows the names a command may use, and who shows them.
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

		/**
		 * The uses held on the LED panels, which a stored preset changes where they name it.
		 */
		TArray<FPerihelionScreenUse> ScreenUses;
	};
}
