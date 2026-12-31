#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A tempo the music takes up at a beat and keeps until the next change.
	 */
	struct FTempoChange
	{
		/**
		 * The beat it takes it up on, counted from the music's start.
		 */
		double Beat = 0.0;

		/**
		 * The tempo, beats a minute.
		 */
		double Tempo = 0.0;
	};

	/**
	 * An act of the music: how long it is, and what it asks of those who follow the music on their own.
	 */
	struct FMusicAct
	{
		/**
		 * How many beats it lasts.
		 */
		int32 Beats = 0;

		/**
		 * The energy it gives the crowd before a drop, 0 to 1.
		 */
		double Energy = 0.0;

		/**
		 * The energy a drop adds to that.
		 */
		double DropLift = 0.0;

		/**
		 * Whether its phrases open with the flames, which the crowd cheers.
		 */
		bool bOpensWithFlames = false;

		/**
		 * Whether the performer throws a hand up in it, where the crowd has the energy.
		 */
		bool bIsCheered = false;

		/**
		 * How far open it asks for the cameras that look at the LED wall, stops: Floor and Crane.
		 */
		double WallRide = 0.0;

		/**
		 * How far open it asks for the cameras that look at the
		 * audience and across the deck, stops: Booth, Stage and Hall.
		 */
		double AudienceRide = 0.0;
	};

	/**
	 * Where a beat stands in the music.
	 */
	struct FMusicMoment
	{
		/**
		 * The act, counted from 0.
		 */
		int32 Act = 0;

		/**
		 * How far into the act, beats.
		 */
		double ActBeat = 0.0;

		/**
		 * How far into the phrase, beats.
		 */
		double PhraseBeat = 0.0;

		/**
		 * How long ago the phrase's drop landed, beats; under 0 before it does.
		 */
		double SinceDrop = 0.0;

		/**
		 * The energy the music gives the crowd, 0 to 1.
		 */
		double Energy = 0.0;
	};

	/**
	 * The music of a score: its length, its tempo, which may change, its acts, each as long
	 * as it likes, and their phrases, each with its drop halfway. It begins again at its end,
	 * which need not fall on a beat. A phrase begins with each act, and the last of an act
	 * ends with it. It never changes once it is made, so several threads may ask it at once.
	 */
	class FMusic
	{
	public:
		/**
		 * The music with these tempos, the first from beat 0 and each after the one before it, these
		 * acts, one at least, and phrases of so many beats. It ends on the first of the desk's steps
		 * (`ShowSteps`) from its length on, seconds, or from the end of its acts where it is given
		 * none; its last act goes on to there, and what of its acts lies past it is left out.
		 */
		FMusic(TArray<FTempoChange> InTempos, TArray<FMusicAct> InActs, int32 InPhraseBeats, TOptional<double> InLengthSeconds = {});

		/**
		 * How many whole beats it has before it begins again, one at least: the last takes up what is left to its end.
		 */
		int32 BeatCount() const;

		/**
		 * The whole beat a beat with its fraction falls in, 0 to its last, which takes up what is left to its end.
		 */
		int32 WholeBeatAt(double Beat) const;

		/**
		 * The beat it ends at, with its fraction.
		 */
		double EndBeat() const;

		/**
		 * How long it plays before it begins again, seconds: a whole number of the desk's steps.
		 */
		double LengthSeconds() const;

		/**
		 * The moment of its last step, seconds: at its length it begins again.
		 */
		double LastSeconds() const;

		/**
		 * Its last act, counted from 0.
		 */
		int32 LastAct() const;

		/**
		 * Its last bar, counted from 0.
		 */
		int32 LastBar() const;

		/**
		 * Its last phrase, counted from 0 over all its acts.
		 */
		int32 LastPhrase() const;

		/**
		 * How many beats a phrase has that its act does not cut short.
		 */
		int32 PhraseBeats() const;

		/**
		 * When each of its acts starts, seconds, the first at 0 and each after the one before it.
		 */
		TConstArrayView<double> ActStarts() const;

		/**
		 * One of its acts, the last for a number past it: the desk may hold one that this music does not have.
		 */
		const FMusicAct& Act(int32 Index) const;

		/**
		 * The beat at a time, seconds, with its fraction: past its end it begins again, and before its start it ends.
		 */
		double BeatAt(double Seconds) const;

		/**
		 * The beat at a time from its start on, seconds, which goes on at its last tempo past its end.
		 */
		double BeatRunningOn(double Seconds) const;

		/**
		 * When a beat falls, seconds from its start; one past its end comes at its last tempo.
		 */
		double SecondsAt(double Beat) const;

		/**
		 * The tempo at a beat, beats a minute.
		 */
		double TempoAt(double Beat) const;

		/**
		 * Where one of its beats stands in it.
		 */
		FMusicMoment MomentAt(double Beat) const;

		/**
		 * The beat the first phrase from a beat on starts on: its end after the last.
		 */
		double PhraseFrom(double Beat) const;

	private:
		/**
		 * A tempo, and when it is taken up, seconds.
		 */
		struct FTempoSpan
		{
			/**
			 * The tempo.
			 */
			FTempoChange Change;

			/**
			 * When it is taken up.
			 */
			double Seconds = 0.0;
		};

		/**
		 * The tempo a beat is played at.
		 */
		const FTempoSpan& SpanAt(double Beat) const;

		/**
		 * The beat an act ends on.
		 */
		double ActEnd(int32 Index) const;

		/**
		 * The number of the act a beat is in.
		 */
		int32 ActIn(double Beat) const;

		/**
		 * Its tempos, in their order.
		 */
		TArray<FTempoSpan> Tempos;

		/**
		 * Its acts, in their order.
		 */
		TArray<FMusicAct> Acts;

		/**
		 * The beat each act starts on.
		 */
		TArray<int32> ActBeats;

		/**
		 * When each starts, seconds.
		 */
		TArray<double> ActSeconds;

		/**
		 * The beats of a phrase.
		 */
		int32 BeatsPerPhrase;

		/**
		 * What `LengthSeconds` says.
		 */
		double Length = 0.0;

		/**
		 * What `EndBeat` says.
		 */
		double End = 0.0;
	};
}
