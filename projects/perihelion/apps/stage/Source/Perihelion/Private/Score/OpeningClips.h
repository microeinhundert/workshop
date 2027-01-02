#pragma once

#include "Containers/ArrayView.h"

#include "Clips/HeadPart.h"
#include "Clips/RigLanes.h"
#include "Clips/TrussPart.h"
#include "Documents/ScoreReader.h"

namespace Perihelion
{
	/**
	 * What the opening's own Score shows on the rig (`projects/perihelion/apps/stage/Scores/opening.score.json`), a
	 * document like any other Score's, played by the opening's beat. It lies over what the Score it leads into begins
	 * with, in place of rest. It is the same whatever that is, and no Director and no Library has a part in it.
	 */
	class FOpeningClips
	{
	public:
		/**
		 * None, which leave every lamp dark and every truss as it is.
		 */
		FOpeningClips();

		/**
		 * Those of a document.
		 */
		explicit FOpeningClips(FScoreDocument Document);

		/**
		 * Reads a document for the opening's own beats, or says why it is refused.
		 */
		static TValueOrError<FScoreDocument, FRefusal> Read(TConstArrayView<uint8> Bytes);

		/**
		 * The file the stage brings, from the project's folder on.
		 */
		static FString File();

		/**
		 * Those of that file, which is read once.
		 */
		static const FOpeningClips& Get();

		/**
		 * Lays where they send the trusses at a beat over the poses given, in the order of
		 * `RigLayout::MovingCarriers()`. They count heights as the Rig hangs the trusses at rest.
		 */
		void Hang(double Beat, TArrayView<FTrussState> Trusses) const;

		/**
		 * Lays what they light at a beat over heads that are dark.
		 */
		void Light(double Beat, TArrayView<FFixtureState> Heads) const;

	private:
		/**
		 * What the Clips play by.
		 */
		TSharedRef<const FClipMusic> Music;

		/**
		 * The Lanes that play heads.
		 */
		TRigLanes<FHeadPart> Heads;

		/**
		 * Those that play trusses.
		 */
		TRigLanes<FTrussPart> Trusses;
	};
}
