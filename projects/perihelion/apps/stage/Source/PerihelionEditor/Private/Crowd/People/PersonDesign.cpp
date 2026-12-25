#include "Crowd/People/PersonDesign.h"

namespace Perihelion
{
	namespace
	{
		using HairForm::EFlow;

		/**
		 * A woman's head of a shape a man's average is measured by: a smaller skull, a finer jaw, chin, nose and brow,
		 * fuller cheeks and lips, a slender neck.
		 */
		HeadForm::FShape Finer(HeadForm::FShape Head)
		{
			Head.Breadth *= 0.955;
			Head.Length *= 0.95;
			Head.FaceLength *= 0.93;
			Head.Jaw *= 0.85;
			Head.Chin *= 0.8;
			Head.Fullness *= 1.06;
			Head.Cheekbones *= 1.03;
			Head.Brow *= 0.32;
			Head.Nose *= 0.84;
			Head.NoseBreadth *= 0.86;
			Head.Lips *= 1.25;
			Head.Folds *= 0.25;
			Head.Ears *= 0.8;
			Head.Neck *= 0.8;
			Head.Larynx *= 0.4;

			return Head;
		}

		/**
		 * A cut left short: the crown's length and the sides', how it stands, and how far its front is swept up.
		 */
		HairForm::FCut Short(const double Length, const double Sides, const double Lift, const double Volume, const double Receding, const double Sweep)
		{
			HairForm::FCut Cut;
			Cut.Length = Length;
			Cut.SideLength = Sides;
			Cut.Lift = Lift;
			Cut.Volume = Volume;
			Cut.Receding = Receding;
			Cut.Sweep = Sweep;
			Cut.Locks = 3800;
			Cut.Width = 0.6;

			return Cut;
		}

		/**
		 * Long hair from a parting: its length, its body, and how it waves.
		 */
		HairForm::FCut Long(const double Length, const double Volume, const double Wave, const double WaveLength, const double Parting)
		{
			HairForm::FCut Cut;
			Cut.Flow = EFlow::Parted;
			Cut.Length = Length;
			Cut.SideLength = 0.9 * Length;
			Cut.Lift = 18.0;
			Cut.Volume = Volume;
			Cut.Fall = 0.5;
			Cut.Wave = Wave;
			Cut.WaveLength = WaveLength;
			Cut.Width = 1.05;
			Cut.Raggedness = 0.14;
			Cut.Parting = Parting;
			Cut.Locks = 2400;

			return Cut;
		}

		/**
		 * A man's grown cut, combed to both sides of a parting and left to fall.
		 */
		HairForm::FCut SideParted()
		{
			HairForm::FCut Cut = Long(10.5, 1.4, 0.2, 9.0, 3.0);
			Cut.SideLength = 4.0;
			Cut.Lift = 20.0;
			Cut.Fall = 0.32;
			Cut.Width = 0.7;
			Cut.Raggedness = 0.3;
			Cut.Locks = 3000;

			return Cut;
		}

		/**
		 * Hair tied at a place, with a tail of a length, or a bun for 0.
		 */
		HairForm::FCut Tied(const FVector& Tie, const double Tail)
		{
			HairForm::FCut Cut;
			Cut.Flow = EFlow::Tied;
			Cut.Lift = 6.0;
			Cut.Volume = 0.7;
			Cut.Wave = 0.05;
			Cut.Width = 0.8;
			Cut.Locks = 2400;
			Cut.Tie = Tie;
			Cut.Tail = Tail;

			return Cut;
		}

		/**
		 * Tight curls standing off the head.
		 */
		HairForm::FCut Curly(const double Length, const double Volume)
		{
			HairForm::FCut Cut;
			Cut.Length = Length;
			Cut.SideLength = 0.7 * Length;
			Cut.Lift = 70.0;
			Cut.Volume = Volume;
			Cut.Fall = 0.06;
			Cut.Wave = 0.55;
			Cut.WaveLength = 2.4;
			Cut.Width = 0.7;
			Cut.Locks = 4200;

			return Cut;
		}

		/**
		 * A shorn head.
		 */
		HairForm::FCut Shorn()
		{
			HairForm::FCut Cut;
			Cut.Locks = 0;

			return Cut;
		}

		/**
		 * A man's body of a weight with a head.
		 */
		BodyForm::FShape Man(const double Weight, const HeadForm::FShape& Head)
		{
			return {.Head = Head, .Feminine = 0.0, .Weight = Weight};
		}

		/**
		 * A woman's body of a weight with a head.
		 */
		BodyForm::FShape Woman(const double Weight, const HeadForm::FShape& Head)
		{
			return {.Head = Finer(Head), .Feminine = 1.0, .Weight = Weight};
		}
	}

	TConstArrayView<FPersonDesign> CrowdDesigns()
	{
		static const FPersonDesign Designs[] = {
			{.Name = TEXT("Jonas"), .Shape = Man(0.0, {.Jaw = 1.04, .Fullness = 0.98, .Nose = 1.0}), .Hair = Short(5.2, 1.3, 35.0, 1.3, 0.0, 0.9), .Stubble = 0.45, .Top = ETop::Tee},
			{.Name = TEXT("Mia"), .TypicalHeight = 1.67, .Shape = Woman(0.0, {.Breadth = 1.0, .Jaw = 0.97, .Nose = 0.98, .Lips = 1.05}), .Hair = Long(42.0, 1.5, 0.3, 14.0, 2.5), .Makeup = 0.5, .Top = ETop::Tank},
			{.Name = TEXT("Marek"),
				.Shape = Man(0.14, {.Breadth = 1.07, .FaceLength = 0.95, .Jaw = 1.12, .Chin = 1.15, .Fullness = 1.12, .Brow = 1.25, .Nose = 1.15, .NoseBreadth = 1.22, .Folds = 1.5, .Ears = 1.1, .Neck = 1.12}),
				.Hair = Shorn(),
				.Stubble = 0.6,
				.Beard = 2.2,
				.Top = ETop::Tee},
			{.Name = TEXT("Lena"),
				.TypicalHeight = 1.67,
				.Shape = Woman(-0.05, {.Breadth = 0.96, .Length = 1.03, .FaceLength = 1.06, .Jaw = 0.92, .Fullness = 0.94, .Cheekbones = 1.12, .Nose = 0.93, .Lips = 1.15}),
				.Hair = Tied(FVector(0.0, -10.2, 4.5), 30.0),
				.Makeup = 0.3,
				.Top = ETop::Tee},
			{.Name = TEXT("Tariq"),
				.Shape = Man(-0.04, {.Breadth = 0.97, .Length = 1.02, .FaceLength = 1.05, .Jaw = 0.94, .Fullness = 0.94, .Brow = 1.15, .Nose = 1.28, .NoseBreadth = 1.05, .Lips = 1.15, .Folds = 0.8}),
				.Hair = Short(3.0, 0.7, 55.0, 0.9, 0.4, 0.4),
				.Stubble = 0.7,
				.Beard = 0.9,
				.Top = ETop::Hoodie},
			{.Name = TEXT("Amara"),
				.TypicalHeight = 1.67,
				.Shape = Woman(0.06, {.Breadth = 1.04, .Length = 1.03, .FaceLength = 0.96, .Jaw = 1.0, .Fullness = 1.05, .Nose = 0.82, .NoseBreadth = 1.35, .Lips = 1.45}),
				.Hair = Curly(9.0, 3.2),
				.Makeup = 0.4,
				.Top = ETop::LongSleeve},
			{.Name = TEXT("Felix"),
				.Shape = Man(-0.08, {.Breadth = 0.94, .FaceLength = 1.07, .Jaw = 0.88, .Chin = 0.85, .Fullness = 0.9, .Brow = 0.8, .Nose = 1.1, .NoseBreadth = 0.88, .Folds = 0.4, .Ears = 1.35, .Neck = 0.92}),
				.Hair = SideParted(),
				.Stubble = 0.1,
				.bWearsGlasses = true,
				.Top = ETop::LongSleeve},
			{.Name = TEXT("Sofia"),
				.TypicalHeight = 1.67,
				.Shape = Woman(0.0, {.Breadth = 1.01, .FaceLength = 0.95, .Jaw = 0.9, .Fullness = 1.05, .Cheekbones = 1.05, .Nose = 1.12, .Lips = 0.92}),
				.Hair = Tied(FVector(0.0, -7.4, 9.6), 0.0),
				.Makeup = 0.6,
				.Top = ETop::Hoodie},
			{.Name = TEXT("Bruno"),
				.Shape = Man(0.06, {.Breadth = 1.03, .FaceLength = 0.98, .Jaw = 1.08, .Chin = 1.05, .Fullness = 1.08, .Nose = 0.9, .NoseBreadth = 1.1, .Lips = 0.9, .Folds = 1.1, .Ears = 1.2, .Neck = 1.08}),
				.Hair = Short(2.6, 1.4, 20.0, 0.5, 0.0, 0.0),
				.Stubble = 0.5,
				.Headwear = EHeadwear::CapBackwards,
				.Top = ETop::Tee},
			{.Name = TEXT("Yuki"),
				.TypicalHeight = 1.64,
				.Shape = Woman(-0.08, {.Breadth = 1.06, .Length = 0.97, .FaceLength = 0.94, .Jaw = 0.98, .Fullness = 1.08, .Cheekbones = 1.1, .Nose = 0.72, .NoseBreadth = 1.08, .Lips = 0.95}),
				.Hair = Long(21.0, 1.6, 0.12, 12.0, 0.5),
				.Makeup = 0.3,
				.Top = ETop::LongSleeve},
			{.Name = TEXT("Dario"),
				.Shape = Man(0.0, {.Breadth = 1.0, .FaceLength = 1.03, .Jaw = 1.0, .Fullness = 0.95, .Brow = 1.1, .Nose = 1.4, .NoseBreadth = 1.0, .Lips = 0.85, .Folds = 1.8, .Larynx = 1.3}),
				.Hair = Short(4.2, 2.0, 30.0, 0.9, 1.6, 0.2),
				.Stubble = 0.55,
				.Headwear = EHeadwear::Beanie,
				.Top = ETop::Hoodie},
			{.Name = TEXT("Greta"),
				.TypicalHeight = 1.67,
				.Shape = Woman(0.08, {.Breadth = 0.99, .FaceLength = 1.03, .Jaw = 1.08, .Chin = 1.1, .Fullness = 1.08, .Nose = 1.25, .Lips = 0.88, .Folds = 2.2}),
				.Hair = Long(33.0, 1.9, 0.7, 7.0, -2.0),
				.bWearsGlasses = true,
				.Top = ETop::Tee},
		};

		return Designs;
	}

	const FPersonDesign& PerformerDesign()
	{
		static const FPersonDesign Design = {.Name = TEXT("Performer"),
			.Shape = Man(0.0, {.Breadth = 0.98, .FaceLength = 1.02, .Jaw = 1.05, .Cheekbones = 1.06, .Nose = 1.06, .Folds = 0.9}),
			.Hair = Short(6.0, 1.0, 40.0, 1.5, 0.0, 1.0),
			.Stubble = 0.6,
			.Beard = 0.7,
			.Headwear = EHeadwear::Headphones,
			.Top = ETop::Tee};

		return Design;
	}
}
