#pragma once

#include "CoreMinimal.h"
#include "Widgets/SLeafWidget.h"

namespace Perihelion
{
	/**
	 * The light of a row of strobe hits drawn as one line over time: peaks where they flash, low hills where they are
	 * softened. It shows what the flash warning's switch does without a word, and stands still, so it never flashes
	 * itself.
	 */
	class SFlashCurve final : public SLeafWidget
	{
	public:
		SLATE_BEGIN_ARGS(SFlashCurve) : _Softness(0.0f), _FlashColor(FLinearColor::White), _GlowColor(FLinearColor::White)
		{
		}

		/**
		 * How far the flashes are softened, 0 to 1.
		 */
		SLATE_ATTRIBUTE(float, Softness)

		/**
		 * The line's colour where the hits flash.
		 */
		SLATE_ARGUMENT(FLinearColor, FlashColor)

		/**
		 * The line's colour where they are softened.
		 */
		SLATE_ARGUMENT(FLinearColor, GlowColor)

		SLATE_END_ARGS()

		/**
		 * Takes its softness and its colours.
		 */
		void Construct(const FArguments& Arguments);

		/**
		 * The light at a place along the row, both 0 to 1.
		 */
		static float LightAt(float Along, float Softness);

		/**
		 * Draws the line, and below it its light, which fades toward the ground.
		 */
		int32 OnPaint(const FPaintArgs& Arguments, const FGeometry& Geometry, const FSlateRect& Culling, FSlateWindowElementList& Elements, int32 Layer, const FWidgetStyle& Style, bool bIsParentEnabled) const override;

		/**
		 * Wide and high enough to read; its panel stretches it.
		 */
		FVector2D ComputeDesiredSize(float LayoutScale) const override;

	private:
		/**
		 * How far the flashes are softened, 0 to 1.
		 */
		TAttribute<float> Softness;

		/**
		 * The line's colour where the hits flash.
		 */
		FLinearColor FlashColor = FLinearColor::White;

		/**
		 * The line's colour where they are softened.
		 */
		FLinearColor GlowColor = FLinearColor::White;
	};
}
