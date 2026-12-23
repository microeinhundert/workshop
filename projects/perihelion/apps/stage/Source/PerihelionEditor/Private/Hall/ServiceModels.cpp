#include "Hall/HallModels.h"

namespace Perihelion::HallModels
{
	namespace
	{
		using namespace HallLayout;

		/**
		 * How high the purlins' undersides lie over a catwalk's floor: what its hangers reach up to.
		 */
		constexpr double ToPurlins = DeckHeight - 0.3 - CatwalkHeight;

		/**
		 * The radius of a catwalk's handrails.
		 */
		constexpr double HandrailRadius = 0.021;

		/**
		 * The heights of a catwalk's two rails over its floor.
		 */
		constexpr double RailHeights[] = {0.55, GuardHeight - HandrailRadius};

		/**
		 * How far from the middle of a way that joins them a catwalk's rails stop.
		 */
		constexpr double Opening = CatwalkWidth / 2.0 + 0.06;
	}

	FPlanModel CatwalkEnd()
	{
		constexpr double Across = CatwalkWidth / 2.0 + 0.03;
		FPlanModel End = FPlanModel::ForStructure();
		Bar(End, FVector(0.0, 0.055, 0.0), FVector(0.004, 0.1, 2.0 * Across), ESurface::Zinc);

		for (const double Height : RailHeights)
		{
			End.Rod(FVector(0.0, Height, -Across), FVector(0.0, Height, Across), HandrailRadius, static_cast<int32>(ESurface::Zinc));
		}

		for (const double Side : {-1.0, 1.0})
		{
			Bar(End, FVector(0.0, GuardHeight / 2.0 - 0.05, Side * Across), FVector(0.05, GuardHeight, 0.012), ESurface::Zinc);
		}

		return End;
	}

	FPlanModel Catwalk(const bool bOpensToFront, const bool bOpensToBack)
	{
		constexpr int32 Zinc = static_cast<int32>(ESurface::Zinc);
		constexpr double BarPitch = 1.0 / 30.0;
		constexpr double BarDepth = 0.03;
		constexpr double Channel = 0.16;
		const double Half = CatwalkPiece / 2.0;
		const double Edge = CatwalkWidth / 2.0;
		FPlanModel Walk = FPlanModel::ForStructure();

		// The grating: its bearing bars across the way and the wires welded over them, open between, so light falls
		// through it as it does in a real roof.
		for (int32 Each = 0; Each < FMath::RoundToInt32(CatwalkPiece / BarPitch); ++Each)
		{
			Bar(Walk, FVector((Each + 0.5) * BarPitch - Half, -BarDepth / 2.0, 0.0), FVector(0.003, BarDepth, CatwalkWidth - 0.02), ESurface::Zinc);
		}

		for (int32 Wire = 0; Wire < 9; ++Wire)
		{
			Bar(Walk, FVector(0.0, -0.004, (Wire - 4) * 0.1), FVector(CatwalkPiece, 0.006, 0.006), ESurface::Zinc);
		}

		for (const double Side : {-1.0, 1.0})
		{
			// The channel that carries it, the toe board on it and the two rails on their posts.
			const double Z = Side * (Edge + 0.03);
			Bar(Walk, FVector(0.0, -Channel / 2.0, Z), FVector(CatwalkPiece, Channel, 0.008), ESurface::RoofSteel);
			Bar(Walk, FVector(0.0, -0.004, Z - Side * 0.025), FVector(CatwalkPiece, 0.008, 0.05), ESurface::RoofSteel);
			Bar(Walk, FVector(0.0, -Channel + 0.004, Z - Side * 0.025), FVector(CatwalkPiece, 0.008, 0.05), ESurface::RoofSteel);

			// Where another way joins at the far end, the toe board and the rails stop at a post beside it.
			const bool bOpens = Side > 0.0 ? bOpensToFront : bOpensToBack;
			const double Stop = bOpens ? Half - Opening : Half;
			Bar(Walk, FVector((Stop - Half) / 2.0, 0.055, Z), FVector(Stop + Half, 0.1, 0.004), ESurface::Zinc);

			for (const double Height : RailHeights)
			{
				Walk.Rod(FVector(-Half, Height, Z), FVector(Stop, Height, Z), HandrailRadius, Zinc);
			}

			if (bOpens)
			{
				Bar(Walk, FVector(Stop - 0.025, GuardHeight / 2.0 - 0.05, Z), FVector(0.05, GuardHeight, 0.01), ESurface::Zinc);
			}

			for (const double Post : {-0.5, 0.5})
			{
				Bar(Walk, FVector(Post * Half, GuardHeight / 2.0 - 0.05, Z), FVector(0.05, GuardHeight, 0.01), ESurface::Zinc);
			}

			// The hanger from the purlins, a flat bolted to the channel.
			Bar(Walk, FVector(0.0, (ToPurlins - Channel) / 2.0, Z + Side * 0.012), FVector(0.06, ToPurlins + Channel, 0.012), ESurface::RoofSteel);
		}

		// The bearer under it, and the tray that hangs from the bearer with the lamps' and the rigging's cables in it.
		Bar(Walk, FVector(0.0, -Channel - 0.05, 0.0), FVector(0.06, 0.1, CatwalkWidth + 0.14), ESurface::RoofSteel);
		constexpr double Tray = -0.42;
		constexpr double TrayWidth = 0.4;
		Bar(Walk, FVector(0.0, Tray, 0.0), FVector(CatwalkPiece, 0.002, TrayWidth), ESurface::Zinc);

		for (const double Side : {-1.0, 1.0})
		{
			Bar(Walk, FVector(0.0, Tray + 0.03, Side * TrayWidth / 2.0), FVector(CatwalkPiece, 0.06, 0.002), ESurface::Zinc);
			Bar(Walk, FVector(0.0, (Tray - Channel) / 2.0, Side * TrayWidth / 2.0), FVector(0.03, -Tray - Channel, 0.004), ESurface::Zinc);
		}

		constexpr double Radii[] = {0.022, 0.014, 0.03, 0.018, 0.012, 0.026, 0.016};
		double Across = -TrayWidth / 2.0 + 0.02;

		for (const double Radius : Radii)
		{
			Across += Radius;
			Walk.Rod(FVector(-Half, Tray + 0.002 + Radius, Across), FVector(Half, Tray + 0.002 + Radius, Across), Radius, static_cast<int32>(ESurface::Black));
			Across += Radius + 0.006;
		}

		return Walk;
	}

	FPlanModel HouseLight()
	{
		constexpr int32 Black = static_cast<int32>(ESurface::Black);
		FPlanModel Lamp = FPlanModel::ForStructure();

		// The spun reflector with its rolled rim, open downward over the glass, and the finned driver on top.
		const TArray<FVector2D> Reflector = {{0.0, 0.17}, {0.09, 0.17}, {0.13, 0.15}, {0.2, 0.06}, {0.225, 0.0}, {0.232, 0.0}, {0.232, 0.008}, {0.208, 0.066}, {0.137, 0.158}, {0.092, 0.178}, {0.0, 0.178}};
		Lamp.Turned(FVector(0.0, -0.01, 0.0), FVector::YAxisVector, Reflector, Black);
		Lamp.Drum(FVector(0.0, 0.012, 0.0), FVector::YAxisVector, 0.212, 0.008, 0.003, static_cast<int32>(ESurface::Door));

		for (int32 Fin = 0; Fin < 9; ++Fin)
		{
			Bar(Lamp, FVector((Fin - 4) * 0.02, 0.215, 0.0), FVector(0.004, 0.08, 0.17), ESurface::Black);
		}

		Bar(Lamp, FVector(0.0, 0.265, 0.0), FVector(0.2, 0.02, 0.18), ESurface::Black);
		Lamp.Ring(FVector(0.0, 0.3, 0.0), FVector::XAxisVector, 0.02, 0.005, static_cast<int32>(ESurface::Zinc));

		return Lamp;
	}

	FPlanModel BalconyLight()
	{
		constexpr double Length = 1.2;
		FPlanModel Batten = FPlanModel::ForStructure();
		Batten.Block(FVector(0.0, 0.045, 0.0), FVector(0.07, 0.06, Length), 0.004, static_cast<int32>(ESurface::Black));
		// Its cover, as dark in a show as the lamps behind it.
		Batten.Block(FVector(0.0, 0.01, 0.0), FVector(0.056, 0.02, Length - 0.03), 0.008, static_cast<int32>(ESurface::Door));

		return Batten;
	}

	FPlanModel HouseLightLens()
	{
		FPlanModel Lens = FPlanModel::ForStructure();
		Lens.Drum(FVector(0.0, 0.002, 0.0), FVector::YAxisVector, 0.2, 0.008, 0.002, static_cast<int32>(ESurface::LampLens));

		return Lens;
	}

	FPlanModel BalconyLightLens()
	{
		FPlanModel Lens = FPlanModel::ForStructure();
		Bar(Lens, FVector(0.0, -0.003, 0.0), FVector(0.05, 0.006, 1.15), ESurface::LampLens);

		return Lens;
	}

	FPlanModel Duct(const ESurface Surface)
	{
		constexpr double Radius = DuctDiameter / 2.0;
		constexpr double SeamPitch = 0.15;
		constexpr double Seam = 0.007;
		const int32 Seams = FMath::RoundToInt32(DuctPiece / SeamPitch);
		const double Hang = DeckHeight - 0.3 - DuctHeight;
		FPlanModel Pipe = FPlanModel::ForStructure();
		TArray<FVector2D> Profile;

		// The folded seam that winds round spiral duct stands off it as a rib every 15 cm.
		for (int32 Each = 0; Each < Seams; ++Each)
		{
			const double At = (Each + 0.5) * SeamPitch;
			Profile.Append({FVector2D(Radius, At - 0.5 * SeamPitch), FVector2D(Radius, At - 0.012), FVector2D(Radius + Seam, At), FVector2D(Radius, At + 0.012)});
		}

		Profile.Add(FVector2D(Radius, DuctPiece));
		Pipe.Turned(FVector(0.0, 0.0, -DuctPiece / 2.0), FVector::ZAxisVector, Profile, static_cast<int32>(Surface));

		// The slip joint to the next length, and the strap that hangs them both from the purlins.
		const TArray<FVector2D> Joint = {{Radius, -0.07}, {Radius + 0.012, -0.066}, {Radius + 0.012, -0.012}, {Radius + 0.022, 0.0}, {Radius + 0.012, 0.012}, {Radius + 0.012, 0.066}, {Radius, 0.07}};
		Pipe.Turned(FVector(0.0, 0.0, DuctPiece / 2.0), FVector::ZAxisVector, Joint, static_cast<int32>(Surface));
		const TArray<FVector2D> Strap = {{Radius + 0.002, -0.02}, {Radius + 0.012, -0.02}, {Radius + 0.012, 0.02}, {Radius + 0.002, 0.02}};
		Pipe.Turned(FVector::ZeroVector, FVector::ZAxisVector, Strap, static_cast<int32>(ESurface::Zinc));

		for (const double Side : {-1.0, 1.0})
		{
			Pipe.Rod(FVector(Side * (Radius + 0.02), 0.0, 0.0), FVector(Side * (Radius + 0.02), Hang, 0.0), 0.007, static_cast<int32>(ESurface::Zinc));
		}

		return Pipe;
	}

	FPlanModel DuctNozzle(const ESurface Surface)
	{
		FPlanModel Nozzle = FPlanModel::ForStructure();
		// A jet nozzle turned down and out toward the seats: its collar in the duct, its ball and its mouth.
		const FVector Out = FVector(-0.62, -0.78, 0.0).GetSafeNormal();
		const TArray<FVector2D> Profile = {{0.24, 0.0}, {0.24, 0.1}, {0.27, 0.105}, {0.27, 0.13}, {0.2, 0.17}, {0.16, 0.24}, {0.15, 0.32}, {0.165, 0.34}, {0.15, 0.345}, {0.135, 0.3}, {0.14, 0.2}, {0.0, 0.16}};
		Nozzle.Turned(0.94 * DuctDiameter / 2.0 * Out, Out, Profile, static_cast<int32>(Surface));

		return Nozzle;
	}

	FPlanModel SprinklerBranch()
	{
		constexpr double Pipe = 0.021;
		constexpr double HeadSpacing = 3.0;
		const double Half = VenueLayout::HallLength / 2.0;
		const double Height = DeckHeight - 0.3 - 0.12;
		FPlanModel Branch = FPlanModel::ForStructure();
		Branch.Rod(FVector(0.0, Height, -Half + 0.3), FVector(0.0, Height, Half - 0.3), Pipe, static_cast<int32>(ESurface::Zinc));

		for (int32 Head = 0; Head < FMath::RoundToInt32(VenueLayout::HallLength / HeadSpacing); ++Head)
		{
			const FVector At(0.0, Height, (Head + 0.5) * HeadSpacing - Half);
			Bar(Branch, At - FVector(0.0, 0.055, 0.0), FVector(0.024, 0.07, 0.024), ESurface::Zinc);
			Branch.Drum(At - FVector(0.0, 0.1, 0.0), FVector::YAxisVector, 0.028, 0.004, 0.001, static_cast<int32>(ESurface::Zinc));
			// The clip that holds the pipe to the purlin.
			Bar(Branch, At + FVector(0.0, 0.06, 0.9), FVector(0.03, 0.13, 0.004), ESurface::Zinc);
		}

		return Branch;
	}
}
