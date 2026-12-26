#include "Screens/ScreenPictures.h"

#include "Backdrop.h"
#include "RigLayout.h"
#include "Score.h"
#include "ScreenAtlas.h"
#include "ScreenContent.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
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
		constexpr double OpeningLight = 0.1;

		/**
		 * How many places of the wall its mean colour is taken from, across and up.
		 */
		const FIntPoint MeanPlaces(13, 8);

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
		const FLinearColor AmberStripes(2.08f, 0.75f, 0.095f);

		/**
		 * The magenta of the stripes, linear.
		 */
		const FLinearColor MagentaStripes(0.48f, 0.045f, 0.36f);

		/**
		 * The corona's ragged rim, 6 m from the wall's centre.
		 */
		FScreenLayer Corona(const FScreenState& Screens)
		{
			return {.Generator = EScreenGenerator::Corona, .Palette = {Screens.Secondary, Screens.Primary}, .Beats = 16.0, .Detail = 4, .Width = 0.3, .Glow = 0.5, .Distortion = 0.5, .First = 0.4, .Scale = 1.2};
		}

		/**
		 * The stripes in a colour.
		 */
		FScreenLayer Stripes(const FLinearColor& Color)
		{
			return {.Generator = EScreenGenerator::Stripes, .Palette = {Color}, .Beats = 4.0, .Count = 40, .Density = 0.5, .Width = 0.6, .Softness = 0.3, .Glow = 0.3, .Distortion = 0.15};
		}

		/**
		 * An act's look, the lowest layer first.
		 */
		TArray<FScreenLayer> LookOf(const EScreenLook Look, const FScreenState& Screens)
		{
			const TArray<FLinearColor> Palette = {Screens.Secondary, Screens.Primary};

			switch (Look)
			{
				case EScreenLook::Corona:
					return {Corona(Screens)};
				case EScreenLook::Horizon:
					return {{.Generator = EScreenGenerator::Horizon, .Palette = Palette, .Beats = 16.0, .Detail = 4, .Distortion = 0.5, .First = 0.5}};
				case EScreenLook::Rings:
					return {Corona(Screens), {.Generator = EScreenGenerator::Rings, .Palette = Palette, .Beats = 1.0, .Count = 12, .Detail = 2, .Width = 0.2, .Softness = 0.4, .Glow = 0.6, .Distortion = 0.2, .First = 0.4, .Level = 0.7}};
				case EScreenLook::Chevron:
					return {{.Generator = EScreenGenerator::Chevrons, .Palette = Palette, .Beats = 2.0, .Count = 3, .Density = 1.0, .Width = 0.8, .Softness = 0.3, .Glow = 0.5, .First = 0.4}};
				case EScreenLook::AmberStripes:
					return {Stripes(AmberStripes)};
				case EScreenLook::MagentaStripes:
					return {Stripes(MagentaStripes)};
			}

			checkNoEntry();

			return {};
		}

		/**
		 * A cue's graphic, which moves through the cue's eight beats.
		 */
		FScreenLayer MotifOf(const FScreenState& Screens)
		{
			// The graphic's colours stand paler than the look's, so it reads before a look in the same two.
			const FLinearColor Pale(0.12f, 0.12f, 0.12f);
			const TArray<FLinearColor> Palette = {Screens.Secondary + Pale, Screens.Primary + Pale};

			switch (Screens.Motif)
			{
				case EScreenMotif::Wipe:
					return {.Generator = EScreenGenerator::Lines, .Palette = Palette, .Beats = 4.0, .Count = 2, .Density = 1.0, .Width = 0.04, .Softness = 0.4, .Glow = 0.6, .First = 1.0, .Second = 0.4, .Level = Screens.MotifLevel};
				case EScreenMotif::Diamond:
					return {.Generator = EScreenGenerator::Polygon, .Palette = Palette, .Beats = 4.0, .Count = 1, .Width = 0.3, .Softness = 0.3, .Glow = 0.7, .First = 0.2, .Second = 0.0, .Stretch = 2.0, .Level = Screens.MotifLevel};
				case EScreenMotif::Ripple:
					return {.Generator = EScreenGenerator::Rings,
						.Palette = Palette,
						.Beats = 4.0,
						.Direction = EScreenDirection::Alternate,
						.Curve = EScreenCurve::Sine,
						.Count = 2,
						.Width = 0.08,
						.Softness = 0.4,
						.Glow = 0.6,
						.First = 0.3,
						.Level = Screens.MotifLevel};
				case EScreenMotif::Wave:
					return {.Generator = EScreenGenerator::Waveform, .Palette = Palette, .Beats = 4.0, .Count = 3, .Width = 0.5, .Softness = 0.4, .Glow = 0.5, .First = 0.7, .Second = 0.0, .Level = Screens.MotifLevel};
				case EScreenMotif::Diagonals:
					return {.Generator = EScreenGenerator::Lines,
						.Palette = Palette,
						.Beats = 4.0,
						.Count = 4,
						.Density = 1.0,
						.Width = 0.08,
						.Softness = 0.4,
						.Glow = 0.6,
						.First = 0.0,
						.Second = 0.0,
						.Rotation = 22.0,
						.bIsMirroredAcross = true,
						.Level = Screens.MotifLevel};
				case EScreenMotif::Box:
					return {.Generator = EScreenGenerator::Frames, .Palette = Palette, .Beats = 4.0, .Count = 3, .Density = 1.0, .Width = 0.1, .Softness = 0.3, .Glow = 0.6, .First = 0.3, .Second = 0.0, .Level = Screens.MotifLevel};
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
			TArray<FStageScreenLayer> Stack;

			for (FScreenLayer& Layer : LookOf(Look, Screens))
			{
				Layer.Level *= FMath::Lerp(1.0, Screens.BackdropLevel, Screens.MotifLevel);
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
				.Footprint = static_cast<float>(Backdrop::TileSize / ScreenAtlas::TexelsPerTile / CanvasUnit),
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

	FStageFaceMap WindowIn(const FShowFrame& Frame, const int32 Face)
	{
		const ScreenAtlas::FFace& Asked = ScreenAtlas::Faces()[Face];
		FStageFaceMap Window = WindowOf(Asked, CarrierIn(Frame, Asked));
		Window.PanelCount = 1;

		return Window;
	}

	FLinearColor MeanColor(const FShowState& State)
	{
		const TArray<FScreenUseDrawing> Pictures = PicturesOf(State);
		FStageFaceMap Wall = WindowOf(ScreenAtlas::Faces()[0], FTransform::Identity);
		// Each place answers for what lies round it, so nothing finer than their spacing beats with them.
		Wall.Footprint = static_cast<float>(2.0 / MeanPlaces.Y);
		FLinearColor Sum = FLinearColor::Black;

		for (int32 Across = 0; Across < MeanPlaces.X; ++Across)
		{
			for (int32 Up = 0; Up < MeanPlaces.Y; ++Up)
			{
				Sum += ScreenLight::ColorAt(Pictures, Wall, 2.0 * (FVector2D(Across, Up) + 0.5) / FVector2D(MeanPlaces) - FVector2D::UnitVector);
			}
		}

		return Sum * (1.0f / static_cast<float>(MeanPlaces.X * MeanPlaces.Y));
	}

	double BrightnessOf(const FLinearColor& MeanColor, const double WallLevel)
	{
		return MeanColor.GetLuminance() / OpeningLight * WallLevel / WallLevelIndoors;
	}
}
