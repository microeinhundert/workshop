#pragma once

#include "Svg/SvgPicture.h"
#include "Svg/SvgText.h"

namespace Perihelion
{
	/**
	 * What a drawing costs to show.
	 */
	struct FSvgCost
	{
		/**
		 * How many segments its edges and lines are cut into.
		 */
		int32 Segments = 0;

		/**
		 * The most steps, as `SvgCost.h` counts them, that one cell of its grid takes.
		 */
		int32 StepsInCell = 0;

		/**
		 * The most edges of surfaces that one cell reads for an outline.
		 */
		int32 EdgesInReach = 0;

		/**
		 * The most segments that one cell reads for the glow.
		 */
		int32 SegmentsInReach = 0;

		/**
		 * The most elements with an `id` and several parts that one cell shows, each of which a layer may fade as one.
		 */
		int32 FadesInCell = 0;
	};

	/**
	 * An SVG ready to be drawn, at every size and angle: its surfaces and lines as straight segments, sorted into a
	 * grid in the drawing's own space. It never changes, so whoever shows it shares it.
	 */
	struct FSvgDrawing
	{
		/**
		 * The drawing as a whole.
		 */
		ScreenText::FStageDrawing Whole{};

		/**
		 * The cells of its grid, row by row from the lowest.
		 */
		TArray<ScreenText::FStageDrawingCell> Cells;

		/**
		 * The parts in the cells.
		 */
		TArray<ScreenText::FStageDrawingEntry> Entries;

		/**
		 * The segments of the cells' parts, by their places in `Segments`.
		 */
		TArray<int32> CellSegments;

		/**
		 * The segments.
		 */
		TArray<ScreenText::FStageDrawingSegment> Segments;

		/**
		 * The parts, in the order they are painted.
		 */
		TArray<ScreenText::FStageDrawingPart> Parts;

		/**
		 * The colours of its gradients; never empty.
		 */
		TArray<ScreenText::FStageDrawingStop> Stops;

		/**
		 * Its groups that fade as one; never empty.
		 */
		TArray<ScreenText::FStageDrawingGroup> Groups;

		/**
		 * The field its glow is read from.
		 */
		TArray<ScreenText::FStageDrawingFieldTexel> Field;

		/**
		 * The elements that have an `id`, by their parts, an element before those within it.
		 */
		TArray<FSvgName> Names;

		/**
		 * Whether all of it has one colour, as a logo in black has: it is then shown in the layer's palette unless the
		 * layer says otherwise.
		 */
		bool bHasOneColor = false;

		/**
		 * What it costs.
		 */
		FSvgCost Cost;
	};
}
