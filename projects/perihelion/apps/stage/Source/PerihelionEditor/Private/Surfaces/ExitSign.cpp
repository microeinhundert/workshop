#include "Surfaces/ExitSign.h"

#include "Algo/AnyOf.h"

namespace Perihelion::ExitSign
{
	namespace
	{
		/**
		 * A stroke of the running figure with round ends. Places and lengths are shares of the square field, x to the
		 * right and y down.
		 */
		struct FStroke
		{
			/**
			 * Where it starts.
			 */
			FVector2D From;

			/**
			 * Where it ends.
			 */
			FVector2D To;

			/**
			 * Half its width.
			 */
			double Radius = 0.0;
		};

		/**
		 * The running figure: its head, its shoulders and trunk, the two arms, the leg that trails and the one that
		 * leads. The leading hand reaches past the doorway, where it is green on green. The outlines are drawn by eye
		 * beside the sign in Wikimedia Commons' drawings of E002.
		 */
		const FStroke Figure[] = {
			{.From = FVector2D(0.587, 0.222), .To = FVector2D(0.587, 0.222), .Radius = 0.068},
			{.From = FVector2D(0.37, 0.343), .To = FVector2D(0.56, 0.343), .Radius = 0.034},
			{.From = FVector2D(0.51, 0.385), .To = FVector2D(0.455, 0.525), .Radius = 0.075},
			{.From = FVector2D(0.365, 0.347), .To = FVector2D(0.287, 0.462), .Radius = 0.032},
			{.From = FVector2D(0.565, 0.35), .To = FVector2D(0.69, 0.47), .Radius = 0.034},
			{.From = FVector2D(0.69, 0.47), .To = FVector2D(0.85, 0.47), .Radius = 0.033},
			{.From = FVector2D(0.425, 0.55), .To = FVector2D(0.408, 0.715), .Radius = 0.043},
			{.From = FVector2D(0.405, 0.727), .To = FVector2D(0.165, 0.73), .Radius = 0.037},
			{.From = FVector2D(0.49, 0.53), .To = FVector2D(0.655, 0.848), .Radius = 0.04},
			{.From = FVector2D(0.655, 0.866), .To = FVector2D(0.695, 0.873), .Radius = 0.021},
		};

		/**
		 * The doorway, as a share of the field.
		 */
		const FBox2D Doorway(FVector2D(0.2, 0.07), FVector2D(0.8, 0.93));

		/**
		 * How far down the light from the doorway reaches over the floor, which leans to the left as it falls.
		 */
		constexpr double FloorEnd = 0.985;

		/**
		 * How wide the white outline is that carries the trailing foot out of the doorway.
		 */
		constexpr double Outline = 0.028;

		/**
		 * How long the arrow is from its tail to its point, a share of the field.
		 */
		constexpr double ArrowLength = 0.76;

		/**
		 * Half the arrow's width across its arms, whose ends are cut parallel to the shaft, over its length. This and
		 * the three proportions below are those of ISO 3864-3's type D in Wikimedia Commons' drawing to the standard.
		 */
		constexpr double ArrowHalfWidth = 73.5 / 171.0;

		/**
		 * Half the shaft's width, over the arrow's length.
		 */
		constexpr double ShaftHalfWidth = 21.5 / 171.0;

		/**
		 * How far an arm runs along the axis at any place across it, over the arrow's length.
		 */
		constexpr double ArmDepth = 56.25 / 171.0;

		/**
		 * How far the edges fall back from the point for each step across, which opens the point 86 degrees.
		 */
		constexpr double EdgeSlope = 78.5 / 73.5;

		/**
		 * Whether a point lies in the figure, grown by a margin on every side.
		 */
		bool IsInFigure(const FVector2D& At, const double Margin)
		{
			return Algo::AnyOf(Figure, [&At, Margin](const FStroke& Stroke) {
				return FVector2D::DistSquared(At, FMath::ClosestPointOnSegment2D(At, Stroke.From, Stroke.To)) < FMath::Square(Stroke.Radius + Margin);
			});
		}

		/**
		 * Whether a point lies in the light the doorway throws over the floor, less the shadow of the leading foot.
		 */
		bool IsOnLitFloor(const FVector2D& At)
		{
			const double Lean = At.Y - Doorway.Max.Y;
			const bool bIsLit = Lean >= 0.0 && At.Y < FloorEnd && FMath::Abs(At.X - (0.5 - Lean)) < 0.3;
			const bool bIsInShadow = FMath::Abs(At.X - (0.63 - Lean)) < 0.044;

			return bIsLit && !bIsInShadow;
		}

		/**
		 * Whether a point of the left field is white: the doorway and its light on the floor, and the outline round the
		 * foot that has not come through it, all but the figure.
		 */
		bool IsLit(const FVector2D& At)
		{
			const bool bIsOutline = At.X < Doorway.Min.X && At.Y > 0.6 && IsInFigure(At, Outline);

			return (Doorway.IsInside(At) || IsOnLitFloor(At) || bIsOutline) && !IsInFigure(At, 0.0);
		}

		/**
		 * Whether a point of the right field lies in the arrow down, which stands in the field's middle.
		 */
		bool IsInArrow(const FVector2D& At)
		{
			const double Out = FMath::Abs(At.X - 0.5) / ArrowLength;
			const double Up = (0.5 - At.Y) / ArrowLength + 0.5;
			const double BehindEdge = Up - EdgeSlope * Out;
			const bool bIsInArm = Out < ArrowHalfWidth && BehindEdge < ArmDepth;
			const bool bIsInShaft = Out < ShaftHalfWidth && Up < 1.0;

			return BehindEdge > 0.0 && (bIsInArm || bIsInShaft);
		}
	}

	bool IsWhite(const FVector2D& Face)
	{
		const FVector2D At(2.0 * Face.X, Face.Y);

		return At.X < 1.0 ? IsLit(At) : IsInArrow(At - FVector2D(1.0, 0.0));
	}
}
