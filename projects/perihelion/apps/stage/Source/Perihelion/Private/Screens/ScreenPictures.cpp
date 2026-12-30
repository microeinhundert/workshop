#include "Screens/ScreenPictures.h"

#include "Backdrop.h"
#include "RigLayout.h"
#include "Score.h"
#include "Score/Opening.h"
#include "ScreenAtlas.h"
#include "ScreenContent.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenMoment.h"
#include "Screens/ScreenPanels.h"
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
		 * Where the audience's camera stands on the floor (`Views`),
		 * whose eye the opening's canvas is laid out for, metres.
		 */
		const FVector FloorEye(0.0, 2.58, 34.0);

		/**
		 * As far toward the audience as a face counts on that canvas, metres: the
		 * banks over the eye and behind it would else be windows onto infinity.
		 */
		constexpr double FarthestToward = 12.0;

		/**
		 * How many times as wide as high that canvas is: past the outermost face any rig position brings.
		 */
		constexpr double FloorAspect = 7.0;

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
		 * The corona's ragged rim, 6 m from the wall's centre, in
		 * streams that fill the wall as far as they reach, 0 to 1.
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
		 * A look at a beat, sunk to the backdrop's level where a cue's
		 * graphic stands over it, and that graphic at the phrase's beat.
		 */
		TArray<FScreenLayerDrawing> StackOf(const FScreenState& Screens, const EScreenLook Look, const double Beat, const double PhraseBeat)
		{
			const double Level = FMath::Lerp(1.0, Screens.BackdropLevel, Screens.MotifLevel);
			TArray<FScreenLayerDrawing> Stack;

			for (FScreenLayer& Layer : LookOf(Look, Screens, Level))
			{
				Layer.Level *= Level;
				Stack.Add(ScreenMoment::LayerAt(Layer, Beat));
			}

			if (Screens.MotifLevel > 0.0)
			{
				Stack.Add(ScreenMoment::LayerAt(MotifOf(Screens), PhraseBeat));
			}

			return Stack;
		}

		/**
		 * Some layers at a beat.
		 */
		TArray<FScreenLayerDrawing> StackOf(const TConstArrayView<FScreenLayer> Layers, const double Beat)
		{
			TArray<FScreenLayerDrawing> Stack;

			for (const FScreenLayer& Layer : Layers)
			{
				Stack.Add(ScreenMoment::LayerAt(Layer, Beat));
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
		 * A face's window as it is seen from the floor, by its window where it hangs and its carrier.
		 */
		FStageFaceMap SeenFromFloor(FStageFaceMap Window, const ScreenAtlas::FFace& Face, const FTransform& Carrier)
		{
			const FVector Wall = VenueLayout::LedWall().Centre;
			const double Toward = FMath::Min(Carrier.TransformPosition(Face.Panel.Centre).Z, FarthestToward);
			const float Larger = static_cast<float>((FloorEye.Z - Wall.Z) / (FloorEye.Z - Toward));
			const float2 Eye(FloorEye.X / CanvasUnit, (FloorEye.Y - Wall.Y) / CanvasUnit);
			Window.Centre = Eye + Larger * (Window.Centre - Eye);
			Window.Right = Larger * Window.Right;
			Window.Up = Larger * Window.Up;
			Window.Footprint *= Larger;
			Window.Aspect = static_cast<float>(FloorAspect);

			return Window;
		}

		/**
		 * The faces one of the show's own pictures is on in a frame, as they hang or as they
		 * are seen from the floor, from the left and numbered so among all the LED faces.
		 */
		TArray<FStageFaceMap> FacesOf(const FShowFrame& Frame, const FScreenUseDrawing& Picture)
		{
			TArray<FStageFaceMap> Windows;

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				Windows.Add(Picture.bIsFromFloor ? WindowFromFloor(Frame, Face) : WindowIn(Frame, Face));
			}

			TArray<int32> FromLeft;

			for (int32 Face = 0; Face < Windows.Num(); ++Face)
			{
				FromLeft.Add(Face);
			}

			FromLeft.StableSort([&Windows](const int32 One, const int32 Other) {
				return Windows[One].Centre.x < Windows[Other].Centre.x;
			});

			// A face a picture of the programmer's has come in on whole needs none of the show's beneath it.
			const TArray<int32> Covered = ScreenUses::FacesCovered(Frame.ScreenUses);
			TArray<FStageFaceMap> Faces;

			for (int32 Place = 0; Place < FromLeft.Num(); ++Place)
			{
				const int32 Face = FromLeft[Place];
				Windows[Face].Panel = Place;
				Windows[Face].PanelCount = Windows.Num();

				if (const TOptional<FStageFaceMap> Map = Covered.Contains(Face) ? TOptional<FStageFaceMap>() : MapOf(Picture, Face, Windows[Face]))
				{
					Faces.Add(*Map);
				}
			}

			return Faces;
		}

		/**
		 * The opening's pictures at a beat of it or of the show it rings
		 * on in, coming in some way as far as they have, on no face yet.
		 */
		TArray<FScreenUseDrawing> OpeningOf(const FScreenState& Screens, const double Beat, const int32 Crossing, const double Crossed)
		{
			TArray<FScreenUseDrawing> Drawings;

			for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt(Screens, Beat))
			{
				Drawings.Add({.Layers = StackOf(Picture.Layers, Beat),
					.Crossing = Crossing,
					.Crossed = static_cast<float>(Crossed),
					.Panels = Picture.Panels,
					.bIsFramedByPanel = Picture.bIsFramedByPanel,
					.Apart = static_cast<float>(Picture.Apart),
					.bIsFromFloor = Picture.bIsFromFloor});
			}

			return Drawings;
		}

		/**
		 * The share of an iris's way on the opening's canvas at which it has opened to a distance from the middle.
		 */
		double IrisOpenedTo(const double Distance)
		{
			// How far past the canvas's corner and its middle the iris's edge starts and ends (`StageIrisOpened`).
			constexpr double Edge = 0.2;
			const double Corner = FMath::Sqrt(FMath::Square(FloorAspect) + 1.0);

			return FMath::Clamp((Distance + Edge) / (Corner + 2.0 * Edge), 0.0, 1.0);
		}
	}

	FScreenDrawing DrawingOf(const FShowFrame& Frame)
	{
		FScreenDrawing Drawing;
		Drawing.Uses = PicturesOf(Frame.Show.Screens, Frame.PictureClock());

		for (FScreenUseDrawing& Picture : Drawing.Uses)
		{
			Picture.Faces = FacesOf(Frame, Picture);
		}

		Drawing.Uses.RemoveAll([](const FScreenUseDrawing& Picture) {
			return Picture.Faces.IsEmpty();
		});

		Drawing.Uses.Append(ScreenUses::DrawingsOf(Frame));

		for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
		{
			const double Passed = Frame.PanelsPassed[FPanelsLight::PlaceOf(ScreenPanels::GroupOf(Face))];

			if (Passed < 1.0)
			{
				Drawing.Held.Add({.Face = Face, .Held = static_cast<float>(Passed)});
			}
		}

		return Drawing;
	}

	TArray<FScreenUseDrawing> PicturesOf(const FScreenState& Screens, const FShowClock& Clock)
	{
		if (Screens.OpeningBeat && *Screens.OpeningBeat < Opening::Beats)
		{
			return OpeningOf(Screens, *Screens.OpeningBeat, StageCrossingCut, 1.0);
		}

		if (const double Opened = Screens.OpeningBeat ? IrisOpenedTo(OpeningPictures::LitTo(Screens, *Screens.OpeningBeat)) : 1.0; Opened < 1.0)
		{
			return OpeningOf(Screens, *Screens.OpeningBeat, StageCrossingIris, Opened);
		}

		TArray<FScreenUseDrawing> Pictures = {{.Layers = StackOf(Screens, Screens.Look, Clock.Beat, Clock.PhraseBeat)}};

		if (const double Remaining = Screens.OpeningBeat ? OpeningPictures::RemainingAt(*Screens.OpeningBeat) : 0.0; Remaining > 0.0)
		{
			Pictures.Append(OpeningOf(Screens, *Screens.OpeningBeat, StageCrossingCross, Remaining));
		}

		if (Screens.ActCross > 0.0)
		{
			// The last act crosses into the first, whose beats begin again as it is over.
			const bool bIsLast = Clock.Act == ActCount - 1;
			Pictures.Add({.Layers = StackOf(Screens, Screens.NextLook, Clock.Beat - (bIsLast ? LoopBeats : 0.0), Clock.PhraseBeat), .Crossing = StageCrossingCross, .Crossed = static_cast<float>(Screens.ActCross)});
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
				return {{.Generator = EScreenGenerator::Smoke, .Palette = HeatOf(Screens, Level), .Beats = 8.0, .Detail = 5, .Density = 1.0, .Softness = 0.6, .Distortion = 0.8, .First = 0.0},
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

	FStageFaceMap FramedByPanel(const FStageFaceMap& Window, const EScreenFit Fit)
	{
		const double Canvas = Window.Aspect;
		const double Panel = static_cast<double>(Window.TexelsAcross) / Window.TexelsDown;
		FVector2D Half(Panel, 1.0);

		if (Fit == EScreenFit::Stretch)
		{
			Half.X = Canvas;
		}
		else if (Fit != EScreenFit::Fill)
		{
			// A panel narrower than the picture shows all of its width, and more than its height.
			Half *= FMath::Max(Canvas / Panel, 1.0);
		}

		FStageFaceMap Map = Window;
		Map.Centre = float2(0.0, 0.0);
		Map.Right = float2(Half.X, 0.0);
		Map.Up = float2(0.0, Half.Y);
		Map.Aspect = static_cast<float>(Fit == EScreenFit::Fill ? Panel : Canvas);
		Map.Footprint = static_cast<float>(2.0 * FMath::Max(Half.X / Window.TexelsAcross, Half.Y / Window.TexelsDown));

		return Map;
	}

	TOptional<FStageFaceMap> MapOf(const FScreenUseDrawing& Picture, const int32 Face, const FStageFaceMap& Window)
	{
		const int32 Panel = ScreenPanels::PanelOf(Face);
		const int32 Place = Picture.Panels.IsEmpty() ? Panel : Picture.Panels.IndexOfByKey(Panel);

		if (Place == INDEX_NONE)
		{
			return {};
		}

		FStageFaceMap Map = Picture.bIsFramedByPanel ? FramedByPanel(Window, EScreenFit::Fill) : Window;
		Map.Phase = Picture.Apart * static_cast<float>(Place);

		return Map;
	}

	FStageFaceMap WindowFromFloor(const FShowFrame& Frame, const int32 Face)
	{
		const ScreenAtlas::FFace& Asked = ScreenAtlas::Faces()[Face];

		return SeenFromFloor(WindowIn(Frame, Face), Asked, CarrierIn(Frame, Asked));
	}

	double BrightnessOf(const FLinearColor& MeanColor, const double WallLevel)
	{
		return MeanColor.GetLuminance() / OpeningLight * WallLevel / WallLevelIndoors;
	}
}
