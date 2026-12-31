#include "Stage/ScreenStackRules.h"

#include "Algo/Transform.h"

#include "Stage/CommandRanges.h"
#include "Stage/ScreenEffectFields.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenMasks.h"

namespace Perihelion::ScreenStackRules
{
	namespace
	{
		using CommandRanges::FRange;

		/**
		 * Why a layer or an override may not have so many colours or effects.
		 */
		TOptional<FRefusal> RefusalOfLists(const FPerihelionScreenLayerParameters& Parameters, const FString& Path)
		{
			if (const int32 Stops = Parameters.Palette.Num(); Stops > ScreenLimits::MostStops)
			{
				return Refused(Path + TEXT(".Palette"), FString::Printf(TEXT(" lists %d colours; a palette has %d at most."), Stops, ScreenLimits::MostStops));
			}

			if (const int32 Effects = Parameters.Effects.Num(); Effects > ScreenLimits::MostEffects)
			{
				return Refused(Path + TEXT(".Effects"), FString::Printf(TEXT(" lists %d effects; a layer has %d at most."), Effects, ScreenLimits::MostEffects));
			}

			return {};
		}

		/**
		 * Why the elements a layer or an override changes may not be taken: there are too many, or one comes twice.
		 */
		TOptional<FRefusal> RefusalOfElements(const TConstArrayView<FPerihelionScreenDrawingElement> Elements, const FString& Path)
		{
			if (Elements.Num() > ScreenLimits::MostElements)
			{
				return Refused(Path + TEXT(".Elements"), FString::Printf(TEXT(" lists %d elements; a layer changes %d at most."), Elements.Num(), ScreenLimits::MostElements));
			}

			for (int32 Element = 0; Element < Elements.Num(); ++Element)
			{
				const FString& Id = Elements[Element].Id;

				// An SVG's ids differ in their capitals too.
				if (Elements.Left(Element).ContainsByPredicate([&Id](const FPerihelionScreenDrawingElement& Other) {
					return Other.Id.Equals(Id, ESearchCase::CaseSensitive);
				}))
				{
					return Refused(FString::Printf(TEXT("%s.Elements[%d].Id"), *Path, Element), FString::Printf(TEXT(" is %s, which an entry before it has."), *Id));
				}
			}

			return {};
		}

		/**
		 * Why some layers or overrides may not stand in one list, by its field: two of them have one name.
		 */
		template <typename NamedType> TOptional<FRefusal> RefusalOfTwins(const TConstArrayView<NamedType> Entries, const TCHAR* const List, const FString& EntryPath)
		{
			TSet<FString> Known;

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				bool bIsKnown = false;
				// A set of strings compares them without regard to case, as the desk compares names.
				Known.Add(Entries[Entry].Name, &bIsKnown);

				if (bIsKnown)
				{
					return Refused(FString::Printf(TEXT("%s.%s[%d].Name"), *EntryPath, List, Entry), FString::Printf(TEXT(" is %s, which an entry before it has."), *Entries[Entry].Name));
				}
			}

			return {};
		}

		/**
		 * Why a number of an effect lies outside what the effect's kind takes.
		 */
		TOptional<FRefusal> RefusalOfReach(const double Number, const FString& Path, const FRange& Range, const FString& Kind)
		{
			if (Number >= Range.Lowest && Number <= Range.Highest)
			{
				return {};
			}

			return Refused(Path, FString::Printf(TEXT(" is %.10g, outside %.10g to %.10g of the effect %s."), Number, Range.Lowest, Range.Highest, *Kind));
		}

		/**
		 * Why the steps of a phaser or a swing of an effect's channel lie outside what the effect's kind takes.
		 */
		template <typename PhaserType> TOptional<FRefusal> RefusalOfSteps(const PhaserType& Phaser, const FString& Path, const FRange& Range, const FString& Kind)
		{
			for (int32 Step = 0; Step < Phaser.Steps.Num(); ++Step)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfReach(Phaser.Steps[Step].Value, FString::Printf(TEXT("%s.Steps[%d].Value"), *Path, Step), Range, Kind))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why a channel of an effect may not be taken: the effect's kind does not
		 * read it, or a value or a step of it lies outside the kind's range.
		 */
		template <typename ChannelType> TOptional<FRefusal> RefusalOfChannel(const ChannelType& Channel, const TOptional<FRange>& Range, const FString& Path, const FString& Kind)
		{
			if (Channel == ChannelType())
			{
				return {};
			}

			if (!Range)
			{
				return Refused(Path, FString::Printf(TEXT(" is not read by the effect %s."), *Kind));
			}

			for (int32 Value = 0; Value < Channel.Values.Num(); ++Value)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfReach(Channel.Values[Value], FString::Printf(TEXT("%s.Values[%d]"), *Path, Value), *Range, Kind))
				{
					return Refusal;
				}
			}

			TOptional<FRefusal> Refusal = RefusalOfSteps(Channel.Phaser, Path + TEXT(".Phaser"), *Range, Kind);

			if constexpr (requires { Channel.Swing; })
			{
				// A swing moves the value by the whole range at most either way.
				const double Span = Range->Highest - Range->Lowest;
				Refusal = Refusal ? Refusal : RefusalOfSteps(Channel.Swing, Path + TEXT(".Swing"), {-Span, Span}, Kind);
			}

			return Refusal;
		}

		/**
		 * The effects a mask takes, as a sentence lists them.
		 */
		FString EffectsOfMasks()
		{
			const UEnum* const Kinds = StaticEnum<EPerihelionScreenEffectKind>();
			TArray<FString> Names;
			Algo::Transform(ScreenMasks::Effects, Names, [Kinds](const EPerihelionScreenEffectKind Kind) {
				return Kinds->GetNameStringByValue(static_cast<int64>(Kind));
			});
			const FString Last = Names.Pop();

			return FString::Join(Names, TEXT(", ")) + TEXT(" and ") + Last;
		}
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenLayer& Layer, const FString& Generator, const FString& Path)
	{
		if (Layer.Name.IsEmpty())
		{
			return Refused(Path, TEXT(" gives no Name."));
		}

		if (Generator.IsEmpty())
		{
			return Refused(Path, TEXT(" gives no Generator to draw it."));
		}

		if (TOptional<FRefusal> Refusal = RefusalOfLists(Layer, Path))
		{
			return Refusal;
		}

		const bool bIsDrawing = Layer.Generator == EPerihelionScreenGenerator::Drawing;

		if (bIsDrawing && Layer.Drawing.IsEmpty())
		{
			return Refused(Path, TEXT(" gives no Drawing to show: it names one that SetScreenDrawings stored."));
		}

		if (!bIsDrawing && !Layer.Drawing.IsEmpty())
		{
			return Refused(Path + TEXT(".Drawing"), FString::Printf(TEXT(" is not read by the generator %s; a layer shows a drawing with the generator Drawing."), *Generator));
		}

		if (Layer.Mask.Drawing.IsEmpty() && Layer.Mask != FPerihelionScreenMask())
		{
			return Refused(Path + TEXT(".Mask"), TEXT(" gives no Drawing to mask with: it names one that SetScreenDrawings stored."));
		}

		return RefusalOfElements(Layer.Elements, Path);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenOverride& Override, const FString& Path)
	{
		if (Override.Name.IsEmpty())
		{
			return Refused(Path, TEXT(" gives no Name."));
		}

		const TOptional<FRefusal> Refusal = RefusalOfLists(Override, Path);

		return Refusal ? Refusal : RefusalOfElements(Override.Elements, Path);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenEffect& Effect, const bool bHasKind, const FString& Path)
	{
		if (!bHasKind)
		{
			return Refused(Path, TEXT(" gives no Kind."));
		}

		const FString Kind = StaticEnum<EPerihelionScreenEffectKind>()->GetNameStringByValue(static_cast<int64>(Effect.Kind));
		const FScreenEffectFields& Read = FScreenEffectFields::Of(static_cast<EScreenEffect>(Effect.Kind));
		TOptional<FRefusal> Refusal = RefusalOfChannel(Effect.Amount, Read.Amount, Path + TEXT(".Amount"), Kind);
		Refusal = Refusal ? Refusal : RefusalOfChannel(Effect.Angle, Read.Angle, Path + TEXT(".Angle"), Kind);
		Refusal = Refusal ? Refusal : RefusalOfChannel(Effect.Size, Read.Size, Path + TEXT(".Size"), Kind);
		Refusal = Refusal ? Refusal : RefusalOfChannel(Effect.Count, Read.Count, Path + TEXT(".Count"), Kind);

		if (Refusal)
		{
			return Refusal;
		}

		if (Effect.Seed && !Read.bHasSeed)
		{
			return Refused(Path + TEXT(".Seed"), FString::Printf(TEXT(" is not read by the effect %s."), *Kind));
		}

		if (Effect.Beats && !Read.bHasBeats)
		{
			return Refused(Path + TEXT(".Beats"), FString::Printf(TEXT(" is not read by the effect %s."), *Kind));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenMask& Mask, const FString& Path)
	{
		if (Mask.Effects.Num() > ScreenLimits::MostEffects)
		{
			return Refused(Path + TEXT(".Effects"), FString::Printf(TEXT(" lists %d effects; a mask has %d at most."), Mask.Effects.Num(), ScreenLimits::MostEffects));
		}

		for (int32 Effect = 0; Effect < Mask.Effects.Num(); ++Effect)
		{
			const EPerihelionScreenEffectKind Kind = Mask.Effects[Effect].Kind;

			if (!MakeConstArrayView(ScreenMasks::Effects).Contains(Kind))
			{
				return Refused(FString::Printf(TEXT("%s.Effects[%d].Kind"), *Path, Effect),
					FString::Printf(TEXT(" is %s, which works on colours or light, and a mask has neither. It takes %s."), *StaticEnum<EPerihelionScreenEffectKind>()->GetNameStringByValue(static_cast<int64>(Kind)), *EffectsOfMasks()));
			}
		}

		return {};
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenDrawingElement& Element, const FString& Path)
	{
		return Element.Id.IsEmpty() ? Refused(Path, TEXT(" gives no Id of an element.")) : TOptional<FRefusal>();
	}

	TOptional<FRefusal> RefusalOfStack(const TConstArrayView<FPerihelionScreenLayer> Layers, const FString& EntryPath)
	{
		if (Layers.IsEmpty() || Layers.Num() > ScreenLimits::MostLayers)
		{
			return Refused(EntryPath + TEXT(".Layers"), FString::Printf(TEXT(" lists %d layers; a stack has 1 to %d."), Layers.Num(), ScreenLimits::MostLayers));
		}

		return RefusalOfTwins(Layers, TEXT("Layers"), EntryPath);
	}

	TOptional<FRefusal> RefusalOfOverrides(const TConstArrayView<FPerihelionScreenOverride> Overrides, const FString& UsePath)
	{
		if (Overrides.Num() > ScreenLimits::MostOverrides)
		{
			return Refused(UsePath + TEXT(".Overrides"), FString::Printf(TEXT(" lists %d overrides; a use has %d at most."), Overrides.Num(), ScreenLimits::MostOverrides));
		}

		return RefusalOfTwins(Overrides, TEXT("Overrides"), UsePath);
	}
}
