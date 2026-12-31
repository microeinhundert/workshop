#include "Screens/ScreenPanels.h"

#include "RigLayout.h"
#include "ScreenAtlas.h"

namespace Perihelion::ScreenPanels
{
	namespace
	{
		/**
		 * The panel whose front is a face of the atlas, by its place there.
		 */
		FScreenPanel PanelAt(const ScreenAtlas::FFace& Face, const int32 Front)
		{
			switch (Face.Carrier.Kind)
			{
				case ECarrierKind::Fixed:
				{
					constexpr int32 Booth = 1 + 2 * Backdrop::WingsPerSide;
					const EPerihelionScreenSurfaces Beside = Front == Booth ? EPerihelionScreenSurfaces::Booth : EPerihelionScreenSurfaces::Wings;

					return {.Group = Front == 0 ? EPerihelionScreenSurfaces::Wall : Beside, .Across = Face.Panel.Centre.X, .Front = Front};
				}
				case ECarrierKind::Rail:
					return {.Group = EPerihelionScreenSurfaces::Rails, .Across = RigLayout::Rails()[Face.Carrier.Index].Position.X, .Front = Front};
				case ECarrierKind::FlownBatten:
				{
					const FFlownBatten& Batten = RigLayout::FlownBattens()[Face.Carrier.Index];

					return {.Group = EPerihelionScreenSurfaces::Battens, .Across = Batten.Position.X, .Bank = Batten.Bank, .Front = Front, .Back = Front + 1};
				}
			}

			checkNoEntry();

			return {};
		}
	}

	TConstArrayView<FScreenPanel> All()
	{
		static const TArray<FScreenPanel> Panels = [] {
			const TConstArrayView<ScreenAtlas::FFace> Faces = ScreenAtlas::Faces();
			TArray<FScreenPanel> Made;

			for (int32 Face = 0; Face < Faces.Num(); ++Face)
			{
				if (!Faces[Face].bIsBack)
				{
					Made.Add(PanelAt(Faces[Face], Face));
				}
			}

			check(Made.Num() == Count);

			return Made;
		}();

		return Panels;
	}

	int32 PanelOf(const int32 Face)
	{
		static const TArray<int32> Panels = [] {
			TArray<int32> Made;
			Made.Init(INDEX_NONE, ScreenAtlas::Faces().Num());

			for (int32 Panel = 0; Panel < All().Num(); ++Panel)
			{
				Made[All()[Panel].Front] = Panel;

				if (All()[Panel].Back)
				{
					Made[*All()[Panel].Back] = Panel;
				}
			}

			return Made;
		}();

		return Panels[Face];
	}

	EPerihelionScreenSurfaces GroupOf(const int32 Face)
	{
		return All()[PanelOf(Face)].Group;
	}
}
