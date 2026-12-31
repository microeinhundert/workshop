#include "Smoke/SmokeFrame.h"

#include "Algo/Sort.h"

#include "EffectDevices.h"
#include "Light/FrameLight.h"
#include "PropsLayout.h"
#include "ScreenAtlas.h"
#include "ScreenLuminance.h"
#include "StageHaze.h"
#include "StrobeField.h"
#include "VenueLayout.h"

namespace Perihelion::SmokeAir
{
	namespace
	{
		using namespace StageSmokeLayout;

		/**
		 * The low corner of the smoke's air.
		 */
		const FVector AirLow(SmokeLow[0], SmokeLow[1], SmokeLow[2]);

		/**
		 * Its size.
		 */
		const FVector AirSpan(SmokeSpan[0], SmokeSpan[1], SmokeSpan[2]);

		/**
		 * The bits that hold where a list begins; the rest hold how many it has.
		 */
		constexpr uint32 FirstBits = 20;

		/**
		 * The most puffs a list holds.
		 */
		constexpr uint32 MostListed = (1U << (32 - FirstBits)) - 1U;

		/**
		 * The box a puff's smoke lies in.
		 */
		FBox BoxOf(const FSmokePuffData& Puff)
		{
			const FVector Axis(Puff.Axis);
			const FVector Squared = Axis * Axis;
			const FVector Reach = SmokePuffReach * FVector(FMath::Sqrt(FMath::Square(Puff.Across) * (1.0 - Squared.X) + FMath::Square(Puff.Along) * Squared.X), FMath::Sqrt(FMath::Square(Puff.Across) * (1.0 - Squared.Y) + FMath::Square(Puff.Along) * Squared.Y),
													   FMath::Sqrt(FMath::Square(Puff.Across) * (1.0 - Squared.Z) + FMath::Square(Puff.Along) * Squared.Z));
			return FBox(FVector(Puff.Middle) - Reach, FVector(Puff.Middle) + Reach);
		}

		/**
		 * The first and the last cell of a grid over the air that a box reaches
		 * into along each axis; the last before the first where it lies outside.
		 */
		TPair<FIntVector, FIntVector> CellsOf(const FBox& Box, const FIntVector& Cells)
		{
			const FVector First = (Box.Min - AirLow) / AirSpan * FVector(Cells);
			const FVector Last = (Box.Max - AirLow) / AirSpan * FVector(Cells);

			return {FIntVector(FMath::Max(FMath::FloorToInt32(First.X), 0), FMath::Max(FMath::FloorToInt32(First.Y), 0), FMath::Max(FMath::FloorToInt32(First.Z), 0)),
				FIntVector(FMath::Min(FMath::FloorToInt32(Last.X), Cells.X - 1), FMath::Min(FMath::FloorToInt32(Last.Y), Cells.Y - 1), FMath::Min(FMath::FloorToInt32(Last.Z), Cells.Z - 1))};
		}

		/**
		 * Lists the puffs a grid's cells hold behind what is listed already: counts
		 * them, lays the lists one after another and fills them in the puffs' order.
		 */
		TArray<uint32> ListIn(const FIntVector& Cells, const TConstArrayView<FSmokePuffData> Puffs, const TFunctionRef<bool(const FSmokePuffData&)>& IsListed, TArray<uint32>& Listed)
		{
			TArray<uint32> Counts;
			Counts.SetNumZeroed(Cells.X * Cells.Y * Cells.Z);

			/**
			 * Visits every cell each of the puffs reaches into.
			 */
			const auto ForEachCell = [&Cells, Puffs, &IsListed](const TFunctionRef<void(int32 Cell, int32 Puff)>& Visit) {
				for (int32 Puff = 0; Puff < Puffs.Num(); ++Puff)
				{
					if (!IsListed(Puffs[Puff]))
					{
						continue;
					}

					const auto [First, Last] = CellsOf(BoxOf(Puffs[Puff]), Cells);

					for (int32 Z = First.Z; Z <= Last.Z; ++Z)
					{
						for (int32 Y = First.Y; Y <= Last.Y; ++Y)
						{
							for (int32 X = First.X; X <= Last.X; ++X)
							{
								Visit((Z * Cells.Y + Y) * Cells.X + X, Puff);
							}
						}
					}
				}
			};

			ForEachCell([&Counts](const int32 Cell, int32 /*Puff*/) {
				Counts[Cell] = FMath::Min(Counts[Cell] + 1U, MostListed);
			});

			TArray<uint32> Heads;
			Heads.SetNumUninitialized(Counts.Num());
			uint32 First = Listed.Num();

			for (int32 Cell = 0; Cell < Counts.Num(); ++Cell)
			{
				Heads[Cell] = First;
				First += Counts[Cell];
			}

			checkf(First < 1U << FirstBits, TEXT("The smoke's lists fit the bits that say where they begin."));
			Listed.SetNumUninitialized(static_cast<int32>(First));
			TArray<uint32> Filled;
			Filled.SetNumZeroed(Counts.Num());

			ForEachCell([&Heads, &Counts, &Filled, &Listed](const int32 Cell, const int32 Puff) {
				if (Filled[Cell] < Counts[Cell])
				{
					Listed[static_cast<int32>(Heads[Cell] + Filled[Cell]++)] = Puff;
				}
			});

			for (int32 Cell = 0; Cell < Counts.Num(); ++Cell)
			{
				Heads[Cell] = Counts[Cell] > 0 ? Heads[Cell] | Counts[Cell] << FirstBits : 0U;
			}

			return Heads;
		}

		/**
		 * How many rays a group of the pass follows.
		 */
		constexpr int32 RaysPerGroup = 64;

		/**
		 * Two counts of texels in one number, as the shaders read them.
		 */
		uint32 Packed(const FIntPoint& Texels)
		{
			return static_cast<uint32>(Texels.X) | static_cast<uint32>(Texels.Y) << 16U;
		}

		/**
		 * A colour's channels as the shaders take them.
		 */
		FVector3f Channels(const FLinearColor& Color)
		{
			return FVector3f(Color.R, Color.G, Color.B);
		}

		/**
		 * Has the smoke of a frame follow a light's rays as well, in as many groups as they fill.
		 */
		void Follow(FSmokeFrame& Frame, const FLightRays& Light)
		{
			for (int32 From = 0; From < Light.Size.X * Light.Size.Y; From += RaysPerGroup)
			{
				Frame.Groups.Emplace(Frame.Rays.Num(), From);
			}

			Frame.Rays.Add({.Start = FVector3f(Light.Start), .Texel = Packed(Light.Texel), .First = FVector3f(Light.First), .Size = Packed(Light.Size), .Across = FVector3f(Light.Across), .Begins = static_cast<float>(Light.Begins), .Up = FVector3f(Light.Up)});
		}

		/**
		 * Adds a screen's regions, so many across and up.
		 */
		void AddRegions(TArray<FSmokeRegion>& Regions, const ScreenAtlas::FFace& Face, const FIntPoint& Cells)
		{
			const VenueLayout::FPanel& Panel = Face.Panel;
			const double Wide = Panel.Width / Cells.X;
			const double High = Panel.Height / Cells.Y;

			for (int32 Across = 0; Across < Cells.X; ++Across)
			{
				for (int32 Up = 0; Up < Cells.Y; ++Up)
				{
					const FVector Offset((Across + 0.5) * Wide - Panel.Width / 2.0, (Up + 0.5) * High - Panel.Height / 2.0, 0.0);
					Regions.Add({.Place = FVector3f(Panel.Centre + Offset), .Wide = static_cast<float>(Wide), .High = static_cast<float>(High), .OnAtlas = FVector2f(ScreenAtlas::CoordinatesAt(Face, FVector2D(Offset)))});
				}
			}
		}
	}

	FSmokeFrame FrameOf(const FShowFrame& Frame, const UPerihelionFrameLight& Light, const FTransform& Stage)
	{
		const float Haze = static_cast<float>(StageHaze::Share());
		FSmokeFrame Hung;
		Hung.Lists = ListsOf(Light.Smoke());

		for (const FLightRays& Rays : Light.LaserRays())
		{
			Follow(Hung, Rays);
		}

		for (const FShownHead& Head : Light.Heads())
		{
			if (Head.Light.bIsLit)
			{
				Follow(Hung, Head.Rays);
			}
		}

		for (const JetLights::FJetLight& Head : Light.LitHeads())
		{
			Hung.Lights.Add({.Apex = FVector3f(Head.Beam.Apex),
				.TanField = static_cast<float>(Head.Beam.TanHalfAngle),
				.Axis = FVector3f(Head.Beam.Axis),
				.Start = static_cast<float>(Head.Beam.Start),
				.Candelas = Channels(Head.Candelas) * static_cast<float>(Head.Passes),
				.FlatShare = static_cast<float>(Head.FlatShare),
				.Right = FVector3f(Head.Image.Right),
				.Texel = Packed(Light.Heads()[Head.Head].Rays.Texel)});
		}

		Hung.Lights.Append(FiresOf(Frame));
		Hung.Lights.Append(FlashesOf(Frame, Hung.Lists.Bounds.GetCenter()));
		Hung.HallNits = Light.HallNits();
		Hung.WhiteNits = ScreenLuminance::LedWall * static_cast<float>(Frame.Show.Screens.WallLevel);
		Hung.HazeDensities = StageHaze::Densities * Haze;
		Hung.BeamExtinction = static_cast<float>(StageHaze::BeamExtinction) * Haze;
		Hung.Seconds = static_cast<float>(Frame.Show.Clock.Seconds);
		Hung.Stage = Stage;

		return Hung;
	}

	FSmokeLists ListsOf(const TConstArrayView<SmokePlume::FPuff> Puffs)
	{
		FSmokeLists Lists;
		Lists.Puffs.Reserve(Puffs.Num());

		for (const SmokePlume::FPuff& Puff : Puffs)
		{
			const FSmokePuffData& Data = Lists.Puffs.Add_GetRef({.Middle = FVector3f(Puff.Middle),
				.Across = static_cast<float>(Puff.Across),
				.Axis = FVector3f(Puff.Axis),
				.Along = static_cast<float>(Puff.Along),
				.Extinction = static_cast<float>(Puff.Extinction),
				.Torn = static_cast<float>(Puff.Torn),
				.Pattern = static_cast<float>(Puff.Pattern),
				.Age = static_cast<float>(Puff.AgeSeconds),
				.Passed = static_cast<float>(Puff.Passed)});
			Lists.Bounds += BoxOf(Data);
		}

		if (Lists.Puffs.IsEmpty())
		{
			return Lists;
		}

		Lists.Bounds = Lists.Bounds.Overlap(FBox(AirLow, AirLow + AirSpan));
		// The first puff of a brick's list says how small the steps through it have to be.
		Algo::SortBy(Lists.Puffs, &FSmokePuffData::Across);
		Lists.Bricks = ListIn(FIntVector(SmokeBricks[0], SmokeBricks[1], SmokeBricks[2]), Lists.Puffs, [](const FSmokePuffData& Puff) {
			return Puff.Across < SmokeWideAt;
		}, Lists.Listed);
		Lists.Tiles = ListIn(FIntVector(SmokeTiles[0], SmokeTiles[1], SmokeTiles[2]), Lists.Puffs, [](const FSmokePuffData& Puff) {
			return Puff.Across > SmokeWideFrom;
		}, Lists.Listed);

		return Lists;
	}

	TArray<FSmokeLight> FiresOf(const FShowFrame& Frame)
	{
		const TArray<FVector> Units = PropsLayout::PyroJets();
		TArray<FSmokeLight> Fires;

		/**
		 * Adds a light from over a flame unit, where it shines at all.
		 */
		const auto Add = [&Fires, &Units](const int32 Unit, const double Up, const double Lumens, const double Kelvin) {
			if (Lumens > 0.0 && Units.IsValidIndex(Unit))
			{
				const FLinearColor Candelas = EffectDevices::BlackBodyColor(Kelvin) * static_cast<float>(Lumens / (4.0 * UE_DOUBLE_PI));
				Fires.Add({.Apex = FVector3f(Units[Unit] + FVector(0.0, Up, 0.0)), .Candelas = FVector3f(Candelas.R, Candelas.G, Candelas.B)});
			}
		};

		for (int32 Unit = 0; Unit < FlameUnitCount; ++Unit)
		{
			const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(Frame.Show.Effects.Devices.FlameUnits[Unit]);
			Add(Unit, EffectDevices::FlameUnit.OutletHeightMetres + Burn.MiddleMetres, Burn.LuminousFlux, EffectDevices::FlameUnit.SootKelvin);
			const FSparkMachineState& Fountain = Frame.Show.Effects.Devices.SparkMachines[Unit];
			Add(Unit, EffectDevices::SparkMachine.OutletHeightMetres + EffectDevices::FountainMiddleAt(Fountain), EffectDevices::FountainFluxAt(Fountain), EffectDevices::SparkMachine.BurningKelvin);
		}

		return Fires;
	}

	TArray<FSmokeLight> FlashesOf(const FShowFrame& Frame, const TOptional<FVector>& Toward)
	{
		TArray<FSmokeLight> Flashes;

		// Three to a row: with every head and fire of the stage lit they are as many as the smoke's pass can take.
		for (const StrobeField::FZone& Zone : StrobeField::ZonesOf(3))
		{
			const StrobeField::FZoneLight Light = StrobeField::LightOf(Zone, Frame.Strobes);
			const double Fan = Toward ? StrobeField::FanToward(Light.bIsBars ? StrobeField::BarFan : StrobeField::PlateFan, *Toward - Zone.Middle) : 1.0;
			const FLinearColor Candelas = Light.Candelas * static_cast<float>(Fan);

			if (Candelas.GetLuminance() >= 1.0f)
			{
				Flashes.Add({.Apex = FVector3f(Zone.Middle), .Candelas = FVector3f(Candelas.R, Candelas.G, Candelas.B)});
			}
		}

		return Flashes;
	}

	TConstArrayView<FSmokeRegion> ScreenRegions()
	{
		static const TArray<FSmokeRegion> Regions = [] {
			TArray<FSmokeRegion> Laid;
			const TConstArrayView<ScreenAtlas::FFace> Faces = ScreenAtlas::Faces();
			AddRegions(Laid, Faces[0], FIntPoint(6, 4));

			for (const ScreenAtlas::FFace& Wing : Faces.Slice(1, VenueLayout::Wings().Num()))
			{
				AddRegions(Laid, Wing, FIntPoint(1, 4));
			}

			checkf(Laid.Num() == SmokeWallRegions, TEXT("The shader's count of the screens' regions is theirs."));
			return Laid;
		}();

		return Regions;
	}
}
