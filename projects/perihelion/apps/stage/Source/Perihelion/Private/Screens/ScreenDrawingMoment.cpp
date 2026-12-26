#include "Screens/ScreenDrawingMoment.h"

#include "Svg/SvgDrawing.h"

namespace Perihelion::ScreenDrawingMoment
{
	using namespace ScreenText;

	namespace
	{
		/**
		 * The number of a drawing's colours in the shaders.
		 */
		int NumberOf(const EScreenDrawingPaint Value)
		{
			switch (Value)
			{
				case EScreenDrawingPaint::Own:
					return StageDrawingPaintOwn;
				case EScreenDrawingPaint::Palette:
					return StageDrawingPaintPalette;
				case EScreenDrawingPaint::Luminance:
					return StageDrawingPaintLuminance;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * The number of a way to uncover a drawing in the shaders.
		 */
		int NumberOf(const EScreenReveal Value)
		{
			switch (Value)
			{
				case EScreenReveal::Across:
					return StageDrawingRevealAcross;
				case EScreenReveal::FromCentre:
					return StageDrawingRevealFromCentre;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * What a layer changes on each part of a drawing, empty where it names none of its elements.
		 */
		TArray<FStageDrawingChange> ChangesOf(const TConstArrayView<FScreenDrawingElement> Elements, const FSvgDrawing& Drawing)
		{
			TArray<FStageDrawingChange> Changes;

			// An element stands before those within it, so the innermost has the last word.
			for (const FSvgName& Name : Drawing.Names)
			{
				const FScreenDrawingElement* const Element = Elements.FindByPredicate([&Name](const FScreenDrawingElement& Asked) {
					return Asked.Id.Equals(Name.Id, ESearchCase::CaseSensitive);
				});

				if (!Element)
				{
					continue;
				}

				if (Changes.IsEmpty())
				{
					Changes.Init({.Level = 1.0f, .Draw = -1.0f}, Drawing.Parts.Num());
				}

				for (int32 Part = Name.First; Part < Name.First + Name.Count; ++Part)
				{
					FStageDrawingChange& Change = Changes[Part];
					Change.Level *= static_cast<float>(Element->Level);
					Change.Draw = Element->Draw.IsSet() ? static_cast<float>(*Element->Draw) : Change.Draw;

					if (Element->Color)
					{
						Change.Colour = {.x = Element->Color->R, .y = Element->Color->G, .z = Element->Color->B, .w = 1.0f};
					}
				}
			}

			return Changes;
		}
	}

	void Take(FScreenLayerDrawing& Drawn, const FScreenLayer& Layer)
	{
		check(Layer.Drawing.IsValid());
		const FScreenDrawingLook& Look = Layer.DrawingLook;
		const double Angle = FMath::DegreesToRadians(Look.RevealAngle);
		Drawn.Drawing = Layer.Drawing;
		Drawn.Changes = ChangesOf(Look.Elements, *Layer.Drawing);

		for (const FScreenLayerPlace& Place : Look.Earlier)
		{
			Drawn.Earlier.Add({.Position = float2(Place.Position.X, Place.Position.Y), .Size = float2(Place.Scale * Place.Stretch, Place.Scale), .Rotation = static_cast<float>(FMath::DegreesToRadians(Place.Rotation))});
		}

		Drawn.Look = {.Paint = NumberOf(Look.Paint.Get(Layer.Drawing->bHasOneColor ? EScreenDrawingPaint::Palette : EScreenDrawingPaint::Own)),
			.Draw = static_cast<float>(Look.Draw),
			.IsDrawnInTurn = Look.DrawOrder == EScreenDrawOrder::InTurn ? 1 : 0,
			.Trace = static_cast<float>(Look.Trace),
			.Outline = static_cast<float>(Look.Outline),
			.Fill = static_cast<float>(Look.Fill),
			.Reveal = static_cast<float>(Look.Reveal),
			.RevealShape = NumberOf(Look.RevealShape),
			.RevealWay = float2(FMath::Cos(Angle), FMath::Sin(Angle)),
			.HasChanges = Drawn.Changes.IsEmpty() ? 0 : 1,
			.EarlierCount = Drawn.Earlier.Num()};
	}
}
