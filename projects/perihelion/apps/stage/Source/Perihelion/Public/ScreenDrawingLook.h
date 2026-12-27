#pragma once

#include "CoreMinimal.h"

/**
 * How a layer of the LED screens' content shows an SVG.
 */
namespace Perihelion
{
	/**
	 * Which colours a drawing has.
	 */
	enum class EScreenDrawingPaint : uint8
	{
		/**
		 * Those of the file.
		 */
		Own,

		/**
		 * The layer's palette, from the drawing's first shape to its last.
		 */
		Palette,

		/**
		 * The layer's palette by how light each of the file's colours is.
		 */
		Luminance,
	};

	/**
	 * In which order a drawing's lines are drawn.
	 */
	enum class EScreenDrawOrder : uint8
	{
		/**
		 * All at once.
		 */
		Together,

		/**
		 * One after the other, as the file has them.
		 */
		InTurn,
	};

	/**
	 * How a drawing is uncovered.
	 */
	enum class EScreenReveal : uint8
	{
		/**
		 * Behind an edge that moves across it.
		 */
		Across,

		/**
		 * From its centre out.
		 */
		FromCentre,
	};

	/**
	 * What a layer changes on one element of a drawing and on every one within it.
	 */
	struct FScreenDrawingElement
	{
		/**
		 * The element's `id`. One the drawing does not have changes nothing.
		 */
		FString Id;

		/**
		 * The colour it has in place of its own, linear. The innermost element's counts.
		 */
		TOptional<FLinearColor> Color;

		/**
		 * How strongly it shows, 0 to 1, times that of the elements round it.
		 */
		double Level = 1.0;

		/**
		 * How much of its lines is drawn, 0 to 1, in place of the drawing's own. The innermost element's counts.
		 */
		TOptional<double> Draw;

		/**
		 * Whether two are the same, field for field.
		 */
		bool operator==(const FScreenDrawingElement& Other) const = default;
	};

	/**
	 * Where a layer was at a moment, as `FScreenLayer` has it.
	 */
	struct FScreenLayerPlace
	{
		/**
		 * Where its centre lay.
		 */
		FVector2D Position = FVector2D::ZeroVector;

		/**
		 * How large it was, 1 as drawn.
		 */
		double Scale = 1.0;

		/**
		 * How much wider than high.
		 */
		double Stretch = 1.0;

		/**
		 * How far it was turned, degrees, counter-clockwise.
		 */
		double Rotation = 0.0;

		/**
		 * Whether two are the same, field for field.
		 */
		bool operator==(const FScreenLayerPlace& Other) const = default;
	};

	/**
	 * How a drawing shows, each a function of its value alone.
	 */
	struct FScreenDrawingLook
	{
		/**
		 * Which colours it has; left out, a drawing of one colour has the palette's and any other its own.
		 */
		TOptional<EScreenDrawingPaint> Paint;

		/**
		 * How much of each line is drawn, from its start, 0 to 1. An outline is a line too.
		 */
		double Draw = 1.0;

		/**
		 * In which order.
		 */
		EScreenDrawOrder DrawOrder = EScreenDrawOrder::Together;

		/**
		 * How long the lit part of each line is, 0 to 1: below 1 it runs along the line once in the layer's cycle.
		 */
		double Trace = 1.0;

		/**
		 * How wide each surface's edge is drawn, LEDs.
		 */
		double Outline = 0.0;

		/**
		 * How strongly the surfaces show, 0 to 1.
		 */
		double Fill = 1.0;

		/**
		 * How much of the drawing is uncovered, 0 to 1.
		 */
		double Reveal = 1.0;

		/**
		 * How.
		 */
		EScreenReveal RevealKind = EScreenReveal::Across;

		/**
		 * Where the edge that uncovers it moves, degrees, counter-clockwise from the right.
		 */
		double RevealAngle = 0.0;

		/**
		 * What it changes on single elements.
		 */
		TArray<FScreenDrawingElement> Elements;

		/**
		 * Whether two are the same, field for field.
		 */
		bool operator==(const FScreenDrawingLook& Other) const = default;
	};

	/**
	 * A layer's drawing as it was at a moment.
	 */
	struct FScreenDrawingMoment
	{
		/**
		 * Where the layer was.
		 */
		FScreenLayerPlace Place;

		/**
		 * How it showed its drawing.
		 */
		FScreenDrawingLook Look;

		/**
		 * Whether two are the same, field for field.
		 */
		bool operator==(const FScreenDrawingMoment& Other) const = default;
	};
}
