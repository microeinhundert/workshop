#include "Stage/HeldScreenLayer.h"

#include "Algo/AnyOf.h"

#include "Stage/CarriedCycle.h"
#include "Stage/NumberChannel.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffects.h"
#include "Stage/ScreenMasks.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What a command sets a layer to.
		 */
		using FAsked = FPerihelionScreenLayerParameters;

		/**
		 * What a channel is to its layer.
		 */
		enum class ERole : uint8
		{
			/**
			 * One that every picture of an echo has as it is now.
			 */
			Other,

			/**
			 * How far ahead the layer is in its cycle, which its mask shares.
			 */
			Phase,

			/**
			 * Where the layer is, which a picture of an echo has as it was at its own moment.
			 */
			Place,

			/**
			 * How it shows its drawing, which such a picture has as it was too.
			 */
			Look,

			/**
			 * That of these which says how long the lit part of the drawing's lines is.
			 */
			Trace,
		};

		/**
		 * A channel of numbers of a layer.
		 */
		using FChannel = TNumberChannel<FAsked, FScreenLayer, ERole>;

		/**
		 * The channel of a field of the parameters and of the layer's, which the members in `Way` lead to in turn.
		 */
		template <ERole Role, FPerihelionNumbers FAsked::* Asked, auto... Way> constexpr FChannel ChannelOf(const TCHAR* const Path)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FAsked& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FScreenLayer& Layer) -> double& {
				return (Layer.*....*Way);
			},
				.Role = Role,
			};
		}

		/**
		 * The channels of numbers.
		 */
		constexpr FChannel Channels[] = {
			ChannelOf<ERole::Other, &FAsked::PaletteShift, &FScreenLayer::PaletteShift>(TEXT("PaletteShift")),
			ChannelOf<ERole::Phase, &FAsked::Phase, &FScreenLayer::Cycle, &FScreenLayerCycle::Phase>(TEXT("Phase")),
			ChannelOf<ERole::Other, &FAsked::Density, &FScreenLayer::Density>(TEXT("Density")),
			ChannelOf<ERole::Other, &FAsked::Width, &FScreenLayer::Width>(TEXT("Width")),
			ChannelOf<ERole::Other, &FAsked::Softness, &FScreenLayer::Softness>(TEXT("Softness")),
			ChannelOf<ERole::Other, &FAsked::Glow, &FScreenLayer::Glow>(TEXT("Glow")),
			ChannelOf<ERole::Other, &FAsked::Distortion, &FScreenLayer::Distortion>(TEXT("Distortion")),
			ChannelOf<ERole::Other, &FAsked::First, &FScreenLayer::First>(TEXT("First")),
			ChannelOf<ERole::Other, &FAsked::Second, &FScreenLayer::Second>(TEXT("Second")),
			ChannelOf<ERole::Other, &FAsked::Contrast, &FScreenLayer::Contrast>(TEXT("Contrast")),
			ChannelOf<ERole::Place, &FAsked::PositionAcross, &FScreenLayer::Place, &FScreenLayerPlace::Position, &FVector2D::X>(TEXT("PositionAcross")),
			ChannelOf<ERole::Place, &FAsked::PositionUp, &FScreenLayer::Place, &FScreenLayerPlace::Position, &FVector2D::Y>(TEXT("PositionUp")),
			ChannelOf<ERole::Place, &FAsked::Scale, &FScreenLayer::Place, &FScreenLayerPlace::Scale>(TEXT("Scale")),
			ChannelOf<ERole::Place, &FAsked::Stretch, &FScreenLayer::Place, &FScreenLayerPlace::Stretch>(TEXT("Stretch")),
			ChannelOf<ERole::Place, &FAsked::Rotation, &FScreenLayer::Place, &FScreenLayerPlace::Rotation>(TEXT("Rotation")),
			ChannelOf<ERole::Other, &FAsked::Level, &FScreenLayer::Level>(TEXT("Level")),
			ChannelOf<ERole::Look, &FAsked::Draw, &FScreenLayer::DrawingLook, &FScreenDrawingLook::Draw>(TEXT("Draw")),
			ChannelOf<ERole::Trace, &FAsked::Trace, &FScreenLayer::DrawingLook, &FScreenDrawingLook::Trace>(TEXT("Trace")),
			ChannelOf<ERole::Look, &FAsked::Outline, &FScreenLayer::DrawingLook, &FScreenDrawingLook::Outline>(TEXT("Outline")),
			ChannelOf<ERole::Look, &FAsked::Fill, &FScreenLayer::DrawingLook, &FScreenDrawingLook::Fill>(TEXT("Fill")),
			ChannelOf<ERole::Look, &FAsked::Reveal, &FScreenLayer::DrawingLook, &FScreenDrawingLook::Reveal>(TEXT("Reveal")),
			ChannelOf<ERole::Look, &FAsked::RevealAngle, &FScreenLayer::DrawingLook, &FScreenDrawingLook::RevealAngle>(TEXT("RevealAngle")),
		};

		/**
		 * The place among them of the layer's phase.
		 */
		constexpr int32 PhasePlace = PlaceOf<Channels, ERole::Phase>();

		/**
		 * The place among them of the trace of its drawing's lines.
		 */
		constexpr int32 TracePlace = PlaceOf<Channels, ERole::Trace>();

		/**
		 * The places of those among them that a picture of an echo has as they were at its own moment.
		 */
		constexpr auto EarlierPlaces = PlacesOf<Channels, ERole::Place, ERole::Look, ERole::Trace>();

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

	FHeldScreenLayer::FHeldScreenLayer(const EScreenGenerator Generator) : Plain(ScreenDefaults::LayerOf(Generator))
	{
	}

	FHeldScreenLayer::FHeldScreenLayer(const FPerihelionScreenLayer& Layer, const TConstArrayView<FPerihelionScreenOverride> Overrides) : FHeldScreenLayer(static_cast<EScreenGenerator>(Layer.Generator))
	{
		FHeldScreenLayer Masking(EScreenGenerator::Drawing);

		/**
		 * Lays parameters over what is held, and those of their mask over the mask's.
		 */
		const auto Take = [this, &Masking](const FPerihelionScreenLayerParameters& Asked) {
			Hold(Asked);
			Masking.Hold(ScreenMasks::AsLayer(Asked.Mask));
			Plain.bIsMaskInverted = Asked.Mask.bIsInverted.Get(Plain.bIsMaskInverted);
		};

		Plain.Name = Layer.Name;
		Take(Layer);

		for (const FPerihelionScreenOverride& Override : Overrides)
		{
			if (Override.Name.Equals(Layer.Name, ESearchCase::IgnoreCase))
			{
				Take(Override);
			}
		}

		TakeMask(MoveTemp(Masking));
	}

	void FHeldScreenLayer::TakeMask(FHeldScreenLayer&& Masking)
	{
		// An override may change a mask the layer does not have.
		if (Masking.Drawing.IsEmpty())
		{
			return;
		}

		Masking.Plain.Cycle = Plain.Cycle;
		Masking.Numbers[PhasePlace] = Numbers[PhasePlace];
		Mask.Add(MoveTemp(Masking));
	}

	void FHeldScreenLayer::Hold(const FPerihelionScreenLayerParameters& Asked)
	{
		static_assert(UE_ARRAY_COUNT(Channels) == NumberCount && UE_ARRAY_COUNT(CountChannels) == CountCount, "Every channel has a place.");
		FScreenLayerCycle& Cycle = Plain.Cycle;
		Cycle.Beats = Asked.Beats.Get(Cycle.Beats);
		Cycle.Direction = Asked.Direction ? static_cast<EScreenDirection>(*Asked.Direction) : Cycle.Direction;
		Cycle.Curve = Asked.Curve ? static_cast<EScreenCurve>(*Asked.Curve) : Cycle.Curve;
		Plain.Seed = Asked.Seed.Get(Plain.Seed);
		Plain.bIsMirroredAcross = Asked.bIsMirroredAcross.Get(Plain.bIsMirroredAcross);
		Plain.bIsMirroredUp = Asked.bIsMirroredUp.Get(Plain.bIsMirroredUp);
		Plain.Blend = Asked.Blend ? static_cast<EScreenBlend>(*Asked.Blend) : Plain.Blend;

		HoldDrawing(Asked);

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

	void FHeldScreenLayer::HoldDrawing(const FPerihelionScreenLayerParameters& Asked)
	{
		if (Plain.Generator != EScreenGenerator::Drawing)
		{
			return;
		}

		FScreenDrawingLook& Look = Plain.DrawingLook;
		Drawing = Asked.Drawing.IsEmpty() ? Drawing : Asked.Drawing;
		Look.Paint = Asked.Paint ? static_cast<EScreenDrawingPaint>(*Asked.Paint) : Look.Paint;
		Look.DrawOrder = Asked.DrawOrder ? static_cast<EScreenDrawOrder>(*Asked.DrawOrder) : Look.DrawOrder;
		Look.RevealKind = Asked.RevealKind ? static_cast<EScreenReveal>(*Asked.RevealKind) : Look.RevealKind;

		if (!Asked.Elements.IsEmpty())
		{
			Elements.Reset();

			for (const FPerihelionScreenDrawingElement& Element : Asked.Elements)
			{
				Elements.Emplace(Element);
			}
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

		Ahead = CarriedCycle(Same->Ahead, Same->Plain.Cycle.Beats, Plain.Cycle.Beats, Beat);
		CarryEffectsFrom(*Same, Beat);

		for (FHeldScreenLayer& Masking : Mask)
		{
			Masking.Ahead = Ahead;

			if (!Same->Mask.IsEmpty())
			{
				Masking.CarryEffectsFrom(Same->Mask[0], Beat);
			}
		}
	}

	void FHeldScreenLayer::CarryEffectsFrom(const FHeldScreenLayer& Other, const double Beat)
	{
		for (int32 Effect = 0; Effect < FMath::Min(Effects.Num(), Other.Effects.Num()); ++Effect)
		{
			Effects[Effect].CarryOnFrom(Other.Effects[Effect], Beat);
		}
	}

	void FHeldScreenLayer::Harden(const FPerihelionColorPreset& Removed)
	{
		FColorPresets::Harden(Palette, Removed);

		for (FHeldDrawingElement& Element : Elements)
		{
			Element.Harden(Removed);
		}
	}

	bool FHeldScreenLayer::IsRunning() const
	{
		return DoesCycleShow() || Algo::AnyOf(Numbers, &FHeldNumber::IsRunning) || Algo::AnyOf(Counts, &FHeldCount::IsRunning) || Algo::AnyOf(Effects, &FHeldScreenEffect::IsRunning) || Algo::AnyOf(Elements, &FHeldDrawingElement::IsRunning) ||
			   Algo::AnyOf(Mask, &FHeldScreenLayer::IsRunning);
	}

	bool FHeldScreenLayer::DoesCycleShow() const
	{
		// A length that moves counts as moving beside this.
		const bool bIsWhole = Plain.Generator == EScreenGenerator::Drawing && Numbers[TracePlace].Over(Plain.DrawingLook.Trace, {}, Ranges()[TracePlace]) >= 1.0;

		return Plain.Cycle.Beats > 0.0 && !bIsWhole;
	}

	TArray<FScreenDrawingElement> FHeldScreenLayer::ElementsAt(const FDeskMoment& Moment, const double Drawn) const
	{
		TArray<FScreenDrawingElement> Shown;

		for (const FHeldDrawingElement& Element : Elements)
		{
			Shown.Add(Element.At(Moment, Drawn));
		}

		return Shown;
	}

	FScreenDrawingMoment FHeldScreenLayer::DrawingAt(const FDeskMoment& Moment) const
	{
		FScreenLayer Layer;
		Layer.Place = Plain.Place;
		Layer.DrawingLook = Plain.DrawingLook;

		for (const int32 Place : EarlierPlaces)
		{
			double& Field = Channels[Place].FieldIn(Layer);
			Field = Numbers[Place].Over(Field, Moment.Clock, Ranges()[Place]);
		}

		Layer.DrawingLook.Elements = ElementsAt(Moment, Layer.DrawingLook.Draw);

		return {.Place = Layer.Place, .Look = MoveTemp(Layer.DrawingLook)};
	}

	TArray<FScreenDrawingMoment> FHeldScreenLayer::DrawingBefore(const FDeskMoment& Moment, const TConstArrayView<FScreenEffect> EffectsNow) const
	{
		// Of two echoes the later is drawn.
		const int32 Echo = EffectsNow.FindLastByPredicate([](const FScreenEffect& Effect) {
			return FScreenEffectKind::Of(Effect.Kind).Cost.bRepeats;
		});
		const bool bDoesMove = Algo::AnyOf(Elements, &FHeldDrawingElement::IsRunning) || Algo::AnyOf(EarlierPlaces, [this](const int32 Place) {
			return Numbers[Place].IsRunning();
		});

		TArray<FScreenDrawingMoment> Moments;

		for (int32 Before = 1; bDoesMove && Echo != INDEX_NONE && Before < EffectsNow[Echo].Count; ++Before)
		{
			// The colours are today's: what a preset is recoloured to holds for every picture at once.
			Moments.Add(DrawingAt({.Presets = Moment.Presets, .Palette = Moment.Palette, .Clock = {.Beat = Moment.Clock.Beat - Before * EffectsNow[Echo].Size * Plain.Cycle.Beats}}));
		}

		return Moments;
	}

	FScreenLayer FHeldScreenLayer::At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const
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
			Field = Numbers[Place].Over(Field, Moment.Clock, Ranges()[Place]);
		}

		for (int32 Place = 0; Place < CountCount; ++Place)
		{
			int32& Field = Layer.*CountChannels[Place].Field;
			Field = Counts[Place].Over(Field, Moment.Clock);
		}

		Layer.Cycle.Phase += 360.0 * Ahead;

		for (const FHeldScreenEffect& Effect : Effects)
		{
			Layer.Effects.Add(Effect.At(Moment.Clock));
		}

		if (Layer.Generator == EScreenGenerator::Drawing)
		{
			Layer.Drawing = Drawings.Find(Drawing);
			Layer.DrawingLook.Elements = ElementsAt(Moment, Layer.DrawingLook.Draw);
			Layer.DrawingBefore = DrawingBefore(Moment, Layer.Effects);
		}

		for (const FHeldScreenLayer& Masking : Mask)
		{
			Layer.Mask.Add(Masking.At(Moment, ScreenColors, Drawings));
		}

		return Layer;
	}
}
