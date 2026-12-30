#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

/**
 * What a sound is computed from: noise, filters, tones, chords, and the track its pieces are laid on. All of it is a
 * function of the sample's place alone, so the same pieces give the same samples.
 */
namespace Perihelion::SynthParts
{
	/**
	 * How many frames a second is computed at: the rate the stage's sound is rendered at.
	 */
	inline constexpr int32 SampleRate = 48000;

	/**
	 * The channels of a track: a left and a right one.
	 */
	inline constexpr int32 Channels = 2;

	/**
	 * How far a moment is on the way from one to another, 0 to 1, eased at both ends.
	 */
	double Way(double At, double From, double To);

	/**
	 * A noise that is the same every time: a generator of the
	 * simplest kind, whose numbers depend on nothing but its start.
	 */
	class FNoise
	{
	public:
		/**
		 * A noise that starts at a number.
		 */
		explicit FNoise(uint32 Seed);

		/**
		 * The next sample, -1 to 1.
		 */
		double Next();

	private:
		/**
		 * Where it stands.
		 */
		uint32 State;
	};

	/**
	 * A filter that keeps what is below a tone, or what is above it, gently.
	 */
	class FSlope
	{
	public:
		/**
		 * The next sample of what is below a tone, Hz.
		 */
		double Below(double Sample, double Edge);

		/**
		 * The next sample of what is above it.
		 */
		double Above(double Sample, double Edge);

	private:
		/**
		 * What is below the tone.
		 */
		double Kept = 0.0;
	};

	/**
	 * Such slopes one after another, which keep what is below a tone the more strictly the more they are.
	 */
	template <int32 Count> class TSlopes
	{
	public:
		/**
		 * The next sample of what is below a tone, Hz.
		 */
		double Below(double Sample, const double Edge)
		{
			for (FSlope& Slope : Slopes)
			{
				Sample = Slope.Below(Sample, Edge);
			}

			return Sample;
		}

	private:
		/**
		 * The slopes.
		 */
		TStaticArray<FSlope, Count> Slopes;
	};

	/**
	 * A tone whose pitch may move from sample to sample without a break.
	 */
	class FTone
	{
	public:
		/**
		 * The next sample at a pitch, Hz.
		 */
		double Next(double Pitch);

		/**
		 * The next sample of the same tone as a square wave, hollow and hard.
		 */
		double NextSquare(double Pitch);

	private:
		/**
		 * How far through its swing it is, 0 to 1.
		 */
		double Turns = 0.0;
	};

	/**
	 * A voice of a chord.
	 */
	struct FVoice
	{
		/**
		 * Its pitch, Hz.
		 */
		double Pitch;

		/**
		 * How loud it is, a share of the chord's strongest.
		 */
		double Share;
	};

	/**
	 * A chord of saw waves, rich in overtones, for a filter to take from. Its voices start apart, so none strikes.
	 */
	class FChord
	{
	public:
		/**
		 * A chord of voices for one channel of a track. The right
		 * one is sung a little higher, so that it is heard wide.
		 */
		FChord(TConstArrayView<FVoice> Voices, int32 Channel);

		/**
		 * The next sample, with every voice at so many times its pitch.
		 */
		double Next(double Bent = 1.0);

	private:
		/**
		 * One that sounds.
		 */
		struct FSung
		{
			/**
			 * The voice.
			 */
			FVoice Voice;

			/**
			 * How far through its swing it is, 0 to 1.
			 */
			double Turns = 0.0;
		};

		/**
		 * Those that sound.
		 */
		TArray<FSung> Sung;
	};

	/**
	 * The two channels a sound is laid on, piece by piece, those of a frame side by side.
	 */
	class FTrack
	{
	public:
		/**
		 * A silent one of so many seconds, which goes dark at a moment.
		 */
		FTrack(double Seconds, double InDark);

		/**
		 * Lays a piece on from a moment, so many seconds long: its sample some seconds
		 * into it, and which side it stands on then, 0 for the left to 1 for the right.
		 */
		void Lay(double From, double Seconds, const TFunctionRef<double(double At)>& Sample, const TFunctionRef<double(double At)>& Side);

		/**
		 * Lays a piece on that stands on one side all along, the middle where none is given.
		 */
		void Lay(double From, double Seconds, const TFunctionRef<double(double At)>& Sample, double Side = 0.5);

		/**
		 * Lays a piece on one channel.
		 */
		void LayOn(int32 Channel, double From, double Seconds, const TFunctionRef<double(double At)>& Sample);

		/**
		 * The samples, to be worked on where they lie.
		 */
		TArrayView<double> Laid();

		/**
		 * What was laid on as the samples of a sound, cut into the dark, which is silent to the sample.
		 */
		TArray<float> Cut();

	private:
		/**
		 * The frame it is dark from.
		 */
		int32 Dark;

		/**
		 * The samples.
		 */
		TArray<double> Samples;
	};
}
