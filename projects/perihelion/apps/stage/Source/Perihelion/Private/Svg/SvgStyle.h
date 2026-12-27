#pragma once

#include "Svg/SvgPicture.h"
#include "Svg/SvgSheet.h"

namespace Perihelion
{
	/**
	 * What a `fill` or a `stroke` says, before the gradient it may name has been looked up.
	 */
	struct FSvgPaintText
	{
		/**
		 * The `id` of the gradient it names, empty where it names none.
		 */
		FString Gradient;

		/**
		 * The colour, also where the gradient it names is not there; unset for nothing.
		 */
		TOptional<FSvgColor> Color;

		/**
		 * Whether the colour is the element's `color` in place of its own.
		 */
		bool bIsCurrent = false;

		/**
		 * Whether it says what comes where the gradient is not there.
		 */
		bool bHasFallback = false;
	};

	/**
	 * How an element looks, by its attributes, its style and the elements round it.
	 */
	struct FSvgStyle
	{
		/**
		 * What fills it.
		 */
		FSvgPaintText Fill = {.Color = FSvgColor()};

		/**
		 * How much of that covers, 0 to 1.
		 */
		double FillOpacity = 1.0;

		/**
		 * Whether only what its paths wind round an odd number of times is filled.
		 */
		bool bIsEvenOdd = false;

		/**
		 * What its line is painted with.
		 */
		FSvgPaintText Stroke;

		/**
		 * How much of that covers.
		 */
		double StrokeOpacity = 1.0;

		/**
		 * What its line is drawn with.
		 */
		FSvgPen Pen;

		/**
		 * Its `color`.
		 */
		FSvgColor Color;

		/**
		 * Whether it is not seen, though an element within it may be.
		 */
		bool bIsHidden = false;

		/**
		 * Whether neither it nor anything within it is there. This and all below hold for the element alone.
		 */
		bool bIsGone = false;

		/**
		 * How much of it all covers, as one.
		 */
		double Opacity = 1.0;

		/**
		 * The colour of a gradient's stop.
		 */
		FSvgPaintText StopColor = {.Color = FSvgColor()};

		/**
		 * How much of that covers.
		 */
		double StopOpacity = 1.0;

		/**
		 * What an element within this one begins with.
		 */
		FSvgStyle Inherited() const;

		/**
		 * Takes one property. The style of the element round it answers `inherit`, and lengths in a hundred are of the
		 * view box's diagonal. Gives what is wrong with it, where a drawing cannot be shown as it asks.
		 */
		TOptional<FSvgReason> Take(const FSvgDeclaration& Declaration, const FSvgStyle& Around, double Diagonal);
	};

	namespace SvgStyle
	{
		/**
		 * Whether an attribute gives a property of the style.
		 */
		bool IsProperty(const FString& Attribute);
	}
}
