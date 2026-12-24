#include "PixelLines.h"
#include "Score.h"
#include "Score/Envelope.h"
#include "Score/ScoreSteps.h"

/**
 * The pixel lines' programme: a dim drawing on the roof that breathes with the show. It is drawn on from the stage in
 * the opening, thins to one runner at a time in the breakdown, runs toward the stage ever more often in the build, is
 * drawn off into it in the breath, and stands still in the finale. What runs along a line runs at one speed, and a
 * change from one look to the next runs with it, so nothing on a line ever jumps.
 */
namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The share of its runners' light a line shows between them.
		 */
		constexpr double Rest = 1.0 / 3.0;

		/**
		 * How long a runner is, metres.
		 */
		constexpr double RunnerLength = 8.0;

		/**
		 * The share of it that is its tail.
		 */
		constexpr double RunnerTail = 0.75;

		/**
		 * How fast the runners run in the build and in the drop, metres a second: from one end of the hall to the other
		 * in under four beats.
		 */
		constexpr double RunnerSpeed = 50.0;

		/**
		 * How fast the breakdown's do: through the hall by the time the next pair's starts.
		 */
		constexpr double SlowRunnerSpeed = 25.5;

		/**
		 * How long the opening's wave is, metres; one passes in a phrase.
		 */
		constexpr double WaveLength = PixelLines::LineLength / 2.0;

		/**
		 * How bright the lines stand in the opening, a share of full.
		 */
		constexpr double OpeningLevel = 0.03;

		/**
		 * How bright they stand in the breakdown.
		 */
		constexpr double BreakdownLevel = 0.02;

		/**
		 * What the build begins at.
		 */
		constexpr double BuildLevel = 0.03;

		/**
		 * What it has risen to as the strobes' first chase starts.
		 */
		constexpr double BuildTopLevel = 0.08;

		/**
		 * What they stand at through the chases.
		 */
		constexpr double LiftLevel = 0.1;

		/**
		 * What they fall back to in the drop.
		 */
		constexpr double DropLevel = 0.08;

		/**
		 * How bright they stand in the finale.
		 */
		constexpr double FinaleLevel = 0.02;

		/**
		 * What the drop's first beat strikes them to.
		 */
		constexpr double StrikeLevel = 0.4;

		/**
		 * The level they carry the screens' picture at under the drop's two cues.
		 */
		constexpr double PictureLevel = 0.15;

		/**
		 * How long the edge of a line that is drawn on or off is, a share of its length.
		 */
		constexpr double DrawnEdge = 0.08;

		/**
		 * Seconds in beats.
		 */
		constexpr double BeatsOf(const double Seconds)
		{
			return Seconds * Tempo / 60.0;
		}

		/**
		 * Beats in seconds.
		 */
		constexpr double SecondsOf(const double Beats)
		{
			return Beats * 60.0 / Tempo;
		}

		/**
		 * How far a front that crosses the hall between two beats has passed a place, 0 to 1, by the place's share of
		 * the front's way.
		 */
		double PassedBy(const double Beat, const double Start, const double End, const double Share)
		{
			const double Front = (Beat - Start) / (End - Start) * (1.0 + DrawnEdge);

			return Envelope::Fade(Front - Share, 0.0, DrawnEdge);
		}

		/**
		 * A colour as bright as a pixel shows its hue.
		 */
		FLinearColor Pure(const FLinearColor& Color)
		{
			return Color * (1.0f / FMath::Max(FMath::Max3(Color.R, Color.G, Color.B), UE_SMALL_NUMBER));
		}

		/**
		 * Lays a train of runners on a tube, over a line that stands at a level between them. The first starts at the
		 * end they run from on a beat, and one follows every few beats.
		 */
		void Run(FPixelTubeState& Look, const double Level, const double Speed, const double BeatsApart, const double BeatsSinceFirst)
		{
			Look.Level = Level / Rest;
			Look.SecondColor = Look.SecondColor * static_cast<float>(Rest);
			Look.Source = EPixelLineSource::Runner;
			Look.Length = RunnerLength;
			Look.Tail = RunnerTail;
			Look.Speed = Speed;
			Look.Spacing = FMath::Abs(Speed) * SecondsOf(BeatsApart);
			Look.SinceStart = SecondsOf(BeatsSinceFirst);
		}

		/**
		 * Lays one colour on a tube.
		 */
		void Stand(FPixelTubeState& Look, const double Level, const FLinearColor& Color)
		{
			Look.Level = Level;
			Look.Color = Color;
			Look.Source = EPixelLineSource::Plain;
		}

		/**
		 * The build: runners toward the stage every four beats, every two and every one, drawn off in the breath.
		 */
		void Build(FPixelTubeState& Look, const double Beat, const double Along)
		{
			const double FromBack = PixelLines::LineLength - Along;
			// The beat what shows here left the back of the hall on: a runner keeps to the train it left with.
			const double Left = Beat - BeatsOf(FromBack / RunnerSpeed);
			const double Level = FMath::Lerp(FMath::Lerp(BuildLevel, BuildTopLevel, Envelope::Fade(Beat, 64.0, 84.0)), LiftLevel, Envelope::Fade(Beat, 84.0, 88.0));

			if (Left < 76.0)
			{
				Run(Look, Level, -RunnerSpeed, 4.0, Beat - 64.0);
			}
			else if (Left < 84.0)
			{
				Run(Look, Level, -RunnerSpeed, 2.0, Beat - 76.0);
			}
			else
			{
				Run(Look, Level, -RunnerSpeed, 1.0, Beat - 84.0);
			}

			Look.Level *= 1.0 - PassedBy(Beat, 93.0, 95.5, FromBack / PixelLines::LineLength);
		}

		/**
		 * The drop: struck with the field's first hit, it falls to a glow that carries the screens' picture under the
		 * act's two cues and runners between them, all away from the stage.
		 */
		void Drop(FPixelTubeState& Look, const double Beat, const double Along)
		{
			// The beat what shows here left the stage on.
			const double Left = Beat - BeatsOf(Along / RunnerSpeed);
			const bool bIsFirstCue = Left >= 104.0 && Left < 112.0;

			if (Left < 104.0)
			{
				const double Struck = FMath::Square(1.0 - FMath::Clamp(Beat - 96.0, 0.0, 1.0));
				Stand(Look, FMath::Lerp(DropLevel, StrikeLevel, Struck) * (1.0 - Envelope::Fade(Left, 103.5, 104.0)), FMath::Lerp(Look.SecondColor, Look.Color, static_cast<float>(Struck)));
			}
			else if (bIsFirstCue || Left >= 120.0)
			{
				const double Start = bIsFirstCue ? 104.0 : 120.0;
				Look.Level = PictureLevel * Envelope::Fade(Left, Start, Start + 0.5) * (1.0 - Envelope::Fade(Left, Start + 7.5, Start + 8.0));
				Look.Source = EPixelLineSource::Screens;
			}
			else
			{
				Run(Look, DropLevel * Envelope::Fade(Left, 112.0, 112.5) * (1.0 - Envelope::Fade(Left, 119.5, 120.0)), RunnerSpeed, 1.0, Beat - 112.0);
			}
		}
	}

	FPixelTubeState PixelTubeAt(const FShowState& State, const int32 Line, const int32 Tube)
	{
		const double Beat = State.RoofBeat;
		const double Along = Tube + 0.5;
		const double Share = Along / PixelLines::LineLength;
		FPixelTubeState Look;
		Look.Color = Pure(State.Palette.Primary);
		Look.SecondColor = Pure(State.Palette.Secondary);

		if (Beat < 32.0)
		{
			// The wave flattens as the breakdown nears, whose first runner finds an even line.
			const float Flat = static_cast<float>(Envelope::Fade(Beat, 28.0, 32.0));
			Look.Color = FMath::Lerp(Look.Color, Look.SecondColor, Flat);
			Look.SecondColor = Look.Color * FMath::Lerp(static_cast<float>(Rest), 1.0f, Flat);
			Look.Level = FMath::Lerp(OpeningLevel, BreakdownLevel, Flat) * PassedBy(Beat, 0.0, 2.0 * BeatsPerBar, Share);
			Look.Source = EPixelLineSource::Wave;
			Look.Length = WaveLength;
			Look.Speed = WaveLength / SecondsOf(BeatsPerPhrase);
			Look.SinceStart = SecondsOf(Beat);
		}
		else if (Beat < 64.0)
		{
			// One runner on the middle line, then on one pair after another outward.
			const int32 Pair = FMath::Abs(Line - PixelLineCount / 2);
			Run(Look, FMath::Lerp(BreakdownLevel, BuildLevel, Envelope::Fade(Beat, 60.0, 64.0)), SlowRunnerSpeed, 0.0, Beat - 32.0 - 8.0 * Pair);
		}
		else if (Beat < 96.0)
		{
			Build(Look, Beat, Along);
		}
		else if (Beat < 128.0 || Beat - BeatsOf(Along / RunnerSpeed) < 128.0)
		{
			Drop(Look, Beat, Along);
		}
		else
		{
			const double Left = Beat - BeatsOf(Along / RunnerSpeed);
			const double Drawn = Envelope::Fade(Left, 128.0, 130.0) * (1.0 - PassedBy(Beat, 188.0, 191.5, Share));
			Stand(Look, FinaleLevel * Drawn, FMath::Lerp(Look.Color, Look.SecondColor, static_cast<float>(Share)));
		}

		return Look;
	}
}
