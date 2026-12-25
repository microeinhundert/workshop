#include "Warning/FlashCurve.h"

#include "Application/SlateApplicationBase.h"
#include "Rendering/DrawElements.h"
#include "Styling/CoreStyle.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How many hits the row shows.
		 */
		constexpr int32 HitCount = 4;

		/**
		 * Between two points of the line, pixels of the design.
		 */
		constexpr float PointEvery = 1.0f;

		/**
		 * The line's width, pixels of the design.
		 */
		constexpr float LineWidth = 2.0f;

		/**
		 * How much of its colour the light below the line keeps right under a full peak.
		 */
		constexpr float LightAlpha = 0.34f;

		/**
		 * A value that eases from the flashing hits' to the softened ones'.
		 */
		float Between(const float Flashing, const float Glowing, const float Softness)
		{
			return FMath::Lerp(Flashing, Glowing, Softness);
		}
	}

	void SFlashCurve::Construct(const FArguments& Arguments)
	{
		Softness = Arguments._Softness;
		FlashColor = Arguments._FlashColor;
		GlowColor = Arguments._GlowColor;
	}

	float SFlashCurve::LightAt(const float Along, const float Softness)
	{
		// One bell for both: tall, narrow and pointed where the hit flashes, low, wide and round where it glows.
		const float Peak = Between(1.0f, 0.36f, Softness);
		const float Width = Between(0.05f, 0.24f, Softness);
		const float Roundness = Between(1.0f, 2.0f, Softness);
		const float InHit = FMath::Frac(Along * static_cast<float>(HitCount)) - 0.5f;

		return Peak * FMath::Exp(-FMath::Pow(FMath::Abs(InHit) / Width, Roundness));
	}

	int32 SFlashCurve::OnPaint(const FPaintArgs& /*Arguments*/, const FGeometry& Geometry, const FSlateRect& /*Culling*/, FSlateWindowElementList& Elements, const int32 Layer, const FWidgetStyle& Style, bool /*bIsParentEnabled*/) const
	{
		const FVector2f Size = Geometry.GetLocalSize();
		const float Soft = Softness.Get();
		const FLinearColor Color = FMath::Lerp(FlashColor, GlowColor, Soft) * Style.GetColorAndOpacityTint();
		const int32 Steps = FMath::CeilToInt32(Size.X / PointEvery);
		const float Ground = Size.Y - LineWidth;
		const FSlateRenderTransform& ToScreen = Geometry.GetAccumulatedRenderTransform();
		TArray<FVector2f> Line;
		TArray<FSlateVertex> Vertices;
		TArray<SlateIndex> Indices;

		for (int32 Step = 0; Step <= Steps; ++Step)
		{
			const float Along = static_cast<float>(Step) / static_cast<float>(Steps);
			const float Light = LightAt(Along, Soft);
			const FVector2f Point(Along * Size.X, FMath::Lerp(Ground, LineWidth, Light));
			Line.Add(Point);

			// The light under the line is as strong as the line is high, and gone at the ground.
			const FLinearColor Top = Color.CopyWithNewOpacity(Color.A * LightAlpha * Light);
			Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(ToScreen, Point, FVector2f::ZeroVector, Top.ToFColor(false)));
			Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(ToScreen, FVector2f(Point.X, Size.Y), FVector2f::ZeroVector, Color.CopyWithNewOpacity(0.0f).ToFColor(false)));

			if (Step > 0)
			{
				const SlateIndex First = static_cast<SlateIndex>(2 * Step - 2);
				Indices.Append({First, First + 1, First + 2, First + 2, First + 1, First + 3});
			}
		}

		const FSlateResourceHandle Plain = FSlateApplicationBase::Get().GetRenderer()->GetResourceHandle(*FCoreStyle::Get().GetBrush("GenericWhiteBox"));
		FSlateDrawElement::MakeCustomVerts(Elements, Layer, Plain, Vertices, Indices, nullptr, 0, 0);
		FSlateDrawElement::MakeLines(Elements, Layer + 1, Geometry.ToPaintGeometry(), MoveTemp(Line), ESlateDrawEffect::None, Color, true, LineWidth);

		return Layer + 1;
	}

	FVector2D SFlashCurve::ComputeDesiredSize(float /*LayoutScale*/) const
	{
		return FVector2D(320.0, 72.0);
	}
}
