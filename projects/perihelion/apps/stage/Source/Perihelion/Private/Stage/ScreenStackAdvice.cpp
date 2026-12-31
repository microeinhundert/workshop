#include "Stage/ScreenStackAdvice.h"

#include "Algo/Accumulate.h"

#include "Stage/ScreenEffects.h"
#include "Stage/ScreenMasks.h"
#include "Stage/ScreenStackCost.h"

namespace Perihelion::ScreenStackAdvice
{
	namespace
	{
		/**
		 * What a layer and an override both have.
		 */
		using FParameters = FPerihelionScreenLayerParameters;

		/**
		 * What is taken out of a layer, and of the override over it.
		 */
		using FChange = TFunctionRef<void(FParameters&)>;

		/**
		 * What no drawing is named, since a name begins with a letter: a mask with it costs as little as one can.
		 */
		constexpr const TCHAR* NoDrawing = TEXT("-");

		/**
		 * Things to choose from, as a sentence lists them.
		 */
		FString OneOf(TArray<FString> Things)
		{
			const FString Last = Things.Pop();

			return Things.IsEmpty() ? Last : FString::Join(Things, TEXT(", ")) + TEXT(" or ") + Last;
		}

		/**
		 * A stack in a use, and what it would draw with something else in place of what it has.
		 */
		class FStack
		{
		public:
			/**
			 * The stack as it is.
			 */
			FStack(const TConstArrayView<FPerihelionScreenLayer> InLayers, const FPerihelionScreenUse& InUse, const FScreenDrawings& InDrawings) : Layers(InLayers), Use(InUse), Drawings(InDrawings), Pictures(PicturesOf(InLayers, InUse))
			{
			}

			/**
			 * Whether it draws less in another use.
			 */
			bool DrawsLessIn(const FPerihelionScreenUse& Other) const
			{
				return PicturesOf(Layers, Other) < Pictures;
			}

			/**
			 * Whether it draws less with a change to one of its layers.
			 */
			bool DrawsLessWith(const int32 Layer, const FChange& Change) const
			{
				TArray<FPerihelionScreenLayer> Changed(Layers);
				FPerihelionScreenUse Overriding = Use;
				Change(Changed[Layer]);

				for (FPerihelionScreenOverride& Override : Overriding.Overrides)
				{
					if (Override.Name.Equals(Changed[Layer].Name, ESearchCase::IgnoreCase))
					{
						Change(Override);
					}
				}

				return PicturesOf(Changed, Overriding) < Pictures;
			}

		private:
			/**
			 * How many pictures a texel of some layers draws in a use.
			 */
			int32 PicturesOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Other) const
			{
				return Algo::Accumulate(ScreenStackCost::PicturesOf(Stack, Other, Drawings), 0);
			}

			/**
			 * Its layers.
			 */
			TConstArrayView<FPerihelionScreenLayer> Layers;

			/**
			 * The use.
			 */
			const FPerihelionScreenUse& Use;

			/**
			 * The drawings its layers name.
			 */
			const FScreenDrawings& Drawings;

			/**
			 * How many pictures a texel of it draws.
			 */
			int32 Pictures;
		};

		/**
		 * The effects to take out of a layer, by their names.
		 */
		TArray<FString> EffectsOf(const FStack& Stack, const int32 Layer)
		{
			TArray<FString> Ways;

			/**
			 * Whether it draws less without the effects of some kinds.
			 */
			const auto IsLessWithout = [&Stack, Layer](const TConstArrayView<EPerihelionScreenEffectKind> Kinds) {
				return Stack.DrawsLessWith(Layer, [Kinds](FParameters& Parameters) {
					Parameters.Effects.RemoveAll([Kinds](const FPerihelionScreenEffect& Effect) {
						return Kinds.Contains(Effect.Kind);
					});
				});
			};

			const UEnum& Kinds = *StaticEnum<EPerihelionScreenEffectKind>();
			TArray<EPerihelionScreenEffectKind> Parting;
			TArray<FString> PartingNames;
			bool bDoesOneCount = false;

			for (int32 Place = 0; Place < Kinds.NumEnums() - 1; ++Place)
			{
				const EPerihelionScreenEffectKind Kind = static_cast<EPerihelionScreenEffectKind>(Kinds.GetValueByIndex(Place));
				const FString Name = TEXT("the ") + Kinds.GetNameStringByIndex(Place);
				const bool bParts = FScreenEffectKind::Of(static_cast<EScreenEffect>(Kind)).Cost.Parts > 1;
				const bool bIsLess = IsLessWithout({Kind});

				if (bIsLess)
				{
					Ways.Add(Name);
				}

				if (bParts)
				{
					// The sentence names the last of the enum first: "the Split and the Glitch".
					Parting.Insert(Kind, 0);
					PartingNames.Insert(Name, 0);
					bDoesOneCount |= bIsLess;
				}
			}

			// Each parts the colours that the others part as well,
			// so where a layer has several only all together count.
			if (!bDoesOneCount && IsLessWithout(Parting))
			{
				Ways.Add(FString::Join(PartingNames, TEXT(" and ")));
			}

			return Ways;
		}

		/**
		 * What to take out of a layer, by the names of its fields.
		 */
		TArray<FString> WaysOf(const FStack& Stack, const int32 Layer)
		{
			TArray<FString> Ways = EffectsOf(Stack, Layer);

			/**
			 * Adds a way where the layer draws less with the change it makes.
			 */
			const auto Add = [&Stack, Layer, &Ways](const TCHAR* const Way, const FChange& Change) {
				if (Stack.DrawsLessWith(Layer, Change))
				{
					Ways.Add(Way);
				}
			};

			/**
			 * A change that leaves a field out.
			 */
			const auto Without = [](const auto Field) {
				return [Field](FParameters& Parameters) {
					Parameters.*Field = {};
				};
			};

			Add(TEXT("the Glow"), Without(&FParameters::Glow));
			Add(TEXT("the Outline"), Without(&FParameters::Outline));
			Add(TEXT("the Scale"), Without(&FParameters::Scale));
			Add(TEXT("the Stretch"), Without(&FParameters::Stretch));
			Add(TEXT("the RepeatAcross"), Without(&FParameters::RepeatAcross));
			Add(TEXT("the RepeatUp"), Without(&FParameters::RepeatUp));
			Add(TEXT("the Level of the elements"), [](FParameters& Parameters) {
				for (FPerihelionScreenDrawingElement& Element : Parameters.Elements)
				{
					Element.Level = {};
				}
			});
			Add(TEXT("the Mask"), Without(&FParameters::Mask));

			for (const EPerihelionScreenEffectKind Kind : ScreenMasks::Effects())
			{
				Add(*FString::Printf(TEXT("the %s of the Mask"), *StaticEnum<EPerihelionScreenEffectKind>()->GetNameStringByValue(static_cast<int64>(Kind))), [Kind](FParameters& Parameters) {
					Parameters.Mask.Effects.RemoveAll([Kind](const FPerihelionScreenEffect& Effect) {
						return Effect.Kind == Kind;
					});
				});
			}

			Add(TEXT("the Outline of the Mask"), [](FParameters& Parameters) {
				Parameters.Mask.Outline = {};
			});

			return Ways;
		}
	}

	FString WaysToLess(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings)
	{
		const FStack Whole(Stack, Use, Drawings);
		TArray<FString> Taken;
		TArray<FString> Drawn;

		for (int32 Layer = 0; Layer < Stack.Num(); ++Layer)
		{
			if (TArray<FString> Ways = WaysOf(Whole, Layer); !Ways.IsEmpty())
			{
				Taken.Add(OneOf(MoveTemp(Ways)) + TEXT(" of ") + Stack[Layer].Name);
			}

			if (Whole.DrawsLessWith(Layer, [](FParameters& Parameters) {
				Parameters.Drawing.Reset();
			}))
			{
				Drawn.Add(Stack[Layer].Name);
			}

			if (Whole.DrawsLessWith(Layer, [](FParameters& Parameters) {
				Parameters.Mask.Drawing = Parameters.Mask.Drawing.IsEmpty() ? FString() : FString(NoDrawing);
			}))
			{
				Drawn.Add(TEXT("the Mask of ") + Stack[Layer].Name);
			}
		}

		// A stack has at least one layer.
		if (Stack.Num() > 1)
		{
			Taken.Add(TEXT("a layer"));
		}

		TArray<FString> Ways;

		if (!Taken.IsEmpty())
		{
			Ways.Add(TEXT("take out ") + OneOf(MoveTemp(Taken)));
		}

		FPerihelionScreenUse OnCanvas = Use;
		OnCanvas.Frame = EPerihelionScreenFrame::Canvas;

		if (Whole.DrawsLessIn(OnCanvas))
		{
			Ways.Add(TEXT("lay the use out on the Canvas"));
		}

		if (!Drawn.IsEmpty())
		{
			Ways.Add(FString::Printf(TEXT("have %s show a simpler drawing"), *OneOf(MoveTemp(Drawn))));
		}

		const FString Advice = FString::Join(Ways, TEXT(", or "));

		return Advice.Left(1).ToUpper() + Advice.Mid(1) + TEXT(".");
	}
}
