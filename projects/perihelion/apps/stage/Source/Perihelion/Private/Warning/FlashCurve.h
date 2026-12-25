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
		/**
		 * What `SNew(SFlashCurve)` takes.
		 */
		SLATE_BEGIN_ARGS(SFlashCurve)
		{
		}

		/**
		 * How far the flashes are softened, 0 to 1.
		 */
		SLATE_ATTRIBUTE(float, Softness)

		/**
		 * The line's colour where the hits flash.
		 */
		SLATE_ARGUMENT_DEFAULT(FLinearColor, FlashColor) = FLinearColor::White;

		/**
		 * The line's colour where they are softened.
		 */
		SLATE_ARGUMENT_DEFAULT(FLinearColor, GlowColor) = FLinearColor::White;

		SLATE_END_ARGS()

		/**
		 * Takes its softness and its colours.
		 */
		void Construct(const FArguments& Arguments);

		/**
		 * The light at a place along the row, both 0 to 1.
		 */
		static float LightAt(float Along, float Softness);

	private:
		/**
		 * Draws the line, and below it its light, which fades toward the ground.
		 */
		int32 OnPaint(const FPaintArgs& Arguments, const FGeometry& Geometry, const FSlateRect& Culling, FSlateWindowElementList& Elements, int32 Layer, const FWidgetStyle& Style, bool bIsParentEnabled) const override;

		/**
		 * Wide and high enough to read; its panel stretches it.
		 */
		FVector2D ComputeDesiredSize(float LayoutScale) const override;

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
