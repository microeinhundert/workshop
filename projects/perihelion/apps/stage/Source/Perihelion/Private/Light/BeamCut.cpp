#include "BeamCut.h"

#include "StageHaze.h"

namespace Perihelion::BeamCut
{
	namespace
	{
		/**
		 * How many radii from its middle a plume's fog reaches before it has faded to a ten-thousandth.
		 */
		constexpr double FogReach = 2.1;

		/**
		 * How many places along a beam's way through a plume its fog is read at.
		 */
		constexpr int32 Steps = 24;

		/**
		 * How many ways through the field a beam is followed on: one down its axis and the rest round it.
		 */
		constexpr int32 Ways = 7;

		/**
		 * How far from the axis the ways round it lie, over the field's radius: with the one down the middle they stand
		 * for equal parts of the field.
		 */
		constexpr double WayRadius = 0.65;

		/**
		 * The shares of a plume's whole take at which its cut counts as begun and as done.
		 */
		constexpr double Begun = 0.05;

		/**
		 * The share of the take at which the cut counts as done.
		 */
		constexpr double Done = 0.95;

		/**
		 * The share of a beam's light under which a plume's take is not worth a cut.
		 */
		constexpr double Unseen = 0.005;

		/**
		 * A plume's extinction at a point, per metre, as `PlumeBlock` describes it: its stem's and its cap's.
		 */
		double ExtinctionAt(const PlumeBlock::FPlume& Plume, const FVector& Point)
		{
			double Extinction = 0.0;
			const FVector FromFoot = Point - Plume.StemBase;

			if (Plume.StemExtinction > 0.0 && FromFoot.Y >= 0.0 && FromFoot.Y <= Plume.StemLength)
			{
				const double Radius = Plume.StemRadius + Plume.StemSpread * FromFoot.Y;
				const double Across = (FMath::Square(FromFoot.X) + FMath::Square(FromFoot.Z)) / FMath::Square(Radius);
				Extinction += Plume.StemExtinction * FMath::Square(Plume.StemRadius / Radius) / (1.0 - FromFoot.Y / Plume.StallLength) * FMath::Exp(-2.0 * Across);
			}

			if (Plume.CapExtinction > 0.0)
			{
				const FVector FromCap = (Point - Plume.CapCentre) / FVector(Plume.CapRadius, Plume.CapHalfHeight, Plume.CapRadius);
				Extinction += Plume.CapExtinction * FMath::Exp(-2.0 * FromCap.SizeSquared());
			}

			return Extinction;
		}

		/**
		 * The sphere that holds a plume's fog.
		 */
		FSphere BoundsOf(const PlumeBlock::FPlume& Plume)
		{
			FBox Box(ForceInit);

			if (Plume.StemExtinction > 0.0)
			{
				const FVector Side(FogReach * (Plume.StemRadius + Plume.StemSpread * Plume.StemLength), 0.0, FogReach * (Plume.StemRadius + Plume.StemSpread * Plume.StemLength));
				Box += FBox(Plume.StemBase - Side, Plume.StemBase + Side + FVector(0.0, Plume.StemLength, 0.0));
			}

			if (Plume.CapExtinction > 0.0)
			{
				const FVector Reach = FogReach * FVector(Plume.CapRadius, Plume.CapHalfHeight, Plume.CapRadius);
				Box += FBox(Plume.CapCentre - Reach, Plume.CapCentre + Reach);
			}

			return Box.IsValid != 0 ? FSphere(Box.GetCenter(), Box.GetExtent().Length()) : FSphere(ForceInit);
		}

		/**
		 * What one plume takes out of a beam.
		 */
		FBeamCut CutByOne(const PlumeBlock::FPlume& Plume, const RigLights::FHeadBeam& Beam)
		{
			const FSphere Bounds = BoundsOf(Plume);
			const double Nearest = (Bounds.Center - Beam.Apex) | Beam.Axis;
			const double Off = (Bounds.Center - Beam.Apex - Nearest * Beam.Axis).Length();
			const double From = FMath::Max(Nearest - Bounds.W, Beam.Start);
			const double To = FMath::Min(Nearest + Bounds.W, Beam.End);

			if (Bounds.W <= 0.0 || From >= To || Off > Bounds.W + To * Beam.TanHalfAngle)
			{
				return {};
			}

			FVector Side;
			FVector Up;
			Beam.Axis.FindBestAxisVectors(Side, Up);
			const double Step = (To - From) / Steps;
			double Depths[Ways] = {};
			double Taken[Steps] = {};
			double Passes = 1.0;

			for (int32 Place = 0; Place < Steps; ++Place)
			{
				const double Along = From + (Place + 0.5) * Step;
				double Sum = 0.0;

				for (int32 Way = 0; Way < Ways; ++Way)
				{
					const double Turn = UE_DOUBLE_TWO_PI * Way / (Ways - 1);
					const FVector Around = Way == 0 ? FVector::ZeroVector : WayRadius * Along * Beam.TanHalfAngle * (FMath::Cos(Turn) * Side + FMath::Sin(Turn) * Up);
					Depths[Way] += ExtinctionAt(Plume, Beam.Apex + Along * Beam.Axis + Around) * Step;
					Sum += FMath::Exp(-Depths[Way]);
				}

				Passes = Sum / Ways;
				Taken[Place] = 1.0 - Passes;
			}

			const double Take = 1.0 - Passes;

			if (Take < Unseen)
			{
				return {};
			}

			FBeamCut Cut = {.From = From, .To = To, .Passes = Passes};

			for (int32 Place = Steps - 1; Place >= 0; --Place)
			{
				const double Along = From + (Place + 1.0) * Step;
				Cut.To = Taken[Place] >= Done * Take ? Along : Cut.To;
				Cut.From = Taken[Place] >= Begun * Take ? Along - Step : Cut.From;
			}

			return Cut;
		}
	}

	FBeamCut CutBy(const TConstArrayView<PlumeBlock::FPlume> Plumes, const RigLights::FHeadBeam& Beam)
	{
		FBeamCut Whole;

		for (const PlumeBlock::FPlume& Plume : Plumes)
		{
			const FBeamCut One = CutByOne(Plume, Beam);

			if (One.Passes < 1.0)
			{
				Whole.From = Whole.Passes < 1.0 ? FMath::Min(Whole.From, One.From) : One.From;
				Whole.To = FMath::Max(Whole.To, One.To);
				Whole.Passes *= One.Passes;
			}
		}

		return Whole;
	}

	TArray<FSmokeCloud> CloudsOf(const TConstArrayView<SmokePlume::FPuff> Smoke)
	{
		// Puffs that left one machine one after another lie near one another, so a few of them together make a small
		// ball.
		constexpr int32 MostPuffs = 12;
		constexpr double LeastAcross = 0.1;
		constexpr double Reach = 2.5;
		TArray<FSmokeCloud> Clouds;
		FBox Box(ForceInit);

		/**
		 * Closes the last stretch with the ball round its box.
		 */
		const auto Close = [&Clouds, &Box]() {
			if (Box.IsValid != 0)
			{
				Clouds.Last().Bounds = FSphere(Box.GetCenter(), Box.GetExtent().Size());
				Box.Init();
			}
		};

		for (const SmokePlume::FPuff& Puff : Smoke)
		{
			if (Puff.Across < LeastAcross)
			{
				continue;
			}

			if (Clouds.IsEmpty() || Clouds.Last().Puffs.Num() >= MostPuffs)
			{
				Close();
				Clouds.AddDefaulted();
			}

			Clouds.Last().Puffs.Add(Puff);
			Box += FBox::BuildAABB(Puff.Middle, FVector(Reach * FMath::Max(Puff.Across, Puff.Along)));
		}

		Close();
		return Clouds;
	}

	double PassesSmoke(const TConstArrayView<FSmokeCloud> Clouds, const RigLights::FHeadBeam& Beam)
	{
		// The light a droplet throws a few degrees aside stays in the beam, so a beam loses what the haze's own law
		// says.
		const double Strays = 1.0 - StageHaze::ForwardScattering;
		FVector Side;
		FVector Up;
		Beam.Axis.FindBestAxisVectors(Side, Up);
		double Depths[Ways] = {};
		bool bIsCrossed = false;

		for (const FSmokeCloud& Cloud : Clouds)
		{
			const FVector ToCloud = Cloud.Bounds.Center - Beam.Apex;
			const double Along = ToCloud | Beam.Axis;

			if (Along + Cloud.Bounds.W < Beam.Start || Along - Cloud.Bounds.W > Beam.End || (ToCloud - Along * Beam.Axis).Size() > Cloud.Bounds.W + FMath::Max(Along, 0.0) * Beam.TanHalfAngle)
			{
				continue;
			}

			bIsCrossed = true;

			for (int32 Way = 0; Way < Ways; ++Way)
			{
				const double Turn = UE_DOUBLE_TWO_PI * Way / (Ways - 1);
				const FVector Toward = Beam.Axis + (Way == 0 ? FVector::ZeroVector : WayRadius * Beam.TanHalfAngle * (FMath::Cos(Turn) * Side + FMath::Sin(Turn) * Up));
				Depths[Way] += SmokePlume::DepthBetween(Cloud.Puffs, Beam.Apex + Beam.Start * Toward, Beam.Apex + Beam.End * Toward);
			}
		}

		if (!bIsCrossed)
		{
			return 1.0;
		}

		double Sum = 0.0;

		for (const double Depth : Depths)
		{
			Sum += FMath::Exp(-Strays * Depth);
		}

		return Sum / Ways;
	}
}
