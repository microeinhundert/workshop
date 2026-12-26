#include "Stage/HeldScreenLayer.h"

#include "Algo/AnyOf.h"

#include "Stage/CarriedCycle.h"
#include "Stage/NumberChannel.h"
#include "Stage/ScreenDefaults.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What a command sets a layer to.
		 */
		using FAsked = FPerihelionScreenLayerParameters;

		/**
		 * A channel of numbers of a layer.
		 */
		using FChannel = TNumberChannel<FAsked, FScreenLayer>;

		/**
		 * The channel of a field of the parameters and the layer's of the same name.
		 */
		template <FPerihelionNumbers FAsked::* Asked, double FScreenLayer::* Field> constexpr FChannel ChannelOf(const TCHAR* const Path)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FAsked& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FScreenLayer& Layer) -> double& {
				return Layer.*Field;
			},
			};
		}

		/**
		 * The channel of a field of the parameters and one way of the layer's position.
		 */
		template <FPerihelionNumbers FAsked::* Asked, double FVector2D::* Way> constexpr FChannel PositionOf(const TCHAR* const Path)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FAsked& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FScreenLayer& Layer) -> double& {
				return Layer.Position.*Way;
			},
			};
		}

		/**
		 * The channels of numbers.
		 */
		constexpr FChannel Channels[] = {
			ChannelOf<&FAsked::PaletteShift, &FScreenLayer::PaletteShift>(TEXT("PaletteShift")),
			ChannelOf<&FAsked::Phase, &FScreenLayer::Phase>(TEXT("Phase")),
			ChannelOf<&FAsked::Density, &FScreenLayer::Density>(TEXT("Density")),
			ChannelOf<&FAsked::Width, &FScreenLayer::Width>(TEXT("Width")),
			ChannelOf<&FAsked::Softness, &FScreenLayer::Softness>(TEXT("Softness")),
			ChannelOf<&FAsked::Glow, &FScreenLayer::Glow>(TEXT("Glow")),
			ChannelOf<&FAsked::Distortion, &FScreenLayer::Distortion>(TEXT("Distortion")),
			ChannelOf<&FAsked::First, &FScreenLayer::First>(TEXT("First")),
			ChannelOf<&FAsked::Second, &FScreenLayer::Second>(TEXT("Second")),
			ChannelOf<&FAsked::Contrast, &FScreenLayer::Contrast>(TEXT("Contrast")),
			PositionOf<&FAsked::PositionAcross, &FVector2D::X>(TEXT("PositionAcross")),
			PositionOf<&FAsked::PositionUp, &FVector2D::Y>(TEXT("PositionUp")),
			ChannelOf<&FAsked::Scale, &FScreenLayer::Scale>(TEXT("Scale")),
			ChannelOf<&FAsked::Stretch, &FScreenLayer::Stretch>(TEXT("Stretch")),
			ChannelOf<&FAsked::Rotation, &FScreenLayer::Rotation>(TEXT("Rotation")),
			ChannelOf<&FAsked::Level, &FScreenLayer::Level>(TEXT("Level")),
		};

		/**
		 * The range each is kept in, in the same order.
		 */
		const TArray<TOptional<CommandRanges::FRange>>& Ranges()
		{
			static const TArray<TOptional<CommandRanges::FRange>> Ranges = [] {
				TArray<TOptional<CommandRanges::FRange>> Read;

				for (const FChannel& Channel : Channels)
				{
					Read.Add(RangeOfValues(TEXT("SetScreens.Command.Uses[].Layers[]"), Channel.Path));
				}

				return Read;
			}();

			return Ranges;
		}

		/**
		 * One channel of whole numbers of a layer.
		 */
		struct FCountChannel
		{
			/**
			 * What a command sets it to.
			 */
			FPerihelionCounts FAsked::* Asked = nullptr;

			/**
			 * Its field in the layer.
			 */
			int32 FScreenLayer::* Field = nullptr;
		};

		/**
		 * The channels of whole numbers.
		 */
		constexpr FCountChannel CountChannels[] = {
			{.Asked = &FAsked::Count, .Field = &FScreenLayer::Count},
			{.Asked = &FAsked::Detail, .Field = &FScreenLayer::Detail},
			{.Asked = &FAsked::RepeatAcross, .Field = &FScreenLayer::RepeatAcross},
			{.Asked = &FAsked::RepeatUp, .Field = &FScreenLayer::RepeatUp},
			{.Asked = &FAsked::Segments, .Field = &FScreenLayer::Segments},
		};
	}

	FHeldScreenLayer::FHeldScreenLayer(const FPerihelionScreenLayer& Layer, const TConstArrayView<FPerihelionScreenOverride> Overrides) : Plain(ScreenDefaults::LayerOf(static_cast<EScreenGenerator>(Layer.Generator)))
	{
		Plain.Name = Layer.Name;
		Hold(Layer);

		for (const FPerihelionScreenOverride& Override : Overrides)
		{
			if (Override.Name.Equals(Layer.Name, ESearchCase::IgnoreCase))
			{
				Hold(Override);
			}
		}
	}

	void FHeldScreenLayer::Hold(const FPerihelionScreenLayerParameters& Asked)
	{
		static_assert(UE_ARRAY_COUNT(Channels) == NumberCount && UE_ARRAY_COUNT(CountChannels) == CountCount, "Every channel has a place.");
		Plain.Beats = Asked.Beats.Get(Plain.Beats);
		Plain.Seed = Asked.Seed.Get(Plain.Seed);
		Plain.Direction = Asked.Direction ? static_cast<EScreenDirection>(*Asked.Direction) : Plain.Direction;
		Plain.Curve = Asked.Curve ? static_cast<EScreenCurve>(*Asked.Curve) : Plain.Curve;
		Plain.bIsMirroredAcross = Asked.bIsMirroredAcross.Get(Plain.bIsMirroredAcross);
		Plain.bIsMirroredUp = Asked.bIsMirroredUp.Get(Plain.bIsMirroredUp);
		Plain.Blend = Asked.Blend ? static_cast<EScreenBlend>(*Asked.Blend) : Plain.Blend;

		if (!Asked.Palette.IsEmpty())
		{
			Palette = Asked.Palette;
		}

		if (!Asked.Effects.IsEmpty())
		{
			Effects.Reset();

			for (const FPerihelionScreenEffect& Effect : Asked.Effects)
			{
				Effects.Emplace(Effect);
			}
		}

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			Numbers[Place].Hold(FNumberCommand(*Channels[Place].AskedIn(Asked)), {}, {});
		}

		for (int32 Place = 0; Place < CountCount; ++Place)
		{
			const FPerihelionCounts& Count = Asked.*CountChannels[Place].Asked;
			Counts[Place].Hold(Count, MakeShared<const FPerihelionCountPhaser>(Count.Phaser), {});
		}
	}

	void FHeldScreenLayer::CarryOnFrom(const TConstArrayView<FHeldScreenLayer> Before, const double Beat)
	{
		const FHeldScreenLayer* const Same = Before.FindByPredicate([this](const FHeldScreenLayer& Other) {
			return Other.Plain.Generator == Plain.Generator && Other.Plain.Name.Equals(Plain.Name, ESearchCase::IgnoreCase);
		});

		if (!Same)
		{
			return;
		}

		Ahead = CarriedCycle(Same->Ahead, Same->Plain.Beats, Plain.Beats, Beat);

		for (int32 Effect = 0; Effect < FMath::Min(Effects.Num(), Same->Effects.Num()); ++Effect)
		{
			Effects[Effect].CarryOnFrom(Same->Effects[Effect], Beat);
		}
	}

	void FHeldScreenLayer::Harden(const FPerihelionColorPreset& Removed)
	{
		FColorPresets::Harden(Palette, Removed);
	}

	bool FHeldScreenLayer::IsRunning() const
	{
		return Plain.Beats > 0.0 || Algo::AnyOf(Numbers, &FHeldNumber::IsRunning) || Algo::AnyOf(Counts, &FHeldCount::IsRunning) || Algo::AnyOf(Effects, &FHeldScreenEffect::IsRunning);
	}

	FScreenLayer FHeldScreenLayer::At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors) const
	{
		FScreenLayer Layer = Plain;
		Layer.Palette = Palette.IsEmpty() ? ScreenColors : TArray<FLinearColor>();

		for (const FPerihelionColor& Color : Palette)
		{
			Layer.Palette.Add(Moment.Presets.ColorOf(Color, Moment.Palette));
		}

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			double& Field = Channels[Place].FieldIn(Layer);
			Field = Numbers[Place].Over(Field, Moment.Beat, Ranges()[Place]);
		}

		for (int32 Place = 0; Place < CountCount; ++Place)
		{
			int32& Field = Layer.*CountChannels[Place].Field;
			Field = Counts[Place].Over(Field, Moment.Beat);
		}

		Layer.Phase += 360.0 * Ahead;

		for (const FHeldScreenEffect& Effect : Effects)
		{
			Layer.Effects.Add(Effect.At(Moment.Beat));
		}

		return Layer;
	}
}
