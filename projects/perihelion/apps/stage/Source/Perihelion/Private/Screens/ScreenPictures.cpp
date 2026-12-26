#include "Screens/ScreenPictures.h"

#include "Async/ParallelFor.h"

#include "Backdrop.h"
#include "RigLayout.h"
#include "Score.h"
#include "ScreenAtlas.h"
#include "ScreenContent.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Screens/ScreenPlaces.h"
#include "Screens/ScreenUses.h"
#include "VenueLayout.h"

namespace Perihelion::ScreenPictures
{
	using namespace ScreenText;

	namespace
	{
		/**
		 * The beats of the whole show, after which it begins again.
		 */
		constexpr double LoopBeats = ActCount * Score::BeatsPerAct;

		/**
		 * The luminance of the opening's picture on the mean, a share of full white.
		 */
		constexpr double OpeningLight = 0.12;

		/**
		 * The canvas's unit, metres: half the LED wall's height.
		 */
		constexpr double CanvasUnit = Backdrop::WallHeight / 2.0;

		/**
		 * How many times as wide as high the canvas is: from the outermost wing to the other.
		 */
		constexpr double CanvasAspect = (Backdrop::WingOffset(Backdrop::WingsPerSide - 1) + Backdrop::WingWidth / 2.0) / CanvasUnit;

		/**
		 * The warm amber of the stripes, linear.
		 */
		const FLinearColor AmberStripes(1.7f, 0.614f, 0.0778f);

		/**
		 * The magenta of the stripes, linear.
		 */
		const FLinearColor MagentaStripes(0.38f, 0.0356f, 0.285f);

		/**
		 * How much of white is in a colour's palest at full level.
		 */
		constexpr float Paleness = 0.6f;

		/**
		 * The colours a look runs through from its ground to its hottest light: the screens' second, their first and
		 * that one nearly white. Dimmed light is no longer hot, so the lower the level, the less of white is in it.
		 */
		TArray<FLinearColor> HeatOf(const FScreenState& Screens, const double Level = 1.0)
		{
			return {Screens.Secondary, Screens.Primary, FMath::Lerp(Screens.Primary, FLinearColor::White, Paleness * static_cast<float>(Level))};
		}

		/**
		 * The corona's ragged rim, 6 m from the wall's centre, in streams that fill the wall as far as they reach, 0 to
		 * 1.
		 */
		FScreenLayer Corona(const FScreenState& Screens, const double Level, const double Streams)
		{
			return {.Generator = EScreenGenerator::Corona, .Palette = HeatOf(Screens, Level), .Beats = 8.0, .Detail = 5, .Seed = 13, .Width = 0.6, .Glow = 1.0, .Distortion = 0.5, .First = Streams, .Scale = 1.2};
		}

		/**
		 * The stripes in a colour.
		 */
		FScreenLayer Stripes(const FLinearColor& Color)
		{
			return {.Generator = EScreenGenerator::Stripes, .Palette = {Color}, .Beats = 4.0, .Count = 40, .Density = 0.9, .Width = 0.75, .Softness = 0.5, .Glow = 0.8, .Distortion = 0.15};
		}

		/**
		 * A cue's graphic, which moves through the cue's eight beats.
		 */
		FScreenLayer MotifOf(const FScreenState& Screens)
		{
			const TArray<FLinearColor> Palette = HeatOf(Screens);

			switch (Screens.Motif)
			{
				case EScreenMotif::Wipe:
					return {.Generator = EScreenGenerator::Lines, .Palette = Palette, .Beats = 4.0, .Count = 2, .Density = 1.0, .Width = 0.11, .Softness = 0.4, .Glow = 1.0, .First = 1.0, .Second = 0.15, .Level = Screens.MotifLevel};
				case EScreenMotif::Diamond:
					return {.Generator = EScreenGenerator::Polygon, .Palette = Palette, .Beats = 4.0, .Count = 1, .Width = 0.65, .Softness = 0.4, .Glow = 1.0, .First = 0.2, .Second = 0.0, .Stretch = 2.0, .Level = Screens.MotifLevel};
				case EScreenMotif::Ripple:
					return {.Generator = EScreenGenerator::Rings,
						.Palette = Palette,
						.Beats = 4.0,
						.Direction = EScreenDirection::Alternate,
						.Curve = EScreenCurve::Sine,
						.Count = 3,
						.Width = 0.3,
						.Softness = 0.4,
						.Glow = 1.0,
						.First = 0.1,
						.Level = Screens.MotifLevel};
				case EScreenMotif::Wave:
					return {.Generator = EScreenGenerator::Waveform, .Palette = Palette, .Beats = 4.0, .Count = 3, .Width = 1.0, .Softness = 0.4, .Glow = 1.0, .First = 1.0, .Second = 0.0, .Level = Screens.MotifLevel};
				case EScreenMotif::Diagonals:
					return {.Generator = EScreenGenerator::Lines,
						.Palette = Palette,
						.Beats = 4.0,
						.Count = 4,
						.Density = 1.0,
						.Width = 0.16,
						.Softness = 0.4,
						.Glow = 1.0,
						.First = 0.0,
						.Second = 0.0,
						.Rotation = 22.0,
						.bIsMirroredAcross = true,
						.Level = Screens.MotifLevel};
				case EScreenMotif::Box:
					return {.Generator = EScreenGenerator::Frames, .Palette = Palette, .Beats = 4.0, .Count = 7, .Density = 1.0, .Width = 0.27, .Softness = 0.4, .Glow = 1.0, .First = 0.3, .Second = 0.0, .Level = Screens.MotifLevel};
			}

			checkNoEntry();

			return {};
		}

		/**
		 * A look at a beat, sunk to the backdrop's level where a cue's graphic stands over it, and that graphic.
		 */
		TArray<FStageScreenLayer> StackOf(const FShowState& State, const EScreenLook Look, const double Beat)
		{
			const FScreenState& Screens = State.Screens;
			const double Level = FMath::Lerp(1.0, Screens.BackdropLevel, Screens.MotifLevel);
			TArray<FStageScreenLayer> Stack;

			for (FScreenLayer& Layer : LookOf(Look, Screens, Level))
			{
				Layer.Level *= Level;
				Stack.Add(ScreenMoment::LayerAt(Layer, Beat));
			}

			if (Screens.MotifLevel > 0.0)
			{
				Stack.Add(ScreenMoment::LayerAt(MotifOf(Screens), State.Clock.PhraseBeat));
			}

			return Stack;
		}

		/**
		 * The window a face held by a carrier is onto the canvas, which hangs upright about the LED wall's middle. A
		 * back face shows the same window the right way round for whoever looks at it from the stage.
		 */
		FStageFaceMap WindowOf(const ScreenAtlas::FFace& Face, const FTransform& Carrier)
		{
			const FVector Centre = (Carrier.TransformPosition(Face.Panel.Centre) - VenueLayout::LedWall().Centre) / CanvasUnit;
			const FVector Right = Carrier.TransformVectorNoScale(FVector::XAxisVector) * Face.Panel.Width / (2.0 * CanvasUnit);
			const FVector Up = Carrier.TransformVectorNoScale(FVector::YAxisVector) * Face.Panel.Height / (2.0 * CanvasUnit);

			return {.Centre = float2(Centre.X, Centre.Y),
				.Right = float2(Right.X, Right.Y),
				.Up = float2(Up.X, Up.Y),
				.Footprint = static_cast<float>(1.0 / (ScreenAtlasLayout::ScreenAtlasTexelsPerMetre * CanvasUnit)),
				.Aspect = static_cast<float>(CanvasAspect),
				.CornerAcross = Face.Corner.X,
				.CornerDown = Face.Corner.Y,
				.TexelsAcross = Face.Texels.X,
				.TexelsDown = Face.Texels.Y};
		}

		/**
		 * Where a face's carrier stands in a frame.
		 */
		FTransform CarrierIn(const FShowFrame& Frame, const ScreenAtlas::FFace& Face)
		{
			switch (Face.Carrier)
			{
				case ECarrier::Fixed:
					return FTransform::Identity;
				case ECarrier::Rail:
					return RigLayout::CarrierTransform(Face.Carrier, Face.CarrierIndex, Frame.Rails[Face.CarrierIndex]);
				case ECarrier::FlownBatten:
					return RigLayout::CarrierTransform(Face.Carrier, Face.CarrierIndex, Frame.Flown[Face.CarrierIndex]);
			}

			checkNoEntry();

			return FTransform::Identity;
		}

		/**
		 * Every LED face's window onto the canvas with its carrier at rest, in `ScreenAtlas::Faces()` order.
		 */
		TArray<FStageFaceMap> WindowsAtRest()
		{
			TArray<FStageFaceMap> Windows;

			for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
			{
				Windows.Add(WindowOf(Face, RigLayout::CarrierTransform(Face.Carrier, Face.CarrierIndex, RigLayout::RestState(Face.Carrier, Face.CarrierIndex))));
			}

			return Windows;
		}

		/**
		 * Every LED face's window onto the canvas in a frame, numbered from the left.
		 */
		TArray<FStageFaceMap> WindowsIn(const FShowFrame& Frame)
		{
			TArray<FStageFaceMap> Windows;

			for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
			{
				Windows.Add(WindowOf(Face, CarrierIn(Frame, Face)));
			}

			Windows.StableSort([](const FStageFaceMap& One, const FStageFaceMap& Other) {
				return One.Centre.x < Other.Centre.x;
			});

			for (int32 Panel = 0; Panel < Windows.Num(); ++Panel)
			{
				Windows[Panel].Panel = Panel;
				Windows[Panel].PanelCount = Windows.Num();
			}

			return Windows;
		}

		/**
		 * How many of the places one thread takes at the least: fewer cost more to hand out than to read.
		 */
		constexpr int32 PlacesPerTask = 128;

		/**
		 * The mean colour of pictures laid over one another on every LED face at rest, each counted by its area.
		 */
		FLinearColor MeanOf(const TConstArrayView<FScreenUseDrawing> Pictures)
		{
			static const TArray<FStageFaceMap> Windows = WindowsAtRest();
			const TConstArrayView<FScreenPlace> Places = ScreenPlaces::All();
			TArray<FLinearColor> Lights;
			Lights.SetNumUninitialized(Places.Num());

			ParallelFor(TEXT("ScreenPictures.MeanOf"), Places.Num(), PlacesPerTask, [&Pictures, &Places, &Lights](const int32 Index) {
				const FScreenPlace& Place = Places[Index];
				Lights[Index] = ScreenLight::ColorAt(Pictures, Windows[Place.Face], Place.Within) * static_cast<float>(Place.Share);
			});

			// Summed in one order, so a picture has one mean however the places were shared out.
			FLinearColor Sum = FLinearColor::Transparent;

			for (const FLinearColor& Light : Lights)
			{
				Sum += Light;
			}

			return Sum;
		}

		/**
		 * The mean colour taken last, and all of the show's state it hangs on.
		 */
		struct FMeanLight
		{
			/**
			 * The show's clock.
			 */
			FShowClock Clock;

			/**
			 * The screens' state.
			 */
			FScreenState Screens;

			/**
			 * The colour, none before the first is taken.
			 */
			TOptional<FLinearColor> Color;
		};
	}

	FScreenDrawing DrawingOf(const FShowFrame& Frame)
	{
		TArray<FStageFaceMap> Windows = WindowsIn(Frame);

		// A face a picture of the programmer's has come in on whole needs none of the show's beneath it.
		for (const int32 Face : ScreenUses::FacesCovered(Frame.ScreenUses))
		{
			Windows.RemoveAll([&Corner = ScreenAtlas::Faces()[Face].Corner](const FStageFaceMap& Window) {
				return Corner == FIntPoint(Window.CornerAcross, Window.CornerDown);
			});
		}

		FScreenDrawing Drawing;

		if (!Windows.IsEmpty())
		{
			Drawing.Uses = PicturesOf(Frame.Show);
		}

		for (FScreenUseDrawing& Picture : Drawing.Uses)
		{
			Picture.Faces = Windows;
		}

		Drawing.Uses.Append(ScreenUses::DrawingsOf(Frame));

		return Drawing;
	}

	TArray<FScreenUseDrawing> PicturesOf(const FShowState& State)
	{
		const FScreenState& Screens = State.Screens;
		TArray<FScreenUseDrawing> Pictures = {{.Layers = StackOf(State, Screens.Look, State.Clock.Beat)}};

		if (Screens.ActCross > 0.0)
		{
			// The last act crosses into the first, whose beats begin again as it is over.
			const bool bIsLast = State.Clock.Act == ActCount - 1;
			Pictures.Add({.Layers = StackOf(State, Screens.NextLook, State.Clock.Beat - (bIsLast ? LoopBeats : 0.0)), .Crossing = StageCrossingCross, .Crossed = static_cast<float>(Screens.ActCross)});
		}

		return Pictures;
	}

	TArray<FScreenLayer> LookOf(const EScreenLook Look, const FScreenState& Screens, const double Level)
	{
		switch (Look)
		{
			case EScreenLook::Corona:
				return {Corona(Screens, Level, 0.6)};
			case EScreenLook::Horizon:
				return {{.Generator = EScreenGenerator::Horizon, .Palette = {Screens.Secondary, Screens.Primary}, .Beats = 16.0, .Detail = 4, .Distortion = 0.5, .First = 0.5}};
			case EScreenLook::Rings:
				return {Corona(Screens, Level, 0.8), {.Generator = EScreenGenerator::Rings, .Palette = HeatOf(Screens, Level), .Beats = 1.0, .Count = 16, .Detail = 3, .Width = 0.45, .Softness = 0.5, .Glow = 1.0, .Distortion = 0.6, .First = 0.15}};
			case EScreenLook::Chevron:
				return {{.Generator = EScreenGenerator::Smoke, .Palette = HeatOf(Screens, Level), .Beats = 8.0, .Detail = 5, .Density = 1.0, .Softness = 0.6, .Distortion = 0.8, .First = 0.35},
					{.Generator = EScreenGenerator::Chevrons, .Palette = HeatOf(Screens, Level), .Beats = 2.0, .Count = 3, .Density = 1.0, .Width = 1.0, .Softness = 0.8, .Glow = 1.0, .First = 0.4, .Level = 0.9}};
			case EScreenLook::AmberStripes:
				return {Stripes(AmberStripes)};
			case EScreenLook::MagentaStripes:
				return {Stripes(MagentaStripes)};
		}

		checkNoEntry();

		return {};
	}

	FStageFaceMap WindowIn(const FShowFrame& Frame, const int32 Face)
	{
		const ScreenAtlas::FFace& Asked = ScreenAtlas::Faces()[Face];
		FStageFaceMap Window = WindowOf(Asked, CarrierIn(Frame, Asked));
		Window.PanelCount = 1;

		return Window;
	}

	FLinearColor MeanColor(const FShowState& State)
	{
		// A desk that holds the show asks for the same moment at every step, frame and command.
		thread_local FMeanLight Last;

		if (!Last.Color || Last.Clock != State.Clock || Last.Screens != State.Screens)
		{
			Last = {.Clock = State.Clock, .Screens = State.Screens, .Color = MeanOf(PicturesOf(State))};
		}

		return *Last.Color;
	}

	double BrightnessOf(const FLinearColor& MeanColor, const double WallLevel)
	{
		return MeanColor.GetLuminance() / OpeningLight * WallLevel / WallLevelIndoors;
	}
}
