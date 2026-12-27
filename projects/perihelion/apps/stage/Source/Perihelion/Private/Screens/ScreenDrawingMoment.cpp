#include "Screens/ScreenDrawingMoment.h"

#include "Algo/AnyOf.h"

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
		 * Parts of a drawing that follow each other and fade as one.
		 */
		struct FFade
		{
			/**
			 * The first of them.
			 */
			int32 First = 0;

			/**
			 * How many they are.
			 */
			int32 Count = 0;

			/**
			 * How much of them the SVG shows, 0 to 1.
			 */
			float Opacity = 1.0f;

			/**
			 * How strongly the layer shows them, 0 to 1.
			 */
			float Level = 1.0f;
		};

		/**
		 * What fades as one in a drawing at one moment.
		 */
		class FFades
		{
		public:
			/**
			 * The SVG's own groups.
			 */
			explicit FFades(const FSvgDrawing& Drawing)
			{
				Around.Init(0, Drawing.Parts.Num());

				for (const FStageDrawingGroup& Group : Drawing.Groups)
				{
					Fades.Add({.Opacity = Group.Opacity});
				}

				for (int32 Part = 0; Part < Drawing.Parts.Num(); ++Part)
				{
					for (int32 Group = Drawing.Parts[Part].Group; Group >= 0; Group = Drawing.Groups[Group].Parent)
					{
						FFade& Fade = Fades[Group];
						Fade.First = Fade.Count == 0 ? Part : Fade.First;
						Fade.Count = Part - Fade.First + 1;
						++Around[Part];
					}
				}

				Fades.RemoveAll([](const FFade& Fade) {
					return Fade.Count == 0;
				});
			}

			/**
			 * Fades an element as one. False where it has nothing to lay over each other first, or stands too deep in
			 * others that do: each of its parts then fades by itself.
			 */
			bool Take(const FSvgName& Name, const float Level)
			{
				if (Name.Count < 2 || Level <= 0.0f || Level >= 1.0f)
				{
					return false;
				}

				FFade* const Same = Fades.FindByPredicate([&Name](const FFade& Fade) {
					return Fade.First == Name.First && Fade.Count == Name.Count;
				});

				if (Same)
				{
					Same->Level *= Level;
					bDoesLayer = true;

					return true;
				}

				const TArrayView<int32> Within = MakeArrayView(Around).Mid(Name.First, Name.Count);

				const bool bIsTooDeep = Algo::AnyOf(Within, [](const int32 Count) {
					return Count >= StageDrawingGroupDepth;
				});

				if (bIsTooDeep)
				{
					return false;
				}

				for (int32& Count : Within)
				{
					++Count;
				}

				Fades.Add({.First = Name.First, .Count = Name.Count, .Level = Level});
				bDoesLayer = true;

				return true;
			}

			/**
			 * Adds them as the shaders read them, each before those within it, and tells the parts of a look which is
			 * the innermost round each. Gives the place of the first, none where the SVG's own are all there are.
			 */
			int32 AddTo(TArray<FStageDrawingGroup>& Groups, const TArrayView<FStageDrawingChange> Changes)
			{
				if (!bDoesLayer)
				{
					return INDEX_NONE;
				}

				Fades.Sort([](const FFade& One, const FFade& Other) {
					return One.First == Other.First ? One.Count > Other.Count : One.First < Other.First;
				});
				const int32 First = Groups.Num();
				int32 Round = INDEX_NONE;

				for (int32 Index = 0; Index < Fades.Num(); ++Index)
				{
					const FFade& Fade = Fades[Index];

					while (Round != INDEX_NONE && Fades[Round].First + Fades[Round].Count <= Fade.First)
					{
						Round = Groups[First + Round].Parent;
					}

					Groups.Add({.Opacity = Fade.Opacity, .Parent = Round, .Depth = Round == INDEX_NONE ? 0 : Groups[First + Round].Depth + 1, .Level = Fade.Level});
					Round = Index;

					for (FStageDrawingChange& Change : Changes.Mid(Fade.First, Fade.Count))
					{
						Change.Group = Index;
					}
				}

				return First;
			}

		private:
			/**
			 * What fades.
			 */
			TArray<FFade> Fades;

			/**
			 * How many of them are round each part.
			 */
			TArray<int32> Around;

			/**
			 * Whether the layer fades any.
			 */
			bool bDoesLayer = false;
		};

		/**
		 * Where a look finds what the layer changes.
		 */
		struct FPlaces
		{
			/**
			 * The change of the first part, none where the layer changes no part.
			 */
			int32 Change = INDEX_NONE;

			/**
			 * The first of what fades as one, none where the SVG's own groups are all there are.
			 */
			int32 Fade = INDEX_NONE;
		};

		/**
		 * Adds what a layer changes on each part of a drawing at one moment, and gives where it stands.
		 */
		FPlaces AddChanges(FScreenLayerDrawing& Drawn, const TConstArrayView<FChanged> Changed, const TConstArrayView<FScreenDrawingElement> Elements, const FSvgDrawing& Drawing)
		{
			TArray<FStageDrawingChange>& Changes = Drawn.Changes;
			const int32 First = Changes.Num();
			FFades Fades(Drawing);

			for (const FStageDrawingPart& Part : Drawing.Parts)
			{
				Changes.Add({.Level = 1.0f, .Draw = -1.0f, .Group = Part.Group});
			}

			// An element stands before those within it, so the innermost has the last word.
			for (const auto& [Name, Place] : Changed)
			{
				const FScreenDrawingElement& Element = Elements[Place];
				const float Level = static_cast<float>(Element.Level);
				const float Each = Fades.Take(*Name, Level) ? 1.0f : Level;

				for (int32 Part = Name->First; Part < Name->First + Name->Count; ++Part)
				{
					FStageDrawingChange& Change = Changes[First + Part];
					Change.Level *= Each;
					Change.Draw = Element.Draw.IsSet() ? static_cast<float>(*Element.Draw) : Change.Draw;

					if (Element.Color)
					{
						Change.Colour = {.x = Element.Color->R, .y = Element.Color->G, .z = Element.Color->B, .w = 1.0f};
					}
				}
			}

			return {.Change = First, .Fade = Fades.AddTo(Drawn.Fades, MakeArrayView(Changes).Mid(First))};
		}

		/**
		 * A look in the shaders' words, with the places of what the layer changes in it.
		 */
		FStageDrawingLook LookOf(const FScreenDrawingLook& Look, const FScreenLayerPlace& Place, const FSvgDrawing& Drawing, const FPlaces& Changes)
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
				.FirstChange = Changes.Change,
				.Position = float2(Place.Position.X, Place.Position.Y),
				.Size = float2(Place.Scale * Place.Stretch, Place.Scale),
				.Rotation = static_cast<float>(FMath::DegreesToRadians(Place.Rotation)),
				.FirstGroup = Changes.Fade};
		}
	}

	void Take(FScreenLayerDrawing& Drawn, const FScreenLayer& Layer)
	{
		check(Layer.Drawing.IsValid());
		const FSvgDrawing& Drawing = *Layer.Drawing;
		const TArray<FChanged> Changed = ChangedOf(Layer.DrawingLook.Elements, Drawing);
		TConstArrayView<FScreenDrawingElement> Added;
		FPlaces Places;
		Drawn.Drawing = Layer.Drawing;

		/**
		 * Adds a look, with changes of its own where its elements are not as in the one before.
		 */
		const auto Add = [&Drawn, &Layer, &Drawing, &Changed, &Added, &Places](const FScreenDrawingLook& Look, const FScreenLayerPlace& Place) {
			// Every moment has the layer's elements, in one order.
			check(Look.Elements.Num() == Layer.DrawingLook.Elements.Num());
			const bool bIsAsBefore = !Drawn.Looks.IsEmpty() && Look.Elements == Added;

			if (!Changed.IsEmpty() && !bIsAsBefore)
			{
				Places = AddChanges(Drawn, Changed, Look.Elements, Drawing);
				Added = Look.Elements;
			}

			Drawn.Looks.Add(LookOf(Look, Place, Drawing, Places));
		};

		Add(Layer.DrawingLook, {.Position = Layer.Position, .Scale = Layer.Scale, .Stretch = Layer.Stretch, .Rotation = Layer.Rotation});

		for (const FScreenDrawingMoment& Before : Layer.DrawingBefore)
		{
			Add(Before.Look, Before.Place);
		}

		Drawn.Looks[0].EarlierCount = Layer.DrawingBefore.Num();
	}
}
