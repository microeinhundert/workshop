#pragma once

#include "PerihelionScreenDrawingElement.h"
#include "ScreenDrawingLook.h"
#include "Stage/DeskMoment.h"
#include "Stage/HeldNumber.h"

namespace Perihelion
{
	/**
	 * What a layer the programmer has on the screens changes on one element of its drawing.
	 */
	class FHeldDrawingElement
	{
	public:
		/**
		 * Reads what a command asks for.
		 */
		explicit FHeldDrawingElement(const FPerihelionScreenDrawingElement& Asked);

		/**
		 * Gives its colour, where it follows a removed preset, the colour that had last, as its own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Whether it changes with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * The change at a moment at which so much of the layer's other lines is drawn.
		 */
		FScreenDrawingElement At(const FDeskMoment& Moment, double Drawn) const;

	private:
		/**
		 * The element's `id`.
		 */
		FString Id;

		/**
		 * Its colour, none for its own.
		 */
		TOptional<FPerihelionColor> Color;

		/**
		 * How strongly it shows.
		 */
		FHeldNumber Level;

		/**
		 * How much of its lines is drawn.
		 */
		FHeldNumber Draw;
	};
}
