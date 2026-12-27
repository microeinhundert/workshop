#pragma once

#include "RenderGraphFwd.h"
#include "RenderGraphResources.h"

#include "Screens/ScreenDrawing.h"

namespace Perihelion
{
	struct FScreenPlaces;

	/**
	 * Draws the layers that show an SVG, and keeps each SVG on the graphics card for as long as anyone shows it. All of
	 * it on the render thread.
	 */
	class FScreenDrawingPass final
	{
	public:
		/**
		 * Lets go of the SVGs nobody holds any more.
		 */
		void LetGo();

		/**
		 * Draws a layer over the stack beneath it.
		 */
		void Draw(FRDGBuilder& GraphBuilder, ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const FScreenLayerDrawing& Layer, FRDGTexture& Stack);

	private:
		/**
		 * An SVG's arrays on the graphics card.
		 */
		struct FKept
		{
			/**
			 * The SVG, which this does not hold on to.
			 */
			TWeakPtr<const FSvgDrawing> Drawing;

			/**
			 * The drawing as a whole.
			 */
			TRefCountPtr<FRDGPooledBuffer> Whole;

			/**
			 * The cells of its grid.
			 */
			TRefCountPtr<FRDGPooledBuffer> Cells;

			/**
			 * The parts in the cells.
			 */
			TRefCountPtr<FRDGPooledBuffer> Entries;

			/**
			 * The segments of the cells' parts.
			 */
			TRefCountPtr<FRDGPooledBuffer> CellSegments;

			/**
			 * The segments.
			 */
			TRefCountPtr<FRDGPooledBuffer> Segments;

			/**
			 * The parts.
			 */
			TRefCountPtr<FRDGPooledBuffer> Parts;

			/**
			 * The colours of its gradients.
			 */
			TRefCountPtr<FRDGPooledBuffer> Stops;

			/**
			 * Its groups that fade as one.
			 */
			TRefCountPtr<FRDGPooledBuffer> Groups;

			/**
			 * The field its glow is read from.
			 */
			TRefCountPtr<FRDGPooledBuffer> Field;
		};

		/**
		 * An SVG's arrays, handed to the graphics card the first time it is shown.
		 */
		const FKept& KeptOf(FRDGBuilder& GraphBuilder, const TSharedPtr<const FSvgDrawing>& Drawing);

		/**
		 * The SVGs that are shown.
		 */
		TArray<FKept> Kept;
	};
}
