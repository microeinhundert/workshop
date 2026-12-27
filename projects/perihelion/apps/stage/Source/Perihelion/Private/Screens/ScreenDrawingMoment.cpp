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
		 * An element of a drawing that a layer changes.
		 */
		struct FChanged
		{
			/**
			 * Its name in the drawing.
			 */
			const FSvgName* Name = nullptr;

			/**
			 * The place of what changes it in the layer's list.
			 */
			int32 Element = 0;
		};

		/**
		 * The elements of a drawing that a layer changes, each before those within it.
		 */
		TArray<FChanged> ChangedOf(const TConstArrayView<FScreenDrawingElement> Elements, const FSvgDrawing& Drawing)
		{
			TArray<FChanged> Changed;

			for (const FSvgName& Name : Drawing.Names)
			{
				const int32 Element = Elements.IndexOfByPredicate([&Name](const FScreenDrawingElement& Asked) {
					return Asked.Id.Equals(Name.Id, ESearchCase::CaseSensitive);
				});

				if (Element != INDEX_NONE)
				{
					Changed.Add({.Name = &Name, .Element = Element});
				}
			}

			return Changed;
		}

		/**
		 * Adds what a layer changes on each part of a drawing at one moment.
		 */
		void AddChanges(TArray<FStageDrawingChange>& Changes, const TConstArrayView<FChanged> Changed, const TConstArrayView<FScreenDrawingElement> Elements, const int32 Parts)
		{
			const int32 First = Changes.Num();

			for (int32 Part = 0; Part < Parts; ++Part)
			{
				Changes.Add({.Level = 1.0f, .Draw = -1.0f});
			}

			// An element stands before those within it, so the innermost has the last word.
			for (const auto& [Name, Place] : Changed)
			{
				const FScreenDrawingElement& Element = Elements[Place];

				for (int32 Part = Name->First; Part < Name->First + Name->Count; ++Part)
				{
					FStageDrawingChange& Change = Changes[First + Part];
					Change.Level *= static_cast<float>(Element.Level);
					Change.Draw = Element.Draw.IsSet() ? static_cast<float>(*Element.Draw) : Change.Draw;

					if (Element.Color)
					{
						Change.Colour = {.x = Element.Color->R, .y = Element.Color->G, .z = Element.Color->B, .w = 1.0f};
					}
				}
			}
		}

		/**
		 * A look in the shaders' words, with the place of its first change.
		 */
		FStageDrawingLook LookOf(const FScreenDrawingLook& Look, const FScreenLayerPlace& Place, const FSvgDrawing& Drawing, const int32 FirstChange)
		{
			const double Angle = FMath::DegreesToRadians(Look.RevealAngle);

			return {.Paint = NumberOf(Look.Paint.Get(Drawing.bHasOneColor ? EScreenDrawingPaint::Palette : EScreenDrawingPaint::Own)),
				.Draw = static_cast<float>(Look.Draw),
				.IsDrawnInTurn = Look.DrawOrder == EScreenDrawOrder::InTurn ? 1 : 0,
				.Trace = static_cast<float>(Look.Trace),
				.Outline = static_cast<float>(Look.Outline),
				.Fill = static_cast<float>(Look.Fill),
				.Reveal = static_cast<float>(Look.Reveal),
				.RevealKind = NumberOf(Look.RevealKind),
				.RevealWay = float2(FMath::Cos(Angle), FMath::Sin(Angle)),
				.FirstChange = FirstChange,
				.Position = float2(Place.Position.X, Place.Position.Y),
				.Size = float2(Place.Scale * Place.Stretch, Place.Scale),
				.Rotation = static_cast<float>(FMath::DegreesToRadians(Place.Rotation))};
		}
	}

	void Take(FScreenLayerDrawing& Drawn, const FScreenLayer& Layer)
	{
		check(Layer.Drawing.IsValid());
		const FSvgDrawing& Drawing = *Layer.Drawing;
		const TArray<FChanged> Changed = ChangedOf(Layer.DrawingLook.Elements, Drawing);
		TConstArrayView<FScreenDrawingElement> Added;
		Drawn.Drawing = Layer.Drawing;

		/**
		 * Adds a look, with changes of its own where its elements are not as in the one before.
		 */
		const auto Add = [&Drawn, &Layer, &Drawing, &Changed, &Added](const FScreenDrawingLook& Look, const FScreenLayerPlace& Place) {
			// Every moment has the layer's elements, in one order.
			check(Look.Elements.Num() == Layer.DrawingLook.Elements.Num());
			const bool bIsAsBefore = !Drawn.Looks.IsEmpty() && Look.Elements == Added;

			if (!Changed.IsEmpty() && !bIsAsBefore)
			{
				AddChanges(Drawn.Changes, Changed, Look.Elements, Drawing.Parts.Num());
				Added = Look.Elements;
			}

			Drawn.Looks.Add(LookOf(Look, Place, Drawing, Changed.IsEmpty() ? INDEX_NONE : Drawn.Changes.Num() - Drawing.Parts.Num()));
		};

		Add(Layer.DrawingLook, {.Position = Layer.Position, .Scale = Layer.Scale, .Stretch = Layer.Stretch, .Rotation = Layer.Rotation});

		for (const FScreenDrawingMoment& Before : Layer.DrawingBefore)
		{
			Add(Before.Look, Before.Place);
		}

		Drawn.Looks[0].EarlierCount = Layer.DrawingBefore.Num();
	}
}
