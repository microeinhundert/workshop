#include "Stage/ScreenStackCost.h"

#include "Algo/Count.h"
#include "Algo/Transform.h"

#include "Screens/ScreenUses.h"
#include "Stage/NumberChannel.h"
#include "Stage/RigOrder.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffectFields.h"
#include "Stage/Selections.h"
#include "Svg/SvgCost.h"

namespace Perihelion::ScreenStackCost
{
	namespace
	{
		using CommandRanges::FRange;

		/**
		 * The parts a layer is drawn in where its colours are apart, one for each of a screen's colours.
		 */
		constexpr int32 ColorParts = 3;

		/**
		 * The highest number an effect counts to.
		 */
		int32 HighestCountOf(const FPerihelionScreenEffect& Effect)
		{
			if (!Effect.Count.Values.IsEmpty())
			{
				return FMath::Max(Effect.Count.Values);
			}

			int32 Highest = 0;

			for (const FPerihelionCountStep& Step : Effect.Count.Phaser.Steps)
			{
				Highest = FMath::Max(Highest, Step.Value);
			}

			return Highest > 0 ? Highest : ScreenDefaults::EffectOf(static_cast<EScreenEffect>(Effect.Kind)).Count;
		}

		/**
		 * How often a layer with some effects is drawn. Of two echoes the later is drawn.
		 */
		int32 TimesWith(const TConstArrayView<FPerihelionScreenEffect> Effects)
		{
			int32 Echoes = 1;
			int32 Parts = 1;

			for (const FPerihelionScreenEffect& Effect : Effects)
			{
				if (Effect.Kind == EPerihelionScreenEffectKind::Echo)
				{
					Echoes = HighestCountOf(Effect);
				}
				else if (Effect.Kind == EPerihelionScreenEffectKind::Split || Effect.Kind == EPerihelionScreenEffectKind::Glitch)
				{
					Parts = ColorParts;
				}
			}

			return Echoes * Parts;
		}

		/**
		 * The lowest and the highest step of a phaser that has some.
		 */
		FRange ReachOf(const FPerihelionNumberPhaser& Phaser)
		{
			FRange Reach{Phaser.Steps[0].Value, Phaser.Steps[0].Value};

			for (const FPerihelionNumberStep& Step : Phaser.Steps)
			{
				Reach.Lowest = FMath::Min(Reach.Lowest, Step.Value);
				Reach.Highest = FMath::Max(Reach.Highest, Step.Value);
			}

			return Reach;
		}

		/**
		 * What a channel reaches, the later of two commands laid over the earlier as a held number takes them
		 * (`FHeldNumber::Hold`), from what it is where neither sets it and within its range.
		 */
		FRange ReachOf(const TConstArrayView<const FPerihelionNumbers*> Commands, const double Otherwise, const FRange& Range)
		{
			FRange Base{Otherwise, Otherwise};
			FRange Swing{0.0, 0.0};

			for (const FPerihelionNumbers* const Command : Commands)
			{
				const bool bHasPhaser = !Command->Phaser.Steps.IsEmpty();
				const bool bHasSwing = !Command->Swing.Steps.IsEmpty();

				if (!Command->Values.IsEmpty())
				{
					Base = {FMath::Min(Command->Values), FMath::Max(Command->Values)};
				}
				else if (bHasPhaser)
				{
					Base = ReachOf(Command->Phaser);
				}

				if (bHasSwing)
				{
					Swing = ReachOf(Command->Swing);
				}
				else if (!Command->Values.IsEmpty() || bHasPhaser)
				{
					Swing = {0.0, 0.0};
				}
			}

			return {FMath::Clamp(Base.Lowest + Swing.Lowest, Range.Lowest, Range.Highest), FMath::Clamp(Base.Highest + Swing.Highest, Range.Lowest, Range.Highest)};
		}

		/**
		 * The highest whole number a channel reaches.
		 */
		int32 HighestOf(const FPerihelionCounts& Counts)
		{
			int32 Highest = Counts.Values.IsEmpty() ? 1 : FMath::Max(Counts.Values);

			for (const FPerihelionCountStep& Step : Counts.Phaser.Steps)
			{
				Highest = FMath::Max(Highest, Step.Value);
			}

			return Highest;
		}

		/**
		 * A layer of a drawing and the override laid over it.
		 */
		struct FLaid
		{
			/**
			 * The layer.
			 */
			const FPerihelionScreenLayer& Layer;

			/**
			 * The override; none where the use has none for it.
			 */
			const FPerihelionScreenOverride* Override = nullptr;

			/**
			 * What one of their channels reaches, by its field and that field's name.
			 */
			FRange Reach(const FPerihelionNumbers FPerihelionScreenLayerParameters::* const Field, const TCHAR* const Name, const double Otherwise) const
			{
				TArray<const FPerihelionNumbers*, TInlineAllocator<2>> Commands = {&(Layer.*Field)};

				if (Override)
				{
					Commands.Add(&(Override->*Field));
				}

				return ReachOf(Commands, Otherwise, *RangeOfValues(TEXT("SetScreens.Command.Uses[].Layers[]"), Name));
			}

			/**
			 * The highest number one of their counts reaches.
			 */
			int32 Highest(const FPerihelionCounts FPerihelionScreenLayerParameters::* const Field) const
			{
				return HighestOf(Override && (!(Override->*Field).Values.IsEmpty() || !(Override->*Field).Phaser.Steps.IsEmpty()) ? Override->*Field : Layer.*Field);
			}

			/**
			 * The effects drawn: an override's take the place of all the layer's, and one that lists none leaves them.
			 */
			const TArray<FPerihelionScreenEffect>& Effects() const
			{
				return Override && !Override->Effects.IsEmpty() ? Override->Effects : Layer.Effects;
			}

			/**
			 * The elements they change, an override's in place of all the layer's as with the effects.
			 */
			const TArray<FPerihelionScreenDrawingElement>& Elements() const
			{
				return Override && !Override->Elements.IsEmpty() ? Override->Elements : Layer.Elements;
			}

			/**
			 * The name of the drawing.
			 */
			const FString& Drawing() const
			{
				return Override && !Override->Drawing.IsEmpty() ? Override->Drawing : Layer.Drawing;
			}
		};

		/**
		 * An effect as it costs a drawing the most, and whether it can be gone.
		 */
		struct FDearest
		{
			/**
			 * The effect.
			 */
			FScreenEffect Effect;

			/**
			 * Whether its `Wet` reaches 0.
			 */
			bool bCanGo = false;
		};

		/**
		 * That of an effect a command gives.
		 */
		FDearest DearestOf(const FPerihelionScreenEffect& Asked)
		{
			FScreenEffect Effect = ScreenDefaults::EffectOf(static_cast<EScreenEffect>(Asked.Kind));
			const FScreenEffectFields& Fields = FScreenEffectFields::Of(Effect.Kind);
			const FRange Wet = ReachOf({&Asked.Wet}, Effect.Wet, {0.0, 1.0});
			Effect.Wet = Wet.Highest;

			if (Fields.Amount)
			{
				// A twirl bends as much the one way as the other.
				const FRange Amount = ReachOf({&Asked.Amount}, Effect.Amount, *Fields.Amount);
				Effect.Amount = FMath::Max(FMath::Abs(Amount.Lowest), FMath::Abs(Amount.Highest));
			}

			if (Fields.Size)
			{
				// The smaller its waves the more a warp bends, and the larger a block the more a texel shows of it.
				const FRange Size = ReachOf({&Asked.Size}, Effect.Size, *Fields.Size);
				Effect.Size = Effect.Kind == EScreenEffect::Pixelate ? Size.Highest : Size.Lowest;
			}

			return {.Effect = Effect, .bCanGo = Wet.Lowest <= 0.0};
		}

		/**
		 * How many times as high as the picture a drawing is at the least where it stands several times; 1 where it
		 * stands once, since a smaller one then covers fewer texels.
		 */
		double SmallestOf(const FLaid& Laid)
		{
			const int32 Up = Laid.Highest(&FPerihelionScreenLayerParameters::RepeatUp);

			if (Up * Laid.Highest(&FPerihelionScreenLayerParameters::RepeatAcross) <= 1)
			{
				return 1.0;
			}

			const double Scale = Laid.Reach(&FPerihelionScreenLayerParameters::Scale, TEXT("Scale"), 1.0).Lowest;
			const double Stretch = Laid.Reach(&FPerihelionScreenLayerParameters::Stretch, TEXT("Stretch"), 1.0).Lowest;

			return Scale * FMath::Min(Stretch, 1.0) / Up;
		}

		/**
		 * How many elements a layer may come to fade that are drawn by themselves for it.
		 */
		int32 FadesOf(const FSvgDrawing& Drawing, const FLaid& Laid)
		{
			return static_cast<int32>(Algo::CountIf(Laid.Elements(), [&Drawing](const FPerihelionScreenDrawingElement& Element) {
				const FSvgName* const Name = Drawing.Names.FindByPredicate([&Element](const FSvgName& Other) {
					return Other.Id.Equals(Element.Id, ESearchCase::CaseSensitive);
				});

				return Name && Name->bTakesSurface && ReachOf({&Element.Level}, 1.0, {0.0, 1.0}).Lowest < 1.0;
			}));
		}

		/**
		 * How many pictures a texel of a drawing costs in a layer, over the panels that show it.
		 */
		int32 CostOf(const FSvgDrawing& Drawing, const FLaid& Laid, const TConstArrayView<ScreenUses::FGrain> Grains)
		{
			TArray<FDearest> Dearest;
			Algo::Transform(Laid.Effects(), Dearest, &DearestOf);
			const FScreenLayer& Plain = ScreenDefaults::LayerOf(EScreenGenerator::Drawing);
			const double Smallest = SmallestOf(Laid);
			SvgCost::FUse Use{
				.bHasOutline = Laid.Reach(&FPerihelionScreenLayerParameters::Outline, TEXT("Outline"), Plain.DrawingLook.Outline).Highest > 0.0,
				.bHasGlow = Laid.Reach(&FPerihelionScreenLayerParameters::Glow, TEXT("Glow"), Plain.Glow).Highest > 0.0,
				.Fades = FadesOf(Drawing, Laid),
			};
			int32 Most = 0;

			// Blocks hide how the other effects bend it, so where they can go it counts without them as well.
			while (true)
			{
				TArray<FScreenEffect> Effects;
				Algo::Transform(Dearest, Effects, &FDearest::Effect);
				Use.Effects = Effects;
				double Pictures = 0.0;
				double Texels = 0.0;

				for (const ScreenUses::FGrain& Grain : Grains)
				{
					Use.Scale = Smallest / Grain.Coarseness;
					Pictures += static_cast<double>(Grain.Texels) * SvgCost::PicturesAt(Drawing, Use);
					Texels += Grain.Texels;
				}

				Most = FMath::Max(Most, FMath::CeilToInt32(Pictures / Texels));
				const int32 Blocks = Dearest.IndexOfByPredicate([](const FDearest& Each) {
					return Each.Effect.Kind == EScreenEffect::Pixelate;
				});

				if (Blocks == INDEX_NONE || !Dearest[Blocks].bCanGo)
				{
					return Most;
				}

				Dearest.RemoveAt(Blocks);
			}
		}

		/**
		 * How coarse the panels of a use show its picture.
		 */
		TArray<ScreenUses::FGrain> GrainsOf(const FPerihelionScreenUse& Use)
		{
			FScreenUse Laid{.Frame = static_cast<EScreenFrame>(Use.Frame), .Fit = static_cast<EScreenFit>(Use.Fit)};

			for (const FSelectedPlace& Pick : Selections::Of(RigOrder::PanelsOf(Use.Surfaces), Use.Selection))
			{
				Laid.Panels.Add({.Panel = Pick.Id});
				Laid.LaidOn.Add(Pick.Id);
			}

			// A selection that picks no panel is refused for that.
			return Laid.Panels.IsEmpty() ? TArray<ScreenUses::FGrain>{{}} : ScreenUses::GrainsOf(Laid);
		}
	}

	TArray<int32> PicturesOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings)
	{
		TArray<int32> Pictures;
		TArray<ScreenUses::FGrain> Grains;

		for (const FPerihelionScreenLayer& Layer : Stack)
		{
			const FLaid Laid{.Layer = Layer, .Override = Use.Overrides.FindByPredicate([&Layer](const FPerihelionScreenOverride& Other) {
				return Other.Name.Equals(Layer.Name, ESearchCase::IgnoreCase);
			})};
			const FScreenDrawings::FShared Drawing = Layer.Generator == EPerihelionScreenGenerator::Drawing ? Drawings.Find(Laid.Drawing()) : FScreenDrawings::FShared();

			if (Drawing && Grains.IsEmpty())
			{
				Grains = GrainsOf(Use);
			}

			Pictures.Add(TimesWith(Laid.Effects()) * (Drawing ? CostOf(*Drawing, Laid, Grains) : 1));
		}

		return Pictures;
	}
}
