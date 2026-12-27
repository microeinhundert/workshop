#include "Stage/HeldScreenLayer.h"

#include "Algo/AnyOf.h"

#include "Stage/CarriedCycle.h"
#include "Stage/NumberChannel.h"
#include "Stage/ScreenDefaults.h"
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
		 * The channel of a field of the parameters and the one of the same name in how the layer shows its drawing.
		 */
		template <FPerihelionNumbers FAsked::* Asked, double FScreenDrawingLook::* Field> constexpr FChannel LookOf(const TCHAR* const Path)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FAsked& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FScreenLayer& Layer) -> double& {
				return Layer.DrawingLook.*Field;
			},
			};
		}

		/**
		 * The channel in the table below of how far ahead a layer is in its cycle.
		 */
		constexpr int32 PhaseChannel = 1;

		/**
		 * The first of the channels in it that a picture of an echo has as they were at its own moment: where
		 * the layer is and, past its level, how it shows its drawing.
		 */
		constexpr int32 FirstOfDrawing = 10;

		/**
		 * The channel among them of the layer's level, which every picture has as it is now.
		 */
		constexpr int32 LevelChannel = 15;

		/**
		 * The channel in it of how long the lit part of a drawing's lines is.
		 */
		constexpr int32 TraceChannel = 17;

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
			LookOf<&FAsked::Draw, &FScreenDrawingLook::Draw>(TEXT("Draw")),
			LookOf<&FAsked::Trace, &FScreenDrawingLook::Trace>(TEXT("Trace")),
			LookOf<&FAsked::Outline, &FScreenDrawingLook::Outline>(TEXT("Outline")),
			LookOf<&FAsked::Fill, &FScreenDrawingLook::Fill>(TEXT("Fill")),
			LookOf<&FAsked::Reveal, &FScreenDrawingLook::Reveal>(TEXT("Reveal")),
			LookOf<&FAsked::RevealAngle, &FScreenDrawingLook::RevealAngle>(TEXT("RevealAngle")),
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

		Masking.Plain.Beats = Plain.Beats;
		Masking.Plain.Direction = Plain.Direction;
		Masking.Plain.Curve = Plain.Curve;
		Masking.Plain.Phase = Plain.Phase;
		Masking.Numbers[PhaseChannel] = Numbers[PhaseChannel];
		Mask.Add(MoveTemp(Masking));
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

		Ahead = CarriedCycle(Same->Ahead, Same->Plain.Beats, Plain.Beats, Beat);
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
		const bool bIsWhole = Plain.Generator == EScreenGenerator::Drawing && Numbers[TraceChannel].Over(Plain.DrawingLook.Trace, 0.0, Ranges()[TraceChannel]) >= 1.0;

		return Plain.Beats > 0.0 && !bIsWhole;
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
		Layer.Position = Plain.Position;
		Layer.Scale = Plain.Scale;
		Layer.Stretch = Plain.Stretch;
		Layer.Rotation = Plain.Rotation;
		Layer.DrawingLook = Plain.DrawingLook;

		for (int32 Place = FirstOfDrawing; Place < NumberCount; ++Place)
		{
			double& Field = Channels[Place].FieldIn(Layer);
			Field = Numbers[Place].Over(Field, Moment.Beat, Ranges()[Place]);
		}

		Layer.DrawingLook.Elements = ElementsAt(Moment, Layer.DrawingLook.Draw);

		return {.Place = {.Position = Layer.Position, .Scale = Layer.Scale, .Stretch = Layer.Stretch, .Rotation = Layer.Rotation}, .Look = MoveTemp(Layer.DrawingLook)};
	}

	TArray<FScreenDrawingMoment> FHeldScreenLayer::DrawingBefore(const FDeskMoment& Moment, const TConstArrayView<FScreenEffect> EffectsNow) const
	{
		// Of two echoes the later is drawn.
		const int32 Echo = EffectsNow.FindLastByPredicate([](const FScreenEffect& Effect) {
			return Effect.Kind == EScreenEffect::Echo;
		});
		bool bDoesMove = Algo::AnyOf(Elements, &FHeldDrawingElement::IsRunning);

		for (int32 Place = FirstOfDrawing; Place < NumberCount; ++Place)
		{
			bDoesMove |= Place != LevelChannel && Numbers[Place].IsRunning();
		}

		TArray<FScreenDrawingMoment> Moments;

		for (int32 Before = 1; bDoesMove && Echo != INDEX_NONE && Before < EffectsNow[Echo].Count; ++Before)
		{
			// The colours are today's: what a preset is recoloured to holds for every picture at once.
			Moments.Add(DrawingAt({.Presets = Moment.Presets, .Palette = Moment.Palette, .Beat = Moment.Beat - Before * EffectsNow[Echo].Size * Plain.Beats}));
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
