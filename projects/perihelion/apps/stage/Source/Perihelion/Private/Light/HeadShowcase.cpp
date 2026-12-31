#include "Light/HeadShowcase.h"

#include "HAL/IConsoleManager.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "RigLayout.h"
#include "RigLights.h"

namespace Perihelion::HeadShowcase
{
	namespace
	{
		/**
		 * The optical function put into every head over what the show programs (`Showcase`), 0 for none.
		 */
		TAutoConsoleVariable<int32> OpticsShowcase(TEXT("Perihelion.RigLights.Optics"), 0,
			TEXT("For captures and measurements only: puts one optical function into every lit head over what the show programs. 1 a rotating gobo, 2 the static wheel between two gobos, 3 the colour wheel "
				 "split, 4 the iris closed down, 5 the heavy frost, 6 the circular prism over a rotating gobo, 7 the linear prism, 8 the framing blades, 9 the animation wheel, 10 a 10 Hz strobe, 11 the "
				 "focus pulled to 3 m, 12 every head lit with a rotating gobo and the circular prism, 13 every head lit with an open gate (the discs the images are measured against), 14 as 12 with the gobo turned "
				 "to as many angles as the atlas has tiles (every slot of the light function atlas the heads may take), 15 the middle apron head alone, straight up and open, 16 as 15 through a rotating gobo and "
				 "the circular prism (the pair `npm run compare:shafts` measures), 17 the same head as a photographer takes one close by: deep amber, a tenth of its light, leaning to house right; 0, the "
				 "default, the show as programmed."));

		/**
		 * Which rows of heads shine, to see which of them lights what.
		 */
		TAutoConsoleVariable<int32> ShownGroups(TEXT("Perihelion.RigLights.Groups"), -1,
			TEXT(
				"For captures and measurements only: which rows of heads shine, the sum of 1 for the apron, 2 the rear truss, 4 the rails, 8 the ladders, 16 the back row, 32, 64, 128 and 256 the flown banks from the front to the rear and 512 the gap columns; "
				"-1, the default, all of them."));

		/**
		 * The showcase of one head alone, open, whatever the show plays.
		 */
		constexpr int32 LoneShaftOpen = 15;

		/**
		 * The showcase of the same head through a rotating gobo and the circular prism, to set beside the open one.
		 */
		constexpr int32 LoneShaftThroughImages = 16;

		/**
		 * The showcase of the same head as a photographer takes one
		 * close by from house left, its beam going up and away.
		 */
		constexpr int32 LoneShaftPhotographed = 17;

		/**
		 * That head: the apron's middle one, whose beam rises before the dark sides of the hall.
		 */
		constexpr int32 LoneShaftHead = 27;

		/**
		 * Puts a showcase's optical function (`Perihelion.RigLights.Optics`) into a head's state as its mechanics would
		 * report it at rest, with fixed angles: the showcase runs no clock of its own, so a held capture shows one
		 * frame. A strobe's clock stands at the show's moment (`ShowSeconds`), as a capture's frozen hold reports it.
		 */
		void Showcase(FFixtureState& State, const int32 Function, const double ShowSeconds, const int32 Index)
		{
			if (Function >= 12)
			{
				State.Dimmer = FMath::Max(State.Dimmer, 1.0);
				State.Shutter = 1.0;
			}

			switch (Function)
			{
				case 1:
					State.RotatingGobo = 3;
					State.RotatingGoboAngle = 30.0;
					break;

				case 2:
					State.StaticGobo = 2.5;
					break;

				case 3:
					State.ColorWheel = 1.5;
					break;

				case 4:
					State.Iris = 0.25;
					break;

				case 5:
					State.HeavyFrost = 1.0;
					break;

				case 6:
				case 12:
				case 14:
					State.RotatingGobo = 2;
					// 14 turns the gobo to one of as many angles as the atlas has tiles: as many
					// images as it holds, each a slot of the engine's light function atlas.
					State.RotatingGoboAngle = Function == 14 ? 360.0 * (Index % FixtureOptics::ImageCount) / FixtureOptics::ImageCount : 30.0;
					State.Prism = EPrism::Circular;
					State.PrismInsertion = 1.0;
					State.PrismAngle = 25.0;
					break;

				case 7:
					State.Prism = EPrism::Linear;
					State.PrismInsertion = 1.0;
					State.PrismAngle = 20.0;
					break;

				case 8:
					State.Framing[0].Insertion = 0.35;
					State.Framing[0].Angle = 15.0;
					State.Framing[3].Insertion = 0.3;
					State.FramingRotation = 20.0;
					break;

				case 9:
					State.AnimationWheel = 1.0;
					State.AnimationWheelAngle = 40.0;
					break;

				case 10:
					State.ShutterMode = EShutterMode::Strobe;
					State.StrobeRate = 10.0;
					State.Flashed = FixtureOptics::FlashIn(State.ShutterMode, State.StrobeRate, Index, ShowSeconds, FixtureOptics::ExposureSeconds).Light;
					break;

				case 11:
					State.FocusDistance = 3.0;
					State.RotatingGobo = 3;
					break;

				case 13:
					State.RotatingGobo = 0;
					State.StaticGobo = 0.0;
					State.AnimationWheel = 0.0;
					State.Prism = EPrism::None;
					State.PrismInsertion = 0.0;
					State.Iris = 1.0;
					State.LightFrost = 0.0;
					State.HeavyFrost = 0.0;
					State.ColorWheel = 0.0;

					for (FFramingBlade& Blade : State.Framing)
					{
						Blade.Insertion = 0.0;
					}

					break;

				case LoneShaftOpen:
				case LoneShaftThroughImages:
					// Whatever the show plays: white, straight up from the middle of the stage's lip, the rest
					// of the rig dark. The narrowest beam is the slowest to take its image's shape, so it shows
					// the most of the shaft near the lens; at a tenth of its light no picture of it clips.
					State = FFixtureState();
					State.Dimmer = Index == LoneShaftHead ? RigLights::DimmerFor(0.1) : 0.0;
					State.Zoom = Personalities::Profile.NarrowestZoom;

					if (Function == LoneShaftThroughImages)
					{
						State.RotatingGobo = 2;
						State.Prism = EPrism::Circular;
						State.PrismInsertion = 1.0;
					}

					break;

				case LoneShaftPhotographed:
					// As much light as a photographer's exposure of a head at full leaves in a View's.
					State = FFixtureState();
					State.Dimmer = Index == LoneShaftHead ? RigLights::DimmerFor(0.1) : 0.0;
					State.Zoom = Personalities::Profile.NarrowestZoom;
					State.Pan = 90.0;
					State.Tilt = 20.0;
					State.Magenta = 0.85;
					State.Yellow = 1.0;
					break;

				default:
					break;
			}
		}
	}

	FChoice Asked()
	{
		return {.Function = OpticsShowcase.GetValueOnGameThread(), .Groups = ShownGroups.GetValueOnGameThread()};
	}

	FFixtureState StateOf(const FShowFrame& Frame, const int32 Head, const FChoice& Choice)
	{
		FFixtureState State = Frame.Fixtures[Head];

		if (Choice.Function != 0)
		{
			Showcase(State, Choice.Function, Frame.Show.Clock.Seconds, Head);
		}

		if ((Choice.Groups >> static_cast<int32>(RigLayout::Fixtures()[Head].Group) & 1) == 0)
		{
			State.Dimmer = 0.0;
		}

		return State;
	}
}
