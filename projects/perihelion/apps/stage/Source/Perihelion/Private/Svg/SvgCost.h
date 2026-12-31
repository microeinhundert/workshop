#pragma once

#include "Svg/SvgDrawing.h"

/**
 * What a drawing costs a texel of the screens, in the pictures a stack is counted in. The
 * steps are the nanoseconds the shaders' own text takes on one core of an M2 Max, fitted
 * over 2,900 cells of six drawings: they tell what costs more than what, and by how much.
 */
namespace Perihelion::SvgCost
{
	/**
	 * What a picture of a generator takes, that of the 37 which half of the others are dearer than.
	 */
	inline constexpr double PictureSteps = 283.0;

	/**
	 * The most pictures a drawing may cost where it is as high as the picture: a third
	 * of what a stack draws, so that every drawing can still be split into its colours.
	 */
	inline constexpr double MostPictures = 8.0;

	/**
	 * What a part takes that may cover a texel of a cell.
	 */
	inline constexpr int32 PartSteps = 80;

	/**
	 * What an edge of a surface takes that a cell holds.
	 */
	inline constexpr int32 EdgeSteps = 12;

	/**
	 * What a segment of a line takes.
	 */
	inline constexpr int32 LineSteps = 40;

	/**
	 * What a group of the SVG takes that fades as one, and an element a layer fades so: it is drawn by itself and then
	 * laid over what is beneath it. The fit above has no share for it. By itself it was measured at 78 for a group and
	 * at 42 for an element, and with the glow, which counts it twice, at 137 and 54.
	 */
	inline constexpr int32 FadeSteps = 80;

	/**
	 * How many samples a texel takes across and as many up, where a grid's cells hold
	 * what lies so near them and the drawing is so many times as high as the picture.
	 */
	int32 SamplesAt(double Near, double Scale);

	/**
	 * The most steps a cell of a grid may take whose cells hold what lies so near them.
	 */
	int32 MostIn(double Near);

	/**
	 * How far whatever moves a drawing's places about stretches it.
	 */
	struct FBend
	{
		/**
		 * How many times as wide a texel comes to be in the drawing.
		 */
		double Stretch = 1.0;

		/**
		 * How many times over it is bent.
		 */
		int32 Times = 0;

		/**
		 * How large the block is that a texel shows whole, picture units, which hides
		 * all that bends the drawing; 0 where a texel shows only what lies beneath it.
		 */
		double Block = 0.0;
	};

	/**
	 * What of a layer changes how long its drawing takes.
	 */
	struct FUse
	{
		/**
		 * How many times as high as the picture the drawing is. A smaller one costs a texel more and covers fewer of
		 * them, so only one that is repeated over the picture has to be counted by its size.
		 */
		double Scale = 1.0;

		/**
		 * Whether the edges of its surfaces are drawn as lines.
		 */
		bool bHasOutline = false;

		/**
		 * Whether it glows.
		 */
		bool bHasGlow = false;

		/**
		 * How many elements it fades that are drawn by themselves for it.
		 */
		int32 Fades = 0;

		/**
		 * How the drawing is bent. How often it is drawn is not counted here.
		 */
		FBend Bend;
	};

	/**
	 * How many pictures a texel over the drawing's fullest cell costs.
	 */
	int32 PicturesAt(const FSvgDrawing& Drawing, const FUse& Use);
}
