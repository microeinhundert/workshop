#include "HallSound/OpeningBedSynth.h"

#include "HallSound/HeartSynth.h"

namespace Perihelion::OpeningBedSynth
{
	using namespace SynthParts;

	namespace
	{
		/**
		 * The drone's tone, Hz: the one the heart's beat settles on, so the two are one sound.
		 */
		constexpr double Tone = 46.0;

		/**
		 * How long before the first beat of the skin its sound begins to rise, seconds: as the ignition's front starts.
		 */
		constexpr double RisesBefore = 1.0;

		/**
		 * How long the hit lasts at the most, seconds.
		 */
		constexpr double HitSeconds = 2.25;

		/**
		 * How loud what the hit is made of is laid into the mix.
		 */
		constexpr double HitGain = 0.31;

		/**
		 * The drone's chord: the tone and what lies over it, a fifth and an octave first.
		 */
		constexpr FVoice DroneChord[] = {{46.0, 1.0}, {69.2, 0.7}, {92.3, 0.7}, {138.5, 0.5}, {184.6, 0.35}};

		/**
		 * A pull toward a moment: the drone's chord opens and swells up to it, and is cut there.
		 */
		void LayPull(FTrack& Track, const double To, const double Seconds, const double Gain)
		{
			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				FChord Chord(DroneChord, Channel);
				TSlopes<3> Slopes;
				FSlope Floor;
				Track.LayOn(Channel, To - Seconds, Seconds, [&](const double At) {
					const double Through = At / Seconds;
					const double Passed = Slopes.Below(Chord.Next(), 90.0 + 1500.0 * Through * Through);

					return 1.5 * Gain * Through * Through * Through * Way(Seconds - At, 0.0, 0.012) * Floor.Above(Passed, 40.0);
				});
			}
		}

		/**
		 * A blow that is felt more than heard: a tone that falls from one pitch to
		 * another, Hz, and dies away. It comes at once, or over so many seconds.
		 */
		void LayBlow(FTrack& Track, const double From, const double Seconds, const double Gain, const double High, const double Low, const double Comes = 0.004)
		{
			FTone Falling;
			Track.Lay(From, Seconds, [&](const double At) {
				const double Sample = Falling.Next(Low + (High - Low) * FMath::Exp(-At / 0.09));

				return Gain * Sample * (1.0 - FMath::Exp(-At / Comes)) * FMath::Exp(-At / (0.32 * Seconds)) * Way(Seconds - At, 0.0, 0.1);
			});
		}

		/**
		 * A low brass, as it is played.
		 */
		struct FBrass
		{
			/**
			 * How long it lasts, seconds.
			 */
			double Seconds;

			/**
			 * How loud it is.
			 */
			double Gain;

			/**
			 * How far over 90 Hz it opens, Hz.
			 */
			double Opens;

			/**
			 * Its root, Hz: the drone's, or another.
			 */
			double Root = Tone;

			/**
			 * How long it takes to swell, seconds; none for one that strikes.
			 */
			double Swells = 0.0;
		};

		/**
		 * Lays a brass that is driven until it growls: it opens, at once or as it swells, and closes slowly.
		 */
		void LayBrass(FTrack& Track, const double From, const FBrass& Brass)
		{
			constexpr FVoice Voices[] = {{1.0, 1.0}, {1.006, 1.0}, {1.5, 0.55}, {1.507, 0.55}, {2.0, 0.7}, {2.013, 0.7}, {3.01, 0.3}};
			const bool bSwells = Brass.Swells > 0.0;

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				TSlopes<2> Slopes;
				FSlope Last;
				FSlope Still;
				double Turns[UE_ARRAY_COUNT(Voices)];

				for (int32 Voice = 0; Voice < UE_ARRAY_COUNT(Voices); ++Voice)
				{
					Turns[Voice] = FMath::Frac(0.31 * Voice) + 0.23 * Channel;
				}

				Track.LayOn(Channel, From, Brass.Seconds, [&](const double At) {
					double Sum = 0.0;

					for (int32 Voice = 0; Voice < UE_ARRAY_COUNT(Voices); ++Voice)
					{
						const double Bent = (1.0 + 0.02 * FMath::Exp(-At / 0.12)) * (1.0 + 0.0016 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.7 * At + Voice + Channel));
						Turns[Voice] = FMath::Frac(Turns[Voice] + Brass.Root * Voices[Voice].Pitch * Bent / SampleRate);
						Sum += Voices[Voice].Share * (2.0 * Turns[Voice] - 1.0);
					}

					const double Since = FMath::Max(At - Brass.Swells, 0.0);
					const double Opened = bSwells ? Way(At, 0.0, 1.3 * Brass.Swells) : 1.0 - FMath::Exp(-At / 0.05);
					const double Come = bSwells ? Way(At, 0.0, Brass.Swells) : 1.0 - FMath::Exp(-At / 0.012);
					const double Edge = 90.0 + Brass.Opens * Opened * FMath::Exp(-Since / (0.3 * Brass.Seconds));
					const double Passed = Last.Below(Slopes.Below(FMath::Tanh(1.5 * Sum), Edge), 1.6 * Edge);
					const double Level = Come * FMath::Exp(-Since / (0.45 * Brass.Seconds)) * Way(Brass.Seconds - At, 0.0, bSwells ? 0.9 : 0.25);

					return Brass.Gain * Level * Still.Above(Passed, 28.0);
				});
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
			FNoise Air(3);
			TSlopes<4> Slopes;
			FSlope Floor;
			FTone Drone[2];
			Track.Lay(0.0, Marks.Black, [&](const double At) {
				const double Back = 1.0 - 0.55 * Way(At, Marks.Covered - 0.3, Marks.Covered) * (1.0 - Way(At, Marks.Name, Marks.Name + 2.0));
				const double Blown = 3.0 * Floor.Above(1.6 * Slopes.Below(Air.Next(), 260.0), 90.0) * (0.7 + 0.3 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.11 * At));
				const double Hum = Way(At, 1.0, 6.0) * (Drone[0].Next(Tone) + Drone[1].Next(Tone + 0.21));

				return 0.02 * Back * Way(At, 0.0, 1.5) * (Blown + Hum);
			});
		}

		/**
		 * The star's skin: brass, a roar and a chord that rise as it catches, a
		 * blow under them, and a tick for each screen that catches after the wall.
		 */
		void AddSkin(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			const double From = Marks.Skin - RisesBefore;
			// As long as it needs to have gone where the sun is whole, and no hole before that.
			const double Seconds = Marks.Crossing + 0.02 - From;
			LayBrass(Track, From, {.Seconds = 4.8, .Gain = 0.14, .Opens = 480.0, .Swells = 1.6});
			LayBlow(Track, Marks.Skin - 0.25, 2.9, 0.15, 58.0, 34.0, 0.3);

			FNoise Roar(51);
			TSlopes<4> Slopes;
			FSlope Floor;
			Track.Lay(From, Seconds, [&](const double At) {
				const double Low = Slopes.Below(Roar.Next(), 170.0 + 50.0 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.43 * At));

				return Way(At, 0.0, 2.0) * Way(Seconds - At, 0.0, 0.02) * Floor.Above(Low, 34.0);
			});

			constexpr FVoice SkinChord[] = {{46.0, 1.0}, {46.3, 1.0}, {69.1, 0.7}, {92.2, 0.6}, {138.3, 0.45}, {164.5, 0.3}};

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				FChord Chord(SkinChord, Channel);
				TSlopes<3> Edges;
				FSlope Under;
				Track.LayOn(Channel, From, Seconds, [&](const double At) {
					const double Passed = Edges.Below(Chord.Next(), 230.0 + 420.0 * At / Seconds + 90.0 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.37 * At + Channel));
					const double Breath = 0.75 + 0.25 * FMath::Sin(UE_DOUBLE_TWO_PI * 1.3 * At + Channel);

					return 0.045 * Breath * Way(At, 0.0, 2.2) * Way(Seconds - At, 0.0, 0.02) * Under.Above(Passed, 45.0);
				});
			}

			for (int32 Place = 0; Place < 2 * Marks.Ranks; ++Place)
			{
				const int32 Rank = Place / 2 + 1;
				const bool bIsRight = Place % 2 == 1;
				const double Lowest = 0.062 * (5200.0 - 500.0 * Rank);
				// The right one a hair later, so that the two are heard as two.
				Track.Lay(Marks.Skin + Rank * Marks.SkinApart + (bIsRight ? 0.012 : 0.0), 0.6, [Lowest, Rank](const double At) {
					constexpr double Partials[] = {1.0, 2.76, 5.4};
					double Sum = 0.0;

					for (int32 Partial = 0; Partial < UE_ARRAY_COUNT(Partials); ++Partial)
					{
						Sum += FMath::Sin(UE_DOUBLE_TWO_PI * Lowest * Partials[Partial] * At) * FMath::Exp(-At * (Partial + 1) / 0.11) / (1.0 + 1.6 * Partial);
					}

					return 0.55 * (0.16 - 0.015 * Rank) * Sum * (1.0 - FMath::Exp(-At / 0.02));
				}, SideOf(Rank, bIsRight));
			}
		}

		/**
		 * The whole sun, and the black that comes in from the left and takes the light with it.
		 */
		void AddCrossing(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			LayBrass(Track, Marks.Crossing, {.Seconds = 5.1, .Gain = 0.18, .Opens = 800.0, .Swells = 0.55});
			LayBlow(Track, Marks.Crossing, 3.2, 0.17, 88.0, 31.0, 0.03);

			constexpr double Seconds = 4.6;
			FNoise Wind(61);
			TSlopes<4> Slopes;
			TSlopes<3> Weight;
			FSlope Floor;
			Track.Lay(Marks.Crossing, Seconds, [&](const double At) {
				const double Near = FMath::Exp(-FMath::Square((At - 1.35) / (At < 1.35 ? 0.7 : 1.5)));
				const double Passed = 1.7 * Slopes.Below(Wind.Next(), 110.0 + 170.0 * Near);

				return Near * Way(At, 0.0, 0.3) * Way(Seconds - At, 0.0, 1.0) * (0.55 * Floor.Above(Passed, 60.0) + 1.6 * Weight.Below(Wind.Next(), 90.0));
			}, [](const double At) {
				return 0.04 + 0.46 * Way(At, 0.2, 2.6);
			});

			LayPull(Track, Marks.Covered, 1.55, 0.035);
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
		 * The name: one blow, a short brass as low as it, and blades that ring outward through the screens.
		 */
		void AddName(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			LayPull(Track, Marks.Name, 0.55, 0.025);
			LayBlow(Track, Marks.Name, 3.4, 0.26, 130.0, 30.0);
			LayBrass(Track, Marks.Name, {.Seconds = 1.5, .Gain = 0.1, .Opens = 90.0});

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
		 * The fire that climbs, from the heart's return on: a pulse under it that fades in and tightens, brass
		 * that answers it, and once the longest announcement has ended a rush and a chord that climb.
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

				return Growl * (1.0 - FMath::Exp(-Struck / 0.03)) * FMath::Exp(-3.2 * Struck) * (0.05 + 0.17 * FMath::Pow(Through, 1.2)) * Way(At, 0.0, 1.4);
			});

			LayBrass(Track, Marks.HeartBack + 4.0 * Marks.Beat, {.Seconds = 2.0, .Gain = 0.1, .Opens = 700.0});
			LayBrass(Track, Marks.HeartBack + 8.0 * Marks.Beat, {.Seconds = 1.5, .Gain = 0.13, .Opens = 1200.0, .Root = 48.7});

			const double Climbing = Marks.Black - Marks.Spoken;
			FNoise Rush(41);
			TSlopes<4> Slopes;
			FSlope Floor;
			Track.Lay(Marks.Spoken, Climbing, [&](const double At) {
				const double Through = At / Climbing;

				return 0.1 * FMath::Pow(Through, 2.2) * Floor.Above(Slopes.Below(Rush.Next(), 250.0 + 900.0 * Through), 120.0);
			});

			constexpr FVoice RiseChord[] = {{69.0, 1.0}, {69.4, 1.0}, {103.6, 0.7}, {138.2, 0.6}, {207.3, 0.4}};

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				FChord Chord(RiseChord, Channel);
				TSlopes<3> Edges;
				FSlope Under;
				Track.LayOn(Channel, Marks.Spoken, Climbing, [&](const double At) {
					const double Through = At / Climbing;
					// Up by a twelfth.
					const double Passed = Edges.Below(Chord.Next(FMath::Pow(3.0, Through)), 160.0 + 2600.0 * Through * Through);

					return 0.085 * FMath::Pow(Through, 1.8) * Under.Above(Passed, 60.0);
				});
			}
		}

		/**
		 * The strokes of the heart the glitch tears: they are heard torn, so they lie in the bed and not over it.
		 */
		void AddTornHeart(FTrack& Track)
		{
			const TArray<float> Beat = HeartSynth::Samples();

			for (const OpeningSound::FHeartBeat& Stroke : OpeningSound::HeartBeats())
			{
				if (Stroke.bIsTorn)
				{
					Track.Lay(Stroke.Seconds, HeartSynth::Seconds, [&Beat, &Stroke](const double At) {
						return Stroke.Gain * Beat[FMath::Min(FMath::RoundToInt32(At * SampleRate), Beat.Num() - 1)];
					});
				}
			}
		}

		/**
		 * One torn step of the glitch, as it is heard.
		 */
		struct FTorn
		{
			/**
			 * The step.
			 */
			const OpeningSound::FGlitchStep& Step;

			/**
			 * Its place among the steps.
			 */
			int32 Place;

			/**
			 * The pitch of its tone, Hz.
			 */
			double Pitch;

			/**
			 * Whether the sun is whole after it: it stutters twice as
			 * fast, falls in pitch, and stops just short of the sun.
			 */
			bool bIsLast;
		};

		/**
		 * Tears a step of the bed: a grain of it from the glitch's start on is held
		 * and driven, over and over, and with each a low square tone is struck. Once
		 * the sun is whole, a trace of the tone over the bed is all that is left.
		 */
		void TearStep(const TArrayView<double> Laid, const TConstArrayView<double> Whole, const int32 Grain, const FTorn& Torn)
		{
			// How often a grain's sample is taken anew, and how long its edges take, both in frames.
			constexpr int32 Held = 7;
			constexpr double EdgeFrames = 96.0;
			constexpr double GapFrames = 0.022 * SampleRate;
			const OpeningSound::FGlitchStep& Step = Torn.Step;
			const int32 First = FMath::RoundToInt32(Step.From * SampleRate);
			const int32 Frames = FMath::RoundToInt32((Step.From + Step.Seconds) * SampleRate) - First;
			const int32 Loop = FMath::RoundToInt32(Step.Seconds / (Torn.bIsLast || Step.bIsSunWhole ? 4.0 : 2.0) * SampleRate);

			// The last grain slows down, and its tone falls by half.
			const double Slowing = Torn.bIsLast ? 4.0 : 0.0;
			const double Falling = Torn.bIsLast ? 0.5 : 0.0;

			for (int32 Channel = 0; Channel < Channels; ++Channel)
			{
				FSlope Softens[2];
				FSlope Dulls[2];
				FTone Square;
				double Sample = 0.0;

				for (int32 Frame = 0; Frame < Frames; ++Frame)
				{
					const double At = static_cast<double>(Frame) / SampleRate;
					const int32 InLoop = Frame % Loop;
					const double Edge = FMath::Min3(1.0, InLoop / EdgeFrames, (Loop - InLoop) / EdgeFrames);
					// Each step plays its grain slower than the one before, and so lower.
					const double Rate = 1.6 - 0.1 * Torn.Place * (1.0 + Slowing * At);

					if ((First + Frame) % Held == 0)
					{
						Sample = FMath::Tanh(3.2 * Whole[(Grain + FMath::FloorToInt32(InLoop * Rate)) * Channels + Channel]) / 1.9;
					}

					const double Stutter = Edge * Softens[1].Below(Softens[0].Below(Sample, 2600.0), 3400.0);
					const double Pitch = Torn.Pitch * (1.0 - Falling * At / Step.Seconds) * (Channel == 0 ? 1.0 : 1.003);
					const double Struck = Edge * Dulls[1].Below(Dulls[0].Below(Square.NextSquare(Pitch), 1900.0), 2400.0) * FMath::Exp(-InLoop / (0.03 * SampleRate));
					// From one side to the other, grain by grain.
					const double Side = (Torn.Place + Frame / Loop) % 2 == Channel ? 1.0 : 0.35;
					double& Heard = Laid[(First + Frame) * Channels + Channel];

					if (Step.bIsSunWhole)
					{
						Heard = 0.8 * Heard + 0.035 * Side * Struck;
					}
					else
					{
						const double Gap = Torn.bIsLast ? FMath::Min(1.0, (Frames - Frame) / GapFrames) : 1.0;
						Heard = Gap * (0.85 * Stutter + 0.22 * Heard) + 0.075 * Side * Struck;
					}
				}
			}
		}

		/**
		 * The glitch the skin breaks into the sun by, step for step with the picture.
		 */
		void AddGlitch(FTrack& Track, const OpeningSound::FMarks& Marks)
		{
			// Of the torn steps in turn, Hz: octaves, fifths and fourths of the drone's own tone.
			constexpr double Pitches[] = {368.0, 552.0, 276.0, 736.0, 552.0, 414.0, 276.0, 552.0};
			const TArrayView<double> Laid = Track.Laid();
			const TArray<double> Whole(Laid);
			// Just past the stroke of the heart it starts on.
			const int32 Grain = FMath::RoundToInt32((Marks.Glitch[0].From + 0.02 * Marks.Beat) * SampleRate);
			int32 Count = 0;

			for (int32 Place = 0; Place < Marks.Glitch.Num(); ++Place)
			{
				const OpeningSound::FGlitchStep& Step = Marks.Glitch[Place];

				if (Step.bIsTorn)
				{
					const bool bIsLast = !Step.bIsSunWhole && Marks.Glitch.IsValidIndex(Place + 1) && Marks.Glitch[Place + 1].bIsSunWhole;
					TearStep(Laid, Whole, Grain, {.Step = Step, .Place = Place, .Pitch = Pitches[Count++ % UE_ARRAY_COUNT(Pitches)], .bIsLast = bIsLast});
				}
			}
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
		AddTornHeart(Track);
		// Last, since it tears all of them.
		AddGlitch(Track, Marks);

		return Track.Cut();
	}

	TArray<float> Answer()
	{
		FTrack Track(OpeningSound::AnswerSeconds, OpeningSound::AnswerSeconds);
		LayBrass(Track, 0.0, {.Seconds = OpeningSound::AnswerSeconds, .Gain = 0.13, .Opens = 560.0, .Swells = 1.3});

		return Track.Cut();
	}

	TArray<float> Hit(const OpeningSound::FMarks& Marks)
	{
		const double Seconds = FMath::Min(HitSeconds, Marks.Ring);
		FTrack Track(Seconds, Seconds);
		FTone Boom;
		FTone Sub;
		FTone Weight;
		FNoise Burst(4);
		TSlopes<2> Crash;
		Track.Lay(0.0, Seconds, [&](const double At) {
			// A skin far larger than the heart's, struck: its tone falls to the drone's octave below.
			const double Struck = FMath::Tanh(2.5 * FMath::Exp(-At / 0.45) * Boom.Next(0.8 * Tone + 90.0 * FMath::Exp(-At / 0.05)));
			const double Under = 0.5 * FMath::Exp(-At / 1.1) * Sub.Next(0.8 * Tone) + 0.4 * FMath::Exp(-At / 0.7) * Weight.Next(33.0 + 117.0 * FMath::Exp(-At / 0.09));
			// What it throws off, dark and short.
			const double Thrown = 0.9 * FMath::Exp(-At / 0.22) * Crash.Below(Burst.Next(), 300.0 + 4200.0 * FMath::Exp(-At / 0.09));

			return HitGain * (1.0 - FMath::Exp(-At / 0.002)) * Way(Seconds - At, 0.0, 0.3) * (Struck + Under + Thrown);
		});

		LayBlow(Track, 0.0, FMath::Min(2.2, Seconds), 0.2, 150.0, 33.0);

		// What carries it over into the show: the drone's chord, driven, which opens with it and closes.
		constexpr FVoice HitChord[] = {{46.0, 1.0}, {46.3, 1.0}, {69.1, 0.8}, {92.2, 0.8}, {138.3, 0.6}, {184.4, 0.4}};

		for (int32 Channel = 0; Channel < Channels; ++Channel)
		{
			FChord Chord(HitChord, Channel);
			TSlopes<2> Edges;
			FSlope Under;
			Track.LayOn(Channel, 0.0, Seconds, [&](const double At) {
				const double Passed = Edges.Below(FMath::Tanh(1.2 * Chord.Next()), 100.0 + 2200.0 * FMath::Exp(-At / 0.5));

				return 0.5 * HitGain * (1.0 - FMath::Exp(-At / 0.006)) * FMath::Exp(-At / 0.8) * Way(Seconds - At, 0.0, 0.3) * Under.Above(Passed, 40.0);
			});
		}

		return Track.Cut();
	}
}
