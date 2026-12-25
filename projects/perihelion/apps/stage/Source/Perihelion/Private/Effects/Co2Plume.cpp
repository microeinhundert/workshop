#include "Co2Plume.h"

namespace Perihelion::Co2Plume
{
	namespace
	{
		/**
		 * The volume of a ball of radius one whose density falls as (1 - r²)² from its centre, as a share of its
		 * centre's: 32 π / 105.
		 */
		constexpr double BallVolume = 32.0 * UE_DOUBLE_PI / 105.0;

		/**
		 * How far through its life a puff's last fog begins to go, so that none is there as it ends.
		 */
		constexpr double GoingShare = 0.8;

		/**
		 * The share of the snow that is the stream's at an age: the stem's until the column stalls, the head's from
		 * there.
		 */
		double SnowShareOf(const FPuffStream& Stream, const double AgeSeconds)
		{
			const double HeadShare = FMath::SmoothStep(StallingSeconds.Low, StallingSeconds.High, AgeSeconds);
			return Stream.bIsHead ? HeadShare : 1.0 - HeadShare;
		}

		/**
		 * The share of the snow that is still there at an age: all of it until it has mixed with the air, then less as
		 * it sublimes, and none by the end of its life.
		 */
		double SnowLeftAt(const double AgeSeconds)
		{
			const EffectDevices::FCo2JetPersonality& Jet = EffectDevices::Co2Jet;
			const double Thinned = FMath::Exp(-FMath::Max(0.0, AgeSeconds - Jet.MixingSeconds) / Jet.ThinningSeconds);

			return Thinned * (1.0 - FMath::SmoothStep(GoingShare, 1.0, AgeSeconds / Jet.LingerSeconds));
		}
	}

	FPuff PuffAt(const FPuffStream& Stream, const double AgeSeconds)
	{
		const EffectDevices::FCo2JetPersonality& Jet = EffectDevices::Co2Jet;
		const double ExitSpeed = Jet.ExitSpeed * Stream.SpeedShares.Middle();
		const double Slowed = FMath::Exp(-Jet.Drag * AgeSeconds);
		const double Travelled = 1.0 - Slowed;

		FPuff Puff;
		Puff.HeightMetres = (ExitSpeed + Jet.SinkSpeed) * Travelled / Jet.Drag - Jet.SinkSpeed * AgeSeconds;
		Puff.RiseSpeed = (ExitSpeed + Jet.SinkSpeed) * Slowed - Jet.SinkSpeed;
		Puff.RadiusMetres = FMath::Lerp(Jet.NozzleRadiusMetres, Jet.StalledRadiusMetres, Travelled) + Jet.HangingSpreadSpeed * AgeSeconds;
		Puff.Stretch = FMath::Lerp(1.0, Stream.NozzleStretch, Slowed);
		Puff.SnowLeft = SnowLeftAt(AgeSeconds);
		Puff.HiddenSquareMetres = HiddenSquareMetresPerSecond() / Stream.PuffsPerSecond * SnowShareOf(Stream, AgeSeconds) * Puff.SnowLeft;
		Puff.Extinction = Puff.HiddenSquareMetres / (BallVolume * FMath::Cube(Puff.RadiusMetres) * Puff.Stretch);

		return Puff;
	}

	double HiddenSquareMetresPerSecond()
	{
		const EffectDevices::FCo2JetPersonality& Jet = EffectDevices::Co2Jet;
		return Jet.LiquidKilogramsPerSecond * Jet.SnowShare * Jet.SnowExtinctionSquareMetresPerKilogram;
	}
}
