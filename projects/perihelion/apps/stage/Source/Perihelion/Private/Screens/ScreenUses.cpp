#include "Screens/ScreenUses.h"

#include "Async/ParallelFor.h"
#include "RigLayout.h"
#include "Score/PlaybackSource.h"
#include "ScreenAtlas.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenPlaces.h"

namespace Perihelion::ScreenUses
{
	using namespace ScreenText;

	namespace
	{
		/**
		 * The least places a task takes, so that handing it out costs little against drawing them.
		 */
		constexpr int32 PlacesATask = 32;

		/**
		 * One LED face of a use.
		 */
		struct FUseFace
		{
			/**
			 * The face, by its place in `ScreenAtlas::Faces()`.
			 */
			int32 Face = 0;

			/**
			 * How it shows the picture.
			 */
			FStageFaceMap Map;
		};

		/**
		 * A place the light is taken from, and the show's own picture there.
		 */
		struct FPlaceOfShow
		{
			/**
			 * The place.
			 */
			FScreenPlace Place;

			/**
			 * The colour of the show's picture, not yet held to full white.
			 */
			FLinearColor Show = FLinearColor::Black;
		};

		/**
		 * One use's picture on one face.
		 */
		struct FPictureOnFace
		{
			/**
			 * The use, by its place among all of them.
			 */
			int32 Picture = 0;

			/**
			 * How the face shows its picture.
			 */
			FStageFaceMap Map;
		};

		/**
		 * Every LED face's window onto the canvas where it hangs in a frame.
		 */
		TArray<FStageFaceMap> WindowsIn(const FShowFrame& Frame)
		{
			TArray<FStageFaceMap> Windows;

			for (int32 Face = 0; Face < ScreenAtlas::Faces().Num(); ++Face)
			{
				Windows.Add(ScreenPictures::WindowIn(Frame, Face));
			}

			return Windows;
		}

		/**
		 * A frame whose carriers hang at rest.
		 */
		TUniquePtr<FShowFrame> AtRest()
		{
			TUniquePtr<FShowFrame> Rest = MakeUnique<FShowFrame>();

			for (const FCarrier& Carrier : RigLayout::MovingCarriers())
			{
				*RigLayout::EntryFor(Carrier, Rest->Rails, Rest->Flown) = RigLayout::RestState(Carrier);
			}

			return Rest;
		}

		/**
		 * Every LED face's window where it hangs at rest.
		 */
		const TArray<FStageFaceMap>& WindowsAtRest()
		{
			static const TArray<FStageFaceMap> Windows = WindowsIn(*AtRest());

			return Windows;
		}

		/**
		 * The part of the canvas that the panels a use was laid on reach over at rest, picture space.
		 */
		FBox2D ReachOf(const FScreenUse& Use)
		{
			FBox2D Reach(ForceInit);

			for (const int32 Panel : Use.LaidOn)
			{
				const FStageFaceMap& Window = WindowsAtRest()[ScreenPanels::All()[Panel].Front];
				const FVector2D Centre(Window.Centre.x, Window.Centre.y);
				const FVector2D Half(FMath::Abs(Window.Right.x) + FMath::Abs(Window.Up.x), FMath::Abs(Window.Right.y) + FMath::Abs(Window.Up.y));
				Reach += FBox2D(Centre - Half, Centre + Half);
			}

			return Reach;
		}

		/**
		 * What a face shows past the frame of a picture that stands in it so.
		 */
		int32 OutsideOf(const EScreenFit Fit)
		{
			switch (Fit)
			{
				case EScreenFit::Fill:
				case EScreenFit::Stretch:
					return StageOutsideIsDrawn;
				case EScreenFit::Fit:
					return StageOutsideIsBlack;
				case EScreenFit::Repeat:
					return StageOutsideRepeats;
				case EScreenFit::Mirror:
					return StageOutsideMirrors;
			}

			checkNoEntry();

			return StageOutsideIsDrawn;
		}

		/**
		 * How a face that is a window onto the canvas shows a use's picture.
		 */
		FStageFaceMap CanvasMapOf(const FStageFaceMap& Window, const FScreenUse& Use)
		{
			if (Use.Fit != EScreenFit::Stretch)
			{
				return Window;
			}

			const FBox2D Reach = ReachOf(Use);
			const FVector2D Drawn = FVector2D(Window.Aspect, 1.0) / Reach.GetExtent();
			const FVector2D Centre = Drawn * (FVector2D(Window.Centre.x, Window.Centre.y) - Reach.GetCenter());
			FStageFaceMap Map = Window;
			Map.Centre = float2(Centre.X, Centre.Y);
			Map.Right = float2(Drawn.X * Window.Right.x, Drawn.Y * Window.Right.y);
			Map.Up = float2(Drawn.X * Window.Up.x, Drawn.Y * Window.Up.y);
			Map.Footprint = static_cast<float>(Window.Footprint * Drawn.GetMax());

			return Map;
		}

		/**
		 * How a face of one of a use's panels shows its picture, by the face's window onto the canvas.
		 */
		FStageFaceMap MapOn(const FScreenUsePanel& Panel, const FScreenUse& Use, const int32 Face, const FStageFaceMap& Window)
		{
			FStageFaceMap Map = Use.Frame == EScreenFrame::Canvas ? CanvasMapOf(Window, Use) : ScreenPictures::FramedByPanel(Window, Use.Fit);
			Map.Outside = OutsideOf(Use.Fit);
			Map.Phase = static_cast<float>(-Panel.Behind);
			Map.Panel = Panel.Place;
			Map.PanelCount = Use.LaidOn.Num();

			if (ScreenAtlas::Faces()[Face].bIsBack && !Use.bIsBackFlipped)
			{
				Map.Right = -1.0 * Map.Right;
			}

			return Map;
		}

		/**
		 * The faces of a use's panels, each panel's front and then its back, where every LED face has a window.
		 */
		TArray<FUseFace> FacesOf(const TConstArrayView<FStageFaceMap> Windows, const FScreenUse& Use)
		{
			TArray<FUseFace> Faces;

			for (const FScreenUsePanel& Panel : Use.Panels)
			{
				const FScreenPanel& Hung = ScreenPanels::All()[Panel.Panel];
				Faces.Add({.Face = Hung.Front, .Map = MapOn(Panel, Use, Hung.Front, Windows[Hung.Front])});

				if (Hung.Back)
				{
					Faces.Add({.Face = *Hung.Back, .Map = MapOn(Panel, Use, *Hung.Back, Windows[*Hung.Back])});
				}
			}

			return Faces;
		}

		/**
		 * A crossing's number in the shaders.
		 */
		int32 NumberOf(const EScreenCrossing Crossing)
		{
			switch (Crossing)
			{
				case EScreenCrossing::Cut:
					return StageCrossingCut;
				case EScreenCrossing::Cross:
					return StageCrossingCross;
				case EScreenCrossing::Dip:
					return StageCrossingDip;
				case EScreenCrossing::Wipe:
					return StageCrossingWipe;
				case EScreenCrossing::Iris:
					return StageCrossingIris;
			}

			checkNoEntry();

			return StageCrossingCut;
		}

		/**
		 * A use's picture at a beat, on no face yet.
		 */
		FScreenUseDrawing PictureAt(const FScreenUse& Use, const double Beat)
		{
			FScreenUseDrawing Picture;
			Picture.Crossing = NumberOf(Use.Crossing);
			Picture.Crossed = static_cast<float>(Use.Crossed);

			for (const FScreenLayer& Layer : Use.Layers)
			{
				Picture.Layers.Add(ScreenMoment::LayerAt(Layer, Beat));
			}

			return Picture;
		}

		/**
		 * Takes the colour of a source's pictures at some places, but at none on a face that is covered.
		 * The flags say whether the worker threads share the places.
		 */
		void TakePictures(const TConstArrayView<FScreenUseDrawing> Pictures, const TArrayView<FPlaceOfShow> Places, const TConstArrayView<int32> Covered, const EParallelForFlags Flags)
		{
			TArray<TArray<FPictureOnFace>> OnFaces;
			OnFaces.SetNum(ScreenAtlas::Faces().Num());

			for (int32 Picture = 0; Picture < Pictures.Num(); ++Picture)
			{
				for (int32 Face = 0; Face < OnFaces.Num(); ++Face)
				{
					if (const TOptional<FStageFaceMap> Map = Covered.Contains(Face) ? TOptional<FStageFaceMap>() : ScreenPictures::MapOf(Pictures[Picture], Face, WindowsAtRest()[Face]))
					{
						OnFaces[Face].Add({.Picture = Picture, .Map = *Map});
					}
				}
			}

			ParallelFor(TEXT("ScreenUses.TakePictures"), Places.Num(), PlacesATask, [&Pictures, &Places, &OnFaces](const int32 Index) {
				FPlaceOfShow& Place = Places[Index];

				for (const FPictureOnFace& Shown : OnFaces[Place.Place.Face])
				{
					Place.Show = ScreenLight::ComposedOver(Place.Show, Pictures[Shown.Picture], Shown.Map, Place.Place.Within);
				}
			}, Flags);
		}

		/**
		 * The same of the show's own pictures in a state.
		 */
		void TakeShow(const FShowState& State, const TArrayView<FPlaceOfShow> Places, const TConstArrayView<int32> Covered, const EParallelForFlags Flags)
		{
			TakePictures(IPlaybackSource::Of(State).PicturesFrom(State.Screens, State.Clock), Places, Covered, Flags);
		}

		/**
		 * Every place the light is taken from, with nothing on it yet.
		 */
		TArray<FPlaceOfShow> DarkPlaces()
		{
			TArray<FPlaceOfShow> Places;

			for (const FScreenPlace& Place : ScreenPlaces::All())
			{
				Places.Add({.Place = Place});
			}

			return Places;
		}

		/**
		 * The light of some places with uses at a beat over the show's pictures, each by its share. A place is one
		 * texel, as the drawing has it: a generator asked for a wider one gives another mean. The flags say whether the
		 * worker threads share the places; the sum is the same either way.
		 */
		FPanelsLight SumOver(const TConstArrayView<FPlaceOfShow> Places, const TConstArrayView<FScreenUse> Uses, const double Beat, const EParallelForFlags Flags)
		{
			TArray<FScreenUseDrawing> Pictures;
			TArray<TArray<FPictureOnFace>> OnFaces;
			OnFaces.SetNum(ScreenAtlas::Faces().Num());

			for (const FScreenUse& Use : Uses)
			{
				const int32 Picture = Pictures.Add(PictureAt(Use, Beat));

				for (const FUseFace& Face : FacesOf(WindowsAtRest(), Use))
				{
					if (Use.Crossed >= 1.0)
					{
						// Nothing beneath one that has come in whole shows.
						OnFaces[Face.Face].Reset();
					}

					OnFaces[Face.Face].Add({.Picture = Picture, .Map = Face.Map});
				}
			}

			TArray<FLinearColor> Parts;
			Parts.SetNumUninitialized(Places.Num());

			ParallelFor(TEXT("ScreenUses.SumOver"), Places.Num(), PlacesATask, [&Places, &Pictures, &OnFaces, &Parts](const int32 Index) {
				const FPlaceOfShow& Place = Places[Index];
				FLinearColor Color = Place.Show;

				for (const FPictureOnFace& Shown : OnFaces[Place.Place.Face])
				{
					Color = ScreenLight::ComposedOver(Color, Pictures[Shown.Picture], Shown.Map, Place.Place.Within);
				}

				Parts[Index] = ScreenLight::HeldToWhite(Color) * static_cast<float>(Place.Place.Share);
			}, Flags);

			FPanelsLight Sum;

			for (int32 Index = 0; Index < Places.Num(); ++Index)
			{
				Sum.Groups[FPanelsLight::PlaceOf(ScreenPanels::GroupOf(Places[Index].Place.Face))] += Parts[Index];
			}

			return Sum;
		}
	}

	TArray<FScreenUseDrawing> DrawingsOf(const FShowFrame& Frame)
	{
		TArray<FScreenUseDrawing> Drawings;

		if (Frame.ScreenUses.IsEmpty())
		{
			return Drawings;
		}

		const TArray<FStageFaceMap> Windows = WindowsIn(Frame);

		for (const FScreenUse& Use : Frame.ScreenUses)
		{
			FScreenUseDrawing& Drawing = Drawings.Add_GetRef(PictureAt(Use, Frame.PictureClock().Beat));

			for (const FUseFace& Face : FacesOf(Windows, Use))
			{
				Drawing.Faces.Add(Face.Map);
			}
		}

		return Drawings;
	}

	FScreenUseDrawing PictureOf(FPlayedUse Played)
	{
		FScreenUseDrawing Picture = PictureAt(Played.Use, Played.Beat);
		Picture.Level = static_cast<float>(Played.Level);
		Played.Use.Layers.Empty();
		Picture.Laid = MoveTemp(Played.Use);

		return Picture;
	}

	TOptional<FStageFaceMap> MapOf(const FScreenUse& Use, const int32 Face, const FStageFaceMap& Window)
	{
		const FScreenUsePanel* const Panel = Use.Panels.FindByPredicate([Hung = ScreenPanels::PanelOf(Face)](const FScreenUsePanel& Own) {
			return Own.Panel == Hung;
		});

		return Panel ? MapOn(*Panel, Use, Face, Window) : TOptional<FStageFaceMap>();
	}

	TArray<int32> FacesCovered(const TConstArrayView<FScreenUse> Uses)
	{
		TArray<int32> Covered;

		for (const FScreenUse& Use : Uses)
		{
			if (Use.Crossed < 1.0)
			{
				continue;
			}

			for (const FScreenUsePanel& Panel : Use.Panels)
			{
				const FScreenPanel& Hung = ScreenPanels::All()[Panel.Panel];
				Covered.AddUnique(Hung.Front);

				if (Hung.Back)
				{
					Covered.AddUnique(*Hung.Back);
				}
			}
		}

		return Covered;
	}

	TArray<FGrain> GrainsOf(const FScreenUse& Use)
	{
		TArray<FGrain> Grains;

		for (const FUseFace& Face : FacesOf(WindowsAtRest(), Use))
		{
			Grains.Add({.Coarseness = static_cast<double>(Face.Map.Footprint) / WindowsAtRest()[Face.Face].Footprint, .Texels = Face.Map.TexelsAcross * Face.Map.TexelsDown});
		}

		return Grains;
	}

	FPanelsLight LightOver(const FShowState& State, const TConstArrayView<FScreenUse> Uses, const double Beat)
	{
		const TArray<int32> Covered = FacesCovered(Uses);
		TArray<FPlaceOfShow> Places = DarkPlaces();
		TakeShow(State, Places, Covered, EParallelForFlags::None);

		return SumOver(Places, Uses, Beat, EParallelForFlags::None);
	}

	FPanelsLight LightOf(const TConstArrayView<FScreenUseDrawing> Pictures)
	{
		TArray<FPlaceOfShow> Places = DarkPlaces();
		TakePictures(Pictures, Places, {}, EParallelForFlags::ForceSingleThread);

		return SumOver(Places, {}, 0.0, EParallelForFlags::ForceSingleThread);
	}

	FLight LightFrom(const FShowState& State, const TConstArrayView<FScreenUse> Uses, const double Beat, const TSet<int32>& Changing)
	{
		TSet<int32> ChangingFaces;

		for (const int32 Panel : Changing)
		{
			const FScreenPanel& Hung = ScreenPanels::All()[Panel];
			ChangingFaces.Add(Hung.Front);

			if (Hung.Back)
			{
				ChangingFaces.Add(*Hung.Back);
			}
		}

		TArray<FPlaceOfShow> Moving;
		TArray<FPlaceOfShow> Still;

		for (const FScreenPlace& Place : ScreenPlaces::All())
		{
			(ChangingFaces.Contains(Place.Face) ? Moving : Still).Add({.Place = Place});
		}

		TakeShow(State, Moving, {}, EParallelForFlags::ForceSingleThread);
		TakeShow(State, Still, FacesCovered(Uses), EParallelForFlags::ForceSingleThread);

		// Whoever asks for many beats shares those out, and a worker has no use for sharing its own beat again.
		return [Moving = MoveTemp(Moving), Kept = SumOver(Still, Uses, Beat, EParallelForFlags::None)](const TConstArrayView<FScreenUse> Then, const double At) {
			return Kept + SumOver(Moving, Then, At, EParallelForFlags::ForceSingleThread);
		};
	}
}
