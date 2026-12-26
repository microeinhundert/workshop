#pragma once

#include "Svg/SvgPicture.h"

/**
 * An SVG's forms as paths.
 */
namespace Perihelion::SvgPath
{
	/**
	 * The paths of a `d` attribute. Unset where it is not one from its start to its end.
	 */
	TOptional<TArray<FSvgContour>> ContoursOf(FStringView Text);

	/**
	 * The points of a `points` attribute joined by lines. Unset where it holds something else or half a point.
	 */
	TOptional<TArray<FSvgContour>> PointsOf(FStringView Text, bool bIsClosed);

	/**
	 * An ellipse, from its right clockwise as an SVG sees it.
	 */
	FSvgContour EllipseOf(const FVector2D& Middle, const FVector2D& Radii);

	/**
	 * A rectangle with rounded corners, or square ones where the radii are 0.
	 */
	FSvgContour RectOf(const FVector2D& Corner, const FVector2D& Size, const FVector2D& Radii);

	/**
	 * A line.
	 */
	FSvgContour LineOf(const FVector2D& From, const FVector2D& To);
}
