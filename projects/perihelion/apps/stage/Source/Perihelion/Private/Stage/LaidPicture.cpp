#include "Stage/LaidPicture.h"

#include "Algo/AllOf.h"
#include "Algo/AnyOf.h"

#include "Stage/RigOrder.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether a layer and its mask have the drawings they are to show.
		 */
		bool HasDrawings(const FScreenLayer& Layer)
		{
			return (Layer.Generator != EScreenGenerator::Drawing || Layer.Drawing.IsValid()) && Algo::AllOf(Layer.Mask, &HasDrawings);
		}
	}

	FLaidPicture::FLaidPicture(FPerihelionScreenUse Use, const TConstArrayView<FPerihelionScreenLayer> Stack) : Asked(MoveTemp(Use)), Layers(LayersOf(Stack, Asked))
	{
		for (const FSelectedPlace& Pick : Selections::Of(RigOrder::PanelsOf(Asked.Surfaces), Asked.Selection))
		{
			Panels.Add({.Panel = Pick.Id, .Place = LaidOn.Num(), .Behind = Pick.Place.DelayOver({0.0, Asked.PhaseAcross})});
			LaidOn.Add(Pick.Id);
		}
	}

	bool FLaidPicture::Covers(const int32 Panel) const
	{
		return Algo::AnyOf(Panels, [Panel](const FScreenUsePanel& Own) {
			return Own.Panel == Panel;
		});
	}

	FScreenUse FLaidPicture::At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const
	{
		FScreenUse Use{
			.Panels = Panels,
			.LaidOn = LaidOn,
			.Frame = static_cast<EScreenFrame>(Asked.Frame),
			.Fit = static_cast<EScreenFit>(Asked.Fit),
			.bIsBackFlipped = Asked.bIsBackFlipped,
		};

		for (const FHeldScreenLayer& Layer : Layers)
		{
			FScreenLayer Shown = Layer.At(Moment, ScreenColors, Drawings);

			// The rules take no layer without a drawing that is stored, and one is kept while it is named.
			if (ensure(HasDrawings(Shown)))
			{
				Use.Layers.Add(MoveTemp(Shown));
			}
		}

		return Use;
	}

	TArray<FHeldScreenLayer> FLaidPicture::LayersOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use)
	{
		TArray<FHeldScreenLayer> Layers;

		for (const FPerihelionScreenLayer& Layer : Stack)
		{
			Layers.Emplace(Layer, Use.Overrides);
		}

		return Layers;
	}
}
