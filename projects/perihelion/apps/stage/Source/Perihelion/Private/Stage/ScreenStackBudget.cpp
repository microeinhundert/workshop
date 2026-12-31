#include "Stage/ScreenStackBudget.h"

#include "Algo/Accumulate.h"
#include "Algo/AnyOf.h"

#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackAdvice.h"
#include "Stage/ScreenStackCost.h"

namespace Perihelion::ScreenStackBudget
{
	namespace
	{
		/**
		 * Whether a drawing masks a layer in a use.
		 */
		bool IsMasked(const FPerihelionScreenLayer& Layer, const FPerihelionScreenUse& Use)
		{
			return !Layer.Mask.Drawing.IsEmpty() || Algo::AnyOf(Use.Overrides, [&Layer](const FPerihelionScreenOverride& Override) {
				return Override.Name.Equals(Layer.Name, ESearchCase::IgnoreCase) && !Override.Mask.Drawing.IsEmpty();
			});
		}

		/**
		 * What a layer does with drawings in a use, which cost more than the picture any other
		 * layer counts for, as the answer goes on after its name. Empty where it has none.
		 */
		FString DrawingsOf(const FPerihelionScreenLayer& Layer, const FPerihelionScreenUse& Use)
		{
			TArray<FString> Ways;

			if (Layer.Generator == EPerihelionScreenGenerator::Drawing)
			{
				Ways.Add(TEXT("which shows a drawing"));
			}

			if (IsMasked(Layer, Use))
			{
				Ways.Add(TEXT("which a drawing masks"));
			}

			return Ways.IsEmpty() ? FString() : TEXT(", ") + FString::Join(Ways, TEXT(" and "));
		}
	}

	TOptional<FRefusal> RefusalOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings, const FString& Path, const FString& Where)
	{
		const TArray<int32> Each = ScreenStackCost::PicturesOf(Stack, Use, Drawings);
		const int32 Pictures = Algo::Accumulate(Each, 0);

		if (Pictures <= ScreenLimits::MostPictures)
		{
			return {};
		}

		const bool bHasDrawings = Algo::AnyOf(Stack, [&Use](const FPerihelionScreenLayer& Layer) {
			return !DrawingsOf(Layer, Use).IsEmpty();
		});
		FString InLayer;
		FString Reason = TEXT(": one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its light into steps. "
							  "Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo.");

		if (bHasDrawings)
		{
			const int32 Dearest = Each.IndexOfByKey(FMath::Max(Each));
			InLayer = FString::Printf(TEXT(", %d of them in the layer %s%s"), Each[Dearest], *Stack[Dearest].Name, *DrawingsOf(Stack[Dearest], Use));
			Reason = TEXT(". ") + ScreenStackAdvice::WaysToLess(Stack, Use, Drawings);
		}

		return Refused(Path, FString::Printf(TEXT(" draws %d pictures a texel%s%s; a stack draws %d at most%s"), Pictures, *Where, *InLayer, ScreenLimits::MostPictures, *Reason));
	}
}
