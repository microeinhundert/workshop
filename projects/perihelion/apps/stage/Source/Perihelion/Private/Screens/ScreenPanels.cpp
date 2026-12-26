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
			switch (Face.Carrier)
			{
				case ECarrier::Fixed:
				{
					constexpr int32 Booth = 1 + 2 * Backdrop::WingsPerSide;
					const EPerihelionScreenSurfaces Beside = Front == Booth ? EPerihelionScreenSurfaces::Booth : EPerihelionScreenSurfaces::Wings;

					return {.Group = Front == 0 ? EPerihelionScreenSurfaces::Wall : Beside, .Across = Face.Panel.Centre.X, .Front = Front};
				}
				case ECarrier::Rail:
					return {.Group = EPerihelionScreenSurfaces::Rails, .Across = RigLayout::Rails()[Face.CarrierIndex].Position.X, .Front = Front};
				case ECarrier::FlownBatten:
				{
					const FFlownBatten& Batten = RigLayout::FlownBattens()[Face.CarrierIndex];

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

	EPerihelionScreenSurfaces GroupOf(const int32 Face)
	{
		static const TArray<EPerihelionScreenSurfaces> Groups = [] {
			TArray<EPerihelionScreenSurfaces> Made;
			Made.Init(EPerihelionScreenSurfaces::All, ScreenAtlas::Faces().Num());

			for (const FScreenPanel& Panel : All())
			{
				Made[Panel.Front] = Panel.Group;

				if (Panel.Back)
				{
					Made[*Panel.Back] = Panel.Group;
				}
			}

			return Made;
		}();

		return Groups[Face];
	}
}
