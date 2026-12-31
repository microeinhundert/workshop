#pragma once

#include "PerihelionScreenUse.h"
#include "Stage/ColorPresets.h"
#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion
{
	/**
	 * Every preset and drawing the desk holds, by which the rules of
	 * commands know the names one may use, and who shows them.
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

		/**
		 * The drawings a layer of the screens may show.
		 */
		const FScreenDrawings& Drawings;

		/**
		 * The names of the drawings that are still being built, which a command may remove already.
		 */
		TArray<FString> DrawingsToCome;
	};
}
