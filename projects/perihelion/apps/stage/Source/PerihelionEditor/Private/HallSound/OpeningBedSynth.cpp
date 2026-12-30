#include "HallSound/OpeningBedSynth.h"

namespace Perihelion::OpeningBedSynth
{
	namespace
	{
		/**
		 * The drone's tone, Hz: the one the heart's beat settles on, so the two are one sound.
		 */
		constexpr double Tone = 46.0;

		/**
		 * How long the bed's cut into the dark takes, seconds: short of a click, and gone within the picture's frame.
		 */
		constexpr double CutSeconds = 0.008;

		/**
		 * How long the hit lasts at the most, seconds.
		 */
		constexpr double HitSeconds = 3.6;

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
			explicit FNoise(const uint32 Seed) : State(Seed)
			{
			}

			/**
			 * The next sample, -1 to 1.
			 */
			double Next()
			{
				State = State * 1664525u + 1013904223u;

				return static_cast<double>(State >> 8) / 8388608.0 - 1.0;
			}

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
			double Below(const double Sample, const double Edge)
			{
				Kept += (1.0 - FMath::Exp(-UE_DOUBLE_TWO_PI * Edge / SampleRate)) * (Sample - Kept);

				return Kept;
			}

			/**
			 * The next sample of what is above it.
			 */
			double Above(const double Sample, const double Edge)
			{
				return Sample - Below(Sample, Edge);
			}

		private:
			/**
			 * What is below the tone.
			 */
			double Kept = 0.0;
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
			double Next(const double Pitch)
			{
				Turns = FMath::Frac(Turns + Pitch / SampleRate);

				return FMath::Sin(UE_DOUBLE_TWO_PI * Turns);
			}

		private:
			/**
			 * How far through its swing it is, 0 to 1.
			 */
			double Turns = 0.0;
		};

		/**
		 * How far a moment is on the way from one to another, 0 to 1, eased at both ends.
		 */
		double Way(const double At, const double From, const double To)
		{
			return FMath::SmoothStep(From, To, At);
		}

		/**
		 * Brings samples to a loudest one, as floats.
		 */
		TArray<float> AtPeak(const TConstArrayView<double> Computed, const double Peak)
		{
			double Loudest = 0.0;

			for (const double Sample : Computed)
			{
				Loudest = FMath::Max(Loudest, FMath::Abs(Sample));
			}

			TArray<float> Samples;
			Samples.Reserve(Computed.Num());

			for (const double Sample : Computed)
			{
				Samples.Add(static_cast<float>(Peak * Sample / Loudest));
			}

			return Samples;
		}

		/**
		 * The two channels a bed is laid on, piece by piece, those of a frame side by side.
		 */
		class FTrack
		{
		public:
			/**
			 * A silent one of so many seconds, which goes dark at a moment.
			 */
			FTrack(const double Seconds, const double InDark) : Dark(FMath::RoundToInt32(InDark * SampleRate))
			{
				Samples.SetNumZeroed(FMath::RoundToInt32(Seconds * SampleRate) * Channels);
			}

			/**
			 * Lays a piece on from a moment, so many seconds long: its sample some seconds
			 * into it, and which side it stands on then, 0 for the left to 1 for the right.
			 */
			void Lay(const double From, const double Seconds, const TFunctionRef<double(double At)>& Sample, const TFunctionRef<double(double At)>& Side)
			{
				const int32 First = FMath::RoundToInt32(From * SampleRate);
				const int32 Frames = FMath::Min(FMath::CeilToInt32(Seconds * SampleRate), Dark - First);

				for (int32 Frame = 0; Frame < Frames; ++Frame)
				{
					const double At = static_cast<double>(Frame) / SampleRate;
					const double Value = UE_DOUBLE_SQRT_2 * Sample(At);
					const double Place = Side(At);
					Samples[(First + Frame) * Channels] += FMath::Sqrt(1.0 - Place) * Value;
					Samples[(First + Frame) * Channels + 1] += FMath::Sqrt(Place) * Value;
				}
			}

			/**
			 * Lays a piece on that stands on one side all along, the middle where none is given.
			 */
			void Lay(const double From, const double Seconds, const TFunctionRef<double(double At)>& Sample, const double Side = 0.5)
			{
				Lay(From, Seconds, Sample, [Side](double) {
					return Side;
				});
			}

			/**
			 * Lays a sample on one channel.
			 */
			void Add(const int32 Frame, const int32 Channel, const double Sample)
			{
				if (Frame < Dark)
				{
					Samples[Frame * Channels + Channel] += Sample;
				}
			}

			/**
			 * What was laid on, cut into the dark, which is silent to the sample.
			 */
			const TArray<double>& Cut()
			{
				for (int32 Frame = Dark - FMath::RoundToInt32(CutSeconds * SampleRate); Frame < Dark; ++Frame)
				{
					const double Left = Way(static_cast<double>(Dark - Frame) / SampleRate, 0.0, CutSeconds);
					Samples[Frame * Channels] *= Left;
					Samples[Frame * Channels + 1] *= Left;
				}

				return Samples;
			}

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

		/**
		 * A breath drawn in: a noise that opens and swells up to a moment and is cut there.
		 */
		void LayBreath(FTrack& Track, const double To, const double Seconds, const double Gain)
		{
			FNoise Air(0x5eed0011u);
			FSlope Edges[2];
			FSlope Floor;
			Track.Lay(To - Seconds, Seconds, [&](const double At) {
				const double Through = At / Seconds;
				const double Edge = 150.0 + 3500.0 * Through * Through;
				const double Passed = Edges[1].Below(Edges[0].Below(Air.Next(), Edge), Edge);

				return Gain * 3.0 * Through * Through * Through * Way(Seconds - At, 0.0, 0.012) * Floor.Above(Passed, 120.0);
			});
		}

		/**
		 * A blow that is felt more than heard: a tone that falls from one pitch to another, Hz, and dies away.
		 */
		void LayBlow(FTrack& Track, const double From, const double Seconds, const double Gain, const double High, const double Low)
		{
			FTone Falling;
			Track.Lay(From, Seconds, [&](const double At) {
				const double Sample = Falling.Next(Low + (High - Low) * FMath::Exp(-At / 0.09));

				return Gain * Sample * (1.0 - FMath::Exp(-At / 0.004)) * FMath::Exp(-At / (0.32 * Seconds)) * Way(Seconds - At, 0.0, 0.1);
			});
		}

		/**
		 * A low brass that is driven until it growls: it opens fast, up to a tone so
		 * far over 90 Hz, and closes slowly. Its root is the drone's, or another, Hz.
		 */
		void LayBrass(FTrack& Track, const double From, const double Seconds, const double Gain, const double Opens, const double Root = Tone)
		{
			/**
			 * One of its voices.
			 */
			struct FVoice
			{
				/**
				 * Its pitch, times the root's.
				 */
				double Pitch;

				/**
				 * How loud it is beside the root.
				 */
				double Share;
			};

			constexpr FVoice Voices[] = {{1.0, 1.0}, {1.006, 1.0}, {1.5, 0.55}, {1.507, 0.55}, {2.0, 0.7}, {2.013, 0.7}, {3.01, 0.3}};
			const int32 First = FMath::RoundToInt32(From * SampleRate);

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				FSlope Edges[3];
				FSlope Still;
				double Turns[UE_ARRAY_COUNT(Voices)];

				for (int32 Voice = 0; Voice < UE_ARRAY_COUNT(Voices); ++Voice)
				{
					Turns[Voice] = FMath::Frac(0.31 * Voice) + 0.23 * Channel;
				}

				for (int32 Frame = 0; Frame < FMath::CeilToInt32(Seconds * SampleRate); ++Frame)
				{
					const double At = static_cast<double>(Frame) / SampleRate;
					double Sum = 0.0;

					for (int32 Voice = 0; Voice < UE_ARRAY_COUNT(Voices); ++Voice)
					{
						const double Bent = (1.0 + 0.02 * FMath::Exp(-At / 0.12)) * (1.0 + 0.0016 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.7 * At + Voice + Channel));
						Turns[Voice] = FMath::Frac(Turns[Voice] + Root * Voices[Voice].Pitch * Bent / SampleRate);
						Sum += Voices[Voice].Share * (2.0 * Turns[Voice] - 1.0);
					}

					const double Edge = 90.0 + Opens * (1.0 - FMath::Exp(-At / 0.05)) * FMath::Exp(-At / (0.3 * Seconds));
					const double Passed = Edges[2].Below(Edges[1].Below(Edges[0].Below(FMath::Tanh(1.5 * Sum), Edge), Edge), 1.6 * Edge);
					const double Level = (1.0 - FMath::Exp(-At / 0.012)) * FMath::Exp(-At / (0.45 * Seconds)) * Way(Seconds - At, 0.0, 0.25);
					Track.Add(First + Frame, Channel, Gain * Level * Still.Above(Passed, 28.0));
				}
			}
		}

		/**
		 * Where a pair of screens beside the wall is heard, the inner one first: on the left or the right.
		 */
		double SideOf(const int32 Rank, const bool bIsRight)
		{
			return 0.5 + (bIsRight ? 0.095 : -0.095) * Rank;
		}

		/**
		 * The room, which is never quite empty: air, and a drone on the heart's tone, a
		 * little beside itself so that it breathes. Both step back for the ring.
		 */
		void AddRoom(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			FNoise Air(0x5eed0003u);
			FSlope Edge;
			FSlope Floor;
			FTone Drone[2];
			Track.Lay(0.0, Marks.Black, [&](const double At) {
				const double Back = 1.0 - 0.55 * Way(At, Marks.Covered - 0.3, Marks.Covered) * (1.0 - Way(At, Marks.Name, Marks.Name + 2.0));
				const double Blown = 3.0 * Floor.Above(Edge.Below(Air.Next(), 420.0), 90.0) * (0.7 + 0.3 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.11 * At));
				const double Hum = Way(At, 1.0, 6.0) * (Drone[0].Next(Tone) + Drone[1].Next(Tone + 0.21));

				return 0.02 * Back * Way(At, 0.0, 1.5) * (Blown + Hum);
			});
		}

		/**
		 * The cut to the star's skin: a breath, a blow and brass, the roar under
		 * it with its crackle, and a tick for each screen that strikes in.
		 */
		void AddSkin(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			LayBreath(Track, Marks.Skin, 1.3, 0.1);
			LayBrass(Track, Marks.Skin, 3.6, 0.15, 520.0);
			LayBlow(Track, Marks.Skin, 2.6, 0.2, 110.0, 34.0);

			const double Seconds = Marks.Crossing - Marks.Skin + 0.25;
			FNoise Roar(0x5eed0051u);
			FNoise Sparks(0x5eed0052u);
			FNoise Grit(0x5eed0053u);
			FSlope Edges[2];
			FSlope Floors[2];
			double Spark = 0.0;
			Track.Lay(Marks.Skin, Seconds, [&](const double At) {
				const double Low = Edges[0].Below(Roar.Next(), 230.0 + 80.0 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.43 * At));
				Spark = Sparks.Next() > 0.9994 ? 1.0 : 0.9965 * Spark;
				const double Crackle = Edges[1].Below(Spark * Grit.Next(), 2600.0);

				return Way(At, 0.0, 0.06) * Way(Seconds - At, 0.0, 0.22) * (0.42 * Floors[0].Above(Low, 38.0) + 0.11 * Floors[1].Above(Crackle, 500.0));
			});

			for (int32 Place = 0; Place < 2 * Marks.Ranks; ++Place)
			{
				const int32 Rank = Place / 2 + 1;
				const bool bIsRight = Place % 2 == 1;
				const double Edge = 5200.0 - 500.0 * Rank;
				FNoise Click(0x5eed0100u + Place);
				FSlope Below;
				FSlope Floor;
				// The right one a hair later, so that the two are heard as two.
				Track.Lay(Marks.Skin + Rank * Marks.SkinApart + (bIsRight ? 0.012 : 0.0), 0.35, [&](const double At) {
					return (0.16 - 0.015 * Rank) * Floor.Above(Below.Below(Click.Next(), Edge), 0.45 * Edge) * (1.0 - FMath::Exp(-At / 0.0006)) * FMath::Exp(-At / 0.035);
				}, SideOf(Rank, bIsRight));
			}
		}

		/**
		 * The cut to the whole sun, and the black that comes in from the left and takes the light with it.
		 */
		void AddCrossing(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			LayBreath(Track, Marks.Crossing, 0.7, 0.07);
			LayBrass(Track, Marks.Crossing, 5.0, 0.2, 900.0);
			LayBlow(Track, Marks.Crossing, 3.0, 0.2, 120.0, 31.0);

			constexpr double Seconds = 4.6;
			FNoise Wind(0x5eed0061u);
			FSlope Edges[2];
			FSlope Weight;
			FSlope Floor;
			Track.Lay(Marks.Crossing, Seconds, [&](const double At) {
				const double Near = FMath::Exp(-FMath::Square((At - 1.35) / (At < 1.35 ? 0.7 : 1.5)));
				const double Edge = 130.0 + 620.0 * Near;
				const double Passed = Edges[1].Below(Edges[0].Below(Wind.Next(), Edge), Edge);

				return Near * Way(At, 0.0, 0.3) * Way(Seconds - At, 0.0, 1.0) * (0.55 * Floor.Above(Passed, 60.0) + 1.1 * Weight.Below(Wind.Next(), 60.0));
			}, [](const double At) {
				return 0.04 + 0.46 * Way(At, 0.2, 2.6);
			});

			LayBreath(Track, Marks.Covered, 1.55, 0.035);
			LayBlow(Track, Marks.Covered, 2.2, 0.13, 70.0, 31.0);
		}

		/**
		 * The ring: a tone at the edge of hearing.
		 */
		void AddRing(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			static constexpr double Pitches[] = {5210.0, 5236.0, 7803.0};
			const double From = Marks.Covered + 0.3;
			const double Seconds = Marks.Name - From;
			FTone Tones[UE_ARRAY_COUNT(Pitches)];
			Track.Lay(From, Seconds, [&](const double At) {
				double Sum = 0.0;

				for (int32 Place = 0; Place < UE_ARRAY_COUNT(Pitches); ++Place)
				{
					Sum += Tones[Place].Next(Pitches[Place] * (1.0 + 0.0008 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.3 * At + Place)));
				}

				return 0.0022 * Sum * Way(At, 0.0, 1.8) * Way(Seconds - At, 0.0, 0.05);
			});
		}

		/**
		 * The name: one blow, blades that ring outward through the screens, and brass that answers.
		 */
		void AddName(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			LayBreath(Track, Marks.Name, 0.55, 0.025);
			LayBlow(Track, Marks.Name, 3.4, 0.26, 130.0, 30.0);
			LayBrass(Track, Marks.Name, 1.5, 0.1, 90.0);
			LayBrass(Track, Marks.Name + 2.5 * Marks.Beat, 3.4, 0.15, 620.0);

			for (int32 Place = 0; Place < 2 * Marks.Ranks; ++Place)
			{
				const int32 Rank = Place / 2 + 1;
				const bool bIsRight = Place % 2 == 1;
				Track.Lay(Marks.Name + Rank * Marks.BladesApart + (bIsRight ? 0.009 : 0.0), 1.6, [Rank](const double At) {
					constexpr double Pitches[] = {1870.0, 2790.0, 4310.0, 6130.0};
					double Sum = 0.0;

					for (int32 Partial = 0; Partial < UE_ARRAY_COUNT(Pitches); ++Partial)
					{
						Sum += FMath::Sin(UE_DOUBLE_TWO_PI * Pitches[Partial] * (1.0 + 0.035 * Rank) * At + Partial) * FMath::Exp(-At * (Partial + 1) / 0.3);
					}

					return 0.0055 * Sum * (1.0 - FMath::Exp(-At / 0.001));
				}, SideOf(Rank, bIsRight));
			}
		}

		/**
		 * The fire that climbs, from the heart's return on: a pulse under it that tightens, brass
		 * that answers it, and once the longest announcement has ended a rush and a tone that climb.
		 */
		void AddRise(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			const double Pulsing = Marks.Black - Marks.HeartBack;
			FSlope Edge;
			double Turns = 0.0;
			Track.Lay(Marks.HeartBack, Pulsing, [&](const double At) {
				const double Through = At / Pulsing;
				const double Beat = At / Marks.Beat;
				// Twice a beat, and from its seventh beat on four times.
				const double Struck = FMath::Frac(Beat * (Beat < 6.0 ? 2.0 : 4.0));
				Turns = FMath::Frac(Turns + Tone / SampleRate);
				const double Growl = Edge.Below(FMath::Tanh(3.0 * (2.0 * Turns - 1.0)), 120.0 + 1500.0 * FMath::Pow(Through, 2.4));

				return Growl * (1.0 - FMath::Exp(-Struck / 0.03)) * FMath::Exp(-3.2 * Struck) * (0.05 + 0.17 * FMath::Pow(Through, 1.2));
			});

			LayBrass(Track, Marks.HeartBack + 4.0 * Marks.Beat, 2.0, 0.1, 700.0);
			LayBrass(Track, Marks.HeartBack + 8.0 * Marks.Beat, 1.5, 0.13, 1200.0, 48.7);

			const double Climbing = Marks.Black - Marks.Spoken;
			FNoise Rush(0x5eed0041u);
			FSlope Below;
			FSlope Floor;
			FTone Climb;
			Track.Lay(Marks.Spoken, Climbing, [&](const double At) {
				const double Through = At / Climbing;
				const double Pitch = 250.0 * FMath::Pow(26.0, Through);
				const double Blown = 2.0 * Floor.Above(Below.Below(Rush.Next(), Pitch), 0.45 * Pitch);
				const double Sung = FMath::Tanh(3.0 * Climb.Next(69.0 * FMath::Pow(3.0, Through)));

				return 0.13 * FMath::Pow(Through, 2.2) * Blown + 0.03 * Through * Through * Sung;
			});
		}
	}

	TArray<float> Bed(const OpeningSound::FMarks& Marks)
	{
		FTrack Track(Marks.Hit, Marks.Black);
		AddRoom(Track, Marks);
		AddSkin(Track, Marks);
		AddCrossing(Track, Marks);
		AddRing(Track, Marks);
		AddName(Track, Marks);
		AddRise(Track, Marks);

		return AtPeak(Track.Cut(), BedPeak);
	}

	TArray<float> Hit(const OpeningSound::FMarks& Marks)
	{
		const double Seconds = FMath::Min(HitSeconds, Marks.Ring);
		const int32 Frames = FMath::RoundToInt32(Seconds * SampleRate);
		TArray<double> Computed;
		Computed.Reserve(Frames);
		FTone Boom;
		FTone Sub;
		FTone Weight;
		FNoise Burst(0x5eed0004u);
		FSlope Crash;

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			const double At = static_cast<double>(Frame) / SampleRate;
			const double Come = 1.0 - FMath::Exp(-At / 0.002);
			const double Gone = Way(Seconds - At, 0.0, 0.3);
			// A skin far larger than the heart's, struck: its tone falls to the drone's octave below.
			const double Struck = FMath::Tanh(2.5 * FMath::Exp(-At / 0.45) * Boom.Next(0.8 * Tone + 90.0 * FMath::Exp(-At / 0.05)));
			const double Under = 0.5 * FMath::Exp(-At / 1.1) * Sub.Next(0.8 * Tone) + 0.4 * FMath::Exp(-At / 0.7) * Weight.Next(33.0 + 117.0 * FMath::Exp(-At / 0.09));
			// What it throws off: a burst that is bright at first and darkens as it dies away.
			const double Thrown = 0.6 * FMath::Exp(-At / 0.7) * Crash.Below(Burst.Next(), 500.0 + 9000.0 * FMath::Exp(-At / 0.5));
			Computed.Add(Come * Gone * (Struck + Under + Thrown));
		}

		return AtPeak(Computed, HitPeak);
	}
}
