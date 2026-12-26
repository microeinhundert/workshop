#include "Stage/ScreenStackCost.h"

#include "Stage/ScreenDefaults.h"

namespace Perihelion::ScreenStackCost
{
	namespace
	{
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
		 * How many pictures a layer with some effects draws. Of two echoes the later is drawn.
		 */
		int32 PicturesWith(const TConstArrayView<FPerihelionScreenEffect> Effects)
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
	}

	int32 PicturesOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const TConstArrayView<FPerihelionScreenOverride> Overrides)
	{
		int32 Pictures = 0;

		for (const FPerihelionScreenLayer& Layer : Stack)
		{
			const FPerihelionScreenOverride* const Override = Overrides.FindByPredicate([&Layer](const FPerihelionScreenOverride& Other) {
				return Other.Name.Equals(Layer.Name, ESearchCase::IgnoreCase);
			});

			// An override's effects take the place of all the layer's, and one that lists none leaves them.
			Pictures += PicturesWith(Override && !Override->Effects.IsEmpty() ? Override->Effects : Layer.Effects);
		}

		return Pictures;
	}
}
