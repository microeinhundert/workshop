#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "Stage/FlickerLimit.h"
#include "Stage/RoomLight.h"
#include "Stage/SoftenedLight.h"

namespace Perihelion
{
	/**
	 * Every light that can flash a large part of the picture, as the desk plays it: the heads through
	 * their shutters, the strobe field, the pixel lines, the flames and the screens, all behind the one
	 * limit on flicker (`FFlickerLimit`), which counts each group of LED panels for itself as well, by
	 * its share of their area. The desk plays it step by step, and a frame shows the most each light gave
	 * in the steps since the frame before, so no flash falls between two frames however short it is.
	 *
	 * The flames are one light, at most a third of what the strobe field throws. They count as what they give while
	 * they rise, stand and die, but a burst is asked for whole as it begins, so that one which would flash too soon
	 * never shows. The spark machines and what lights the jets make no flash, by far
	 * (`projects/perihelion/docs/design-sheet/programme.md`).
	 */
	class FRoomLights
	{
	public:
		/**
		 * Softens the flashes from the next step on, or lets them flash again: the
		 * strobes, the heads whose shutters flash and what strikes, the screens among
		 * it, swell and fade (`FSoftenedLight`), before the limit on flicker takes them. A
		 * flame burns as it does, and only the limit holds it.
		 */
		void Soften(bool bShouldSoften);

		/**
		 * Plays a step of what the desk asks, before a witness where one watches the limit.
		 */
		void Play(const FShowFrame& Asked, const FFlickerLimit::FStep& Step, FFlashWitness* Witness = nullptr);

		/**
		 * Whether two whose flashes flash would let the same pass from the next step on, whatever they are asked.
		 */
		bool GoesOnLike(const FRoomLights& Other) const;

		/**
		 * What a source of the limit's is.
		 */
		static FRoomLight LightAt(int32 Source);

		/**
		 * Whether a source is in what the limit counts for some groups, a bit each, or for the room, 0.
		 */
		static bool IsIn(int32 Source, uint32 Groups);

		/**
		 * When the flash that a source was asked for in the last step began; none where it burns.
		 */
		TOptional<FDeviceSeconds> BeganAt(int32 Source) const;

		/**
		 * Starts a new frame: what the steps from here on play is what it shows.
		 */
		void StartFrame();

		/**
		 * Writes what the room shows into a frame: how much of its flash every head and strobe shows, the strobes as
		 * they were asked for at the last step, or as they lit up since the frame before where they are out again, or
		 * were last lit where a softened glow outlasts what asked for it, and the pixel lines' and the screens' level
		 * as the limit lets it pass. The lines and the screens show the frame's own moment, but as they were at the
		 * last step, whose frame that is, where a flash falls between the two: so the limit has seen every flash that
		 * is drawn, however many frames there are to a step. A burst of the flames burns whole or not at all, from
		 * the first step that has seen it, but for one that rises under a flash which ends too soon: it goes out
		 * again before it is a second one. It is as old as the frame's reading of the devices' clock has it.
		 */
		void Show(FShowFrame& Frame, const FShowFrame& Step) const;

		/**
		 * Whether what the room shows changed with the last frame started.
		 */
		bool HasChanged() const;

		/**
		 * Follows the devices' clock to another moment (`FFlickerLimit::OnClockSet`).
		 */
		void OnClockSet();

		/**
		 * How many flashes the limit has left out (`FFlickerLimit::HeldBack`).
		 */
		int32 HeldBack() const;

		/**
		 * Whether the frame shows any group of LED panels with less light than it would without the limit.
		 */
		bool AreScreensHeldBack() const;

		/**
		 * Has the lights a frame asks for run on: to so many seconds of
		 * the devices' clock ahead. Whether to look on, or end early.
		 */
		using FRunOn = TFunction<bool(double Ahead, FShowFrame& Frame)>;

		/**
		 * How many steps of 1/44 s on the devices' clock `WouldHoldBack` looks ahead at a speed of that clock.
		 */
		static int32 StepsAhead(double DeviceSpeed);

		/**
		 * Whether the limit would leave out a flash over the next five seconds if the desk went on
		 * asking for a frame, its flashes running on from a step, and its phasers as `RunOn` has
		 * them, which is empty where none runs. One that `RunOn` ends early has nothing to say.
		 */
		bool WouldHoldBack(FShowFrame Asked, FFlickerLimit::FStep Step, const FRunOn& RunOn = {}) const;

	private:
		/**
		 * The room's lights: the heads, the strobes, the pixel lines,
		 * the flames and the groups of LED panels, in that order.
		 */
		static constexpr int32 LightCount = FixtureCount + StrobeCount + PixelLineCount + 1 + PanelGroupCount;

		/**
		 * The place of the first pixel line's light among them.
		 */
		static constexpr int32 FirstLine = FixtureCount + StrobeCount;

		/**
		 * The place of the flames among them.
		 */
		static constexpr int32 FlamesLight = FirstLine + PixelLineCount;

		/**
		 * The place of the first group of LED panels among them.
		 */
		static constexpr int32 FirstGroup = LightCount - PanelGroupCount;

		/**
		 * What a step asks of the room's lights.
		 */
		struct FAsked
		{
			/**
			 * The lights as the limit takes them.
			 */
			TArray<FFlickerLimit::FSource> Sources;

			/**
			 * What each gives at the full of its flash, in the limit's shares.
			 */
			TStaticArray<double, LightCount> Levels = TStaticArray<double, LightCount>(InPlace, 0.0);

			/**
			 * What each gives at its own full, in the limit's shares.
			 */
			TStaticArray<double, LightCount> Fulls = TStaticArray<double, LightCount>(InPlace, 1.0);

			/**
			 * The share of its flash each is in.
			 */
			TStaticArray<double, LightCount> Flashes = TStaticArray<double, LightCount>(InPlace, 0.0);

			/**
			 * How long ago the latest burst of the flames began, seconds; none where none shows. It stays from
			 * step to step, since a burst younger than the one before it is the next.
			 */
			TOptional<double> FlamesSince;

			/**
			 * When that burst began on the devices' clock, as it was first seen.
			 */
			TOptional<FDeviceSeconds> FlamesBeganAt;
		};

		/**
		 * The lights of a room whose flashes are softened, each with the glow it shows.
		 */
		struct FSoftened
		{
			/**
			 * Every light, each with its own glow.
			 */
			TStaticArray<FSoftenedLight, LightCount> Lights;

			/**
			 * The strobe a glow is shown by: as it was last asked for with at least the glow's light.
			 */
			struct FLamp
			{
				/**
				 * What it gives at the full of its flash, in the limit's shares.
				 */
				double Level = 0.0;

				/**
				 * Whether the last step asked for less than the glow, so that it stays the one of a step before.
				 */
				bool bIsKept = false;
			};

			/**
			 * The strobe of every glow.
			 */
			TStaticArray<FLamp, StrobeCount> Lamps;

			/**
			 * Turns what a step asks, which lasts a time of the world, seconds, into what the softened lights show.
			 */
			void Play(FAsked& Asked, double WorldSeconds);
		};

		/**
		 * Takes down what the frame shows of each strobe after a step that was asked
		 * for a frame. A hit that is over before the next picture stays lit for that
		 * one, so that it does not fall between two, however slowly they come.
		 */
		void TakeStrobes(const FShowFrame& Asked);

		/**
		 * The most light the frame may show of all strobes together, in the limit's shares. Where the room has
		 * flashed in the steps of the frame, it is what they gave in their brightest one. Where it has not, the
		 * picture as a whole is no brighter than the room was in a step, or than what is too little for a flash,
		 * so that lights which the limit saw one after the other do not add up to a flash it has not seen.
		 */
		double MostForStrobes() const;

		/**
		 * Reads off a frame what it asks of each light at a moment of the devices' clock, a flash
		 * by the most of it over a span up to that. `Asked` holds what the step before asked.
		 */
		static void Ask(const FShowFrame& Frame, FDeviceSeconds DeviceSeconds, double Span, FAsked& Asked);

		/**
		 * Writes into a frame what each of its lines and groups of LED panels shows of what it asks for.
		 */
		static void ShowPictures(const TStaticArray<double, LightCount>& Passed, FShowFrame& Frame);

		/**
		 * Writes the flames of the last step into a frame, as old as they are by its moment, or
		 * puts them out where that step let none burn. What a command did since waits for a step.
		 */
		void ShowFlames(FShowFrame& Frame, const FShowFrame& Step) const;

		/**
		 * The softened lights; none where the flashes flash.
		 */
		TOptional<FSoftened> Softened;

		/**
		 * The limit.
		 */
		FFlickerLimit Limit;

		/**
		 * When the last step was, on the devices' clock.
		 */
		FDeviceSeconds PlayedAt;

		/**
		 * What the last step asked of it, which the next one fills again.
		 */
		FAsked Last;

		/**
		 * The most light each light showed since the frame was started, in the limit's shares.
		 */
		TStaticArray<double, LightCount> Most = TStaticArray<double, LightCount>(InPlace, 0.0);

		/**
		 * The most each would have shown in the same steps without the limit, in its shares.
		 */
		TStaticArray<double, LightCount> MostUnheld = TStaticArray<double, LightCount>(InPlace, 0.0);

		/**
		 * What each showed as a share of what the last step asked of it, which is what the frame shows it at: where a
		 * cue brightened the light within the frame, what it gave before says nothing about what passes now.
		 */
		TStaticArray<double, LightCount> Shown = TStaticArray<double, LightCount>(InPlace, 1.0);

		/**
		 * The same of the frame before.
		 */
		TStaticArray<double, LightCount> Before = TStaticArray<double, LightCount>(InPlace, 1.0);

		/**
		 * Whether no step has run since the frame was started.
		 */
		bool bIsFrameNew = true;

		/**
		 * A strobe as the frame shows it.
		 */
		struct FShownStrobe
		{
			/**
			 * As the last step was asked for it, as it was last lit where a softened glow outlasts
			 * that, or as it was at its brightest where it has lit up since the frame was started.
			 */
			FStrobeState State;

			/**
			 * What that gives at the full of its flash, in the limit's shares.
			 */
			double Level = 0.0;

			/**
			 * What the last step let it show, in the limit's shares.
			 */
			double Given = 0.0;

			/**
			 * Whether it has lit up since the frame was started.
			 */
			bool bHasLitUp = false;
		};

		/**
		 * The strobes.
		 */
		TStaticArray<FShownStrobe, StrobeCount> Strobes;

		/**
		 * The most light all lights showed together in a step since the frame was started, in the limit's shares.
		 */
		double MostTogether = 0.0;

		/**
		 * The least they showed together since then, the step before that included.
		 */
		double LeastTogether = 0.0;

		/**
		 * The furthest they brightened together since then.
		 */
		double RiseTogether = 0.0;

		/**
		 * What they showed together in the last step.
		 */
		double LastTogether = 0.0;

		/**
		 * The most light the strobes alone showed together in a step since the frame was started.
		 */
		double MostOfStrobes = 0.0;

		/**
		 * Whether the frame shows a strobe that its last step asks for less light.
		 */
		bool bIsHolding = false;

		/**
		 * Whether the frame before did.
		 */
		bool bWasHolding = false;
	};
}
