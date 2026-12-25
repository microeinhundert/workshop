#include "Props/SmokeMachineMeshes.h"

namespace Perihelion::SmokeMachineMeshes
{
	namespace
	{
		/**
		 * The material id of the coated housings and the cases' panels.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal: outlets, screws, the cases' edges.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: feet, vents, hoses, leads and the dark of an outlet.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the moulded plastic of canisters and caps.
		 */
		constexpr int32 Plastic = FinishMaterialId(EFinish::DarkComposite);

		/**
		 * The material id of the fine grilles before a fan.
		 */
		constexpr int32 Grille = FinishMaterialId(EFinish::FineGrille);

		/**
		 * The material id of the lamps' glass.
		 */
		constexpr int32 Glass = FinishMaterialId(EFinish::LensGlass);

		/**
		 * The material id of a display's light.
		 */
		constexpr int32 Display = FinishMaterialId(EFinish::LitControlCyan);

		/**
		 * The material id of the lamp that says the exchanger is at heat.
		 */
		constexpr int32 Ready = FinishMaterialId(EFinish::LitControlGreen);

		/**
		 * The radius of a power or data lead.
		 */
		constexpr double LeadRadius = 0.0045;

		/**
		 * A machine's control panel: a recessed plate with its display, four keys and the ready lamp, facing its own
		 * +z.
		 */
		FPlanModel ControlPanel()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.15, 0.052, 0.006), 0.002, Matte);
			Model.Block(FVector(-0.034, 0.004, 0.0035), FVector(0.058, 0.024, 0.003), 0.001, Glass);

			// Two lines of a menu, each character a lit cell; the shorter line leaves its last cells dark.
			for (int32 Cell = 0; Cell < 19; ++Cell)
			{
				Model.Block(FVector(-0.0585 + 0.0045 * (Cell % 11), Cell < 11 ? 0.0085 : -0.0005, 0.0051), FVector(0.0031, 0.0048, 0.0004), 0.0, Display);
			}

			for (int32 Key = 0; Key < 4; ++Key)
			{
				Model.Drum(FVector(0.014 + 0.014 * Key, 0.004, 0.005), FVector::ZAxisVector, 0.0045, 0.005, 0.001, Trim);
			}

			Model.Drum(FVector(0.068, 0.004, 0.004), FVector::ZAxisVector, 0.0025, 0.003, 0.0005, Ready);
			return Model;
		}

		/**
		 * The sockets of a machine's back, facing its own -z: mains, and data in and through.
		 */
		FPlanModel Sockets()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.16, 0.05, 0.004), 0.0015, Trim);

			for (const double Across : {-0.055, 0.005, 0.05})
			{
				Model.Drum(FVector(Across, 0.0, -0.005), FVector::ZAxisVector, Across < 0.0 ? 0.015 : 0.012, 0.012, 0.002, Matte);
			}

			return Model;
		}

		/**
		 * The mains and the data lead from a machine's back down to the deck and off upstage, from where their plugs
		 * sit.
		 */
		void AddLeads(FPlanModel& Model, const FVector& Mains, const FVector& Data, const double Reach)
		{
			for (const FVector& Plug : {Mains, Data})
			{
				const double Aside = Plug.X < Data.X ? -0.05 : 0.05;
				Model.Rod(Plug, Plug - FVector(0.0, 0.0, 0.05), 0.011, Matte);
				const FVector Lead[] = {Plug - FVector(0.0, 0.0, 0.045), Plug - FVector(0.0, 0.03, 0.09), FVector(Plug.X + 0.4 * Aside, LeadRadius, Plug.Z - 0.16), FVector(Plug.X + Aside, LeadRadius, Plug.Z - 0.55 * Reach),
					FVector(Plug.X + 0.2 * Aside, LeadRadius, Plug.Z - Reach)};
				Model.Cable(Lead, LeadRadius, Matte);
			}
		}

		/**
		 * A moulded canister standing on its own origin, its cap and neck at one end of its shoulder and a grip in the
		 * other.
		 */
		FPlanModel Canister(const FVector& Size)
		{
			FPlanModel Model = FPlanModel::ForProp();
			const double Neck = 0.5 * Size.Z - 0.045;
			Model.Block(FVector(0.0, 0.42 * Size.Y, 0.0), FVector(Size.X, 0.84 * Size.Y, Size.Z), 0.022, Plastic);
			// The mould's waists, which keep a full canister from bulging.
			Model.Block(FVector(0.0, 0.3 * Size.Y, 0.0), FVector(Size.X + 0.005, 0.022, Size.Z + 0.005), 0.008, Plastic);
			Model.Block(FVector(0.0, 0.55 * Size.Y, 0.0), FVector(Size.X + 0.005, 0.022, Size.Z + 0.005), 0.008, Plastic);
			Model.Drum(FVector(0.0, 0.88 * Size.Y, Neck), FVector::YAxisVector, 0.024, 0.09 * Size.Y, 0.003, Plastic);
			Model.Drum(FVector(0.0, 0.94 * Size.Y, Neck), FVector::YAxisVector, 0.03, 0.022, 0.004, Matte);
			const FVector Grip[] = {FVector(0.0, 0.82 * Size.Y, Neck - 0.05), FVector(0.0, 0.97 * Size.Y, Neck - 0.075), FVector(0.0, 0.97 * Size.Y, -Neck + 0.02), FVector(0.0, 0.82 * Size.Y, -Neck - 0.005)};
			Model.Cable(Grip, 0.011, Plastic);
			return Model;
		}

		/**
		 * Louvres in a side: slats one over another, facing out along x.
		 */
		void AddLouvres(FPlanModel& Model, const FVector& Lowest, const int32 Slats, const double Pitch, const double Length)
		{
			for (int32 Slat = 0; Slat < Slats; ++Slat)
			{
				Model.Block(Lowest + FVector(0.0, Pitch * Slat, 0.0), FVector(0.008, 0.45 * Pitch, Length), 0.0015, Matte, FPlanModel::Turn(FVector::ZAxisVector, Lowest.X < 0.0 ? 28.0 : -28.0));
			}
		}
	}

	FPlanModel VerticalFogger()
	{
		constexpr double Top = 0.262;
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, 0.142, 0.0), FVector(0.33, 0.236, 0.31), 0.026, Body);
		Model.Block(FVector(0.0, 0.036, 0.0), FVector(0.345, 0.03, 0.325), 0.01, Matte);

		for (const double Side : {-1.0, 1.0})
		{
			for (const double Along : {-1.0, 1.0})
			{
				Model.Drum(FVector(0.13 * Side, 0.011, 0.12 * Along), FVector::YAxisVector, 0.021, 0.022, 0.004, Matte);
				Model.Drum(FVector(0.143 * Side, Top - 0.001, 0.133 * Along), FVector::YAxisVector, 0.006, 0.004, 0.001, Trim);
			}

			// A handle on each side, over the louvres that cool the pump.
			const FVector Handle[] = {FVector(0.163 * Side, 0.205, -0.075), FVector(0.184 * Side, 0.21, -0.06), FVector(0.184 * Side, 0.21, 0.06), FVector(0.163 * Side, 0.205, 0.075)};
			Model.Cable(Handle, 0.007, Trim);
			AddLouvres(Model, FVector(0.166 * Side, 0.075, 0.0), 6, 0.016, 0.2);
		}

		// The outlet: a heat shield's collar, the lamps in its ring, and the nozzle standing out of its middle.
		Model.Drum(FVector(0.0, Top + 0.004, 0.0), FVector::YAxisVector, 0.128, 0.012, 0.004, Trim);
		Model.Drum(FVector(0.0, Top + 0.011, 0.0), FVector::YAxisVector, 0.116, 0.008, 0.002, Matte);

		for (int32 Lamp = 0; Lamp < 14; ++Lamp)
		{
			const double Turn = UE_DOUBLE_TWO_PI * Lamp / 14.0;
			const FVector Place(0.089 * FMath::Cos(Turn), Top + 0.014, 0.089 * FMath::Sin(Turn));
			Model.Drum(Place, FVector::YAxisVector, 0.0155, 0.008, 0.002, Trim);
			Model.Drum(Place + FVector(0.0, 0.003, 0.0), FVector::YAxisVector, 0.0125, 0.006, 0.0025, Glass);
		}

		const FVector2D Shield[] = {{0.05, Top + 0.012}, {0.046, Top + 0.032}, {0.036, Top + 0.04}, {0.034, Top + 0.048}, {0.027, Top + 0.048}, {0.025, Top + 0.02}, {0.0, Top + 0.018}};
		Model.Turned(FVector::ZeroVector, FVector::YAxisVector, Shield, Trim);
		Model.Drum(FVector(0.0, Top + 0.0195, 0.0), FVector::YAxisVector, 0.0245, 0.002, 0.0005, Matte);

		Model.Append(ControlPanel(), FTransform(FPlanModel::Turn(FVector::XAxisVector, -8.0), FVector(0.0, 0.19, 0.1565)));
		Model.Append(Sockets(), FTransform(FVector(0.03, 0.085, -0.1565)));

		// The tank's filler and the hose that draws from it, on the back.
		Model.Drum(FVector(-0.105, 0.19, -0.163), FVector::ZAxisVector, 0.026, 0.02, 0.004, Plastic);
		Model.Drum(FVector(-0.105, 0.19, -0.176), FVector::ZAxisVector, 0.021, 0.012, 0.003, Matte);
		const FVector Hose[] = {FVector(-0.075, 0.12, -0.155), FVector(-0.08, 0.115, -0.183), FVector(-0.02, 0.15, -0.19), FVector(0.055, 0.185, -0.18), FVector(0.06, 0.19, -0.155)};
		Model.Cable(Hose, 0.005, Plastic);
		AddLeads(Model, FVector(-0.025, 0.085, -0.17), FVector(0.035, 0.085, -0.17), 0.62);
		return Model;
	}

	FPlanModel FanGenerator()
	{
		constexpr double Castor = 0.09;
		constexpr double Wide = 0.47;
		constexpr double Tall = 0.78;
		constexpr double Deep = 0.94;
		constexpr double Panel = 0.012;
		constexpr double Bay = 0.33;
		const double Front = Deep / 2.0;
		const double Middle = Castor + Tall / 2.0;
		FPlanModel Model = FPlanModel::ForProp();

		// The case, its front and its lid's place open: two sides, a floor, a top, a back and the shelf between the
		// canister's bay and the machine.
		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector((Wide - Panel) / 2.0 * Side, Middle, 0.0), FVector(Panel, Tall, Deep), 0.002, Body);
			AddLouvres(Model, FVector((Wide / 2.0 + 0.001) * Side, Castor + 0.47, -0.2), 7, 0.026, 0.3);
			// A recessed handle in its dish.
			Model.Block(FVector((Wide / 2.0 + 0.001) * Side, Castor + 0.56, 0.2), FVector(0.004, 0.1, 0.16), 0.0015, Trim);
			Model.Rod(FVector((Wide / 2.0 + 0.012) * Side, Castor + 0.55, 0.15), FVector((Wide / 2.0 + 0.012) * Side, Castor + 0.55, 0.25), 0.006, Matte);

			for (const double Along : {-1.0, 1.0})
			{
				const FVector Wheel(0.17 * Side, 0.045, 0.37 * Along);
				Model.Drum(Wheel, FVector::XAxisVector, 0.045, 0.032, 0.008, Matte);
				Model.Block(Wheel + FVector(0.0, 0.04, 0.0), FVector(0.05, 0.012, 0.07), 0.003, Trim);
				Model.Block(FVector((Wide / 2.0 - 0.006) * Side, Middle, (Front - 0.006) * Along), FVector(0.026, Tall, 0.026), 0.003, Trim);

				for (const double Up : {-1.0, 1.0})
				{
					Model.Block(FVector((Wide / 2.0 - 0.006) * Side, Middle + (Tall / 2.0 - 0.006) * Up, 0.0), FVector(0.026, 0.026, Deep), 0.003, Trim);
					// A ball corner where three edges meet.
					Model.Block(FVector((Wide / 2.0 - 0.008) * Side, Middle + (Tall / 2.0 - 0.008) * Up, (Front - 0.008) * Along), FVector(0.052, 0.052, 0.052), 0.02, Trim);
				}
			}
		}

		for (const double Up : {-1.0, 1.0})
		{
			Model.Block(FVector(0.0, Middle + (Tall - Panel) / 2.0 * Up, 0.0), FVector(Wide, Panel, Deep), 0.002, Body);

			for (const double Along : {-1.0, 1.0})
			{
				Model.Block(FVector(0.0, Middle + (Tall / 2.0 - 0.006) * Up, (Front - 0.006) * Along), FVector(Wide, 0.026, 0.026), 0.003, Trim);
			}
		}

		Model.Block(FVector(0.0, Middle, -(Front - Panel / 2.0)), FVector(Wide, Tall, Panel), 0.002, Body);
		Model.Block(FVector(0.0, Castor + Bay, 0.02), FVector(Wide - 2.0 * Panel, Panel, Deep - 0.06), 0.002, Body);

		// The machine behind its front plate, and the blower's mouth in it, turned up as it blows.
		const FVector Mouth(0.0, 0.62, Front - 0.02);
		const FQuat Up = FPlanModel::Turn(FVector::XAxisVector, -12.0);
		Model.Block(FVector(0.0, Castor + Bay + 0.22, Front - 0.05), FVector(Wide - 2.0 * Panel, 0.42, 0.012), 0.003, Matte);
		FPlanModel Blower = FPlanModel::ForProp();
		const FVector2D Bell[] = {{0.158, -0.04}, {0.158, -0.018}, {0.146, 0.004}, {0.14, 0.03}, {0.133, 0.034}, {0.127, 0.03}, {0.125, -0.05}, {0.0, -0.05}};
		Blower.Turned(FVector::ZeroVector, FVector::ZAxisVector, Bell, Trim);
		Blower.Drum(FVector(0.0, 0.0, -0.045), FVector::ZAxisVector, 0.124, 0.004, 0.001, Grille);

		for (int32 Guard = 0; Guard < 4; ++Guard)
		{
			Blower.Ring(FVector(0.0, 0.0, 0.012), FVector::ZAxisVector, 0.025 + 0.029 * Guard, 0.0018, Trim);
		}

		for (int32 Spoke = 0; Spoke < 6; ++Spoke)
		{
			const double Turn = UE_DOUBLE_PI * Spoke / 3.0;
			Blower.Rod(FVector(0.018 * FMath::Cos(Turn), 0.018 * FMath::Sin(Turn), 0.012), FVector(0.126 * FMath::Cos(Turn), 0.126 * FMath::Sin(Turn), 0.012), 0.002, Trim);
			Blower.Drum(FVector(0.149 * FMath::Cos(Turn), 0.149 * FMath::Sin(Turn), -0.012), FVector::ZAxisVector, 0.005, 0.006, 0.001, Trim);
		}

		// The smoke's own outlet, in the middle of the blower's air.
		Blower.Drum(FVector(0.0, 0.0, 0.004), FVector::ZAxisVector, 0.03, 0.03, 0.004, Trim);
		Blower.Drum(FVector(0.0, 0.0, 0.0195), FVector::ZAxisVector, 0.018, 0.003, 0.0005, Matte);
		Model.Append(Blower, FTransform(Up, Mouth));
		Model.Append(ControlPanel(), FTransform(FVector(0.0, Castor + Tall - 0.05, Front - 0.041)));

		// The canister in the open bay, strapped, and its hose up through the shelf.
		Model.Append(Canister(FVector(0.27, 0.29, 0.38)), FTransform(FVector(0.0, Castor + Panel, 0.2)));
		Model.Block(FVector(0.0, Castor + Panel + 0.13, 0.2), FVector(0.284, 0.032, 0.394), 0.003, Matte);
		Model.Block(FVector(0.0, Castor + Panel + 0.13, 0.4), FVector(0.05, 0.042, 0.014), 0.003, Trim);
		const FVector Hose[] = {FVector(0.0, Castor + 0.27, 0.345), FVector(0.05, Castor + 0.312, 0.36), FVector(0.14, Castor + 0.3, 0.37), FVector(0.17, Castor + Bay + 0.03, 0.4), FVector(0.17, Castor + Bay + 0.08, 0.425)};
		Model.Cable(Hose, 0.0065, Plastic);
		Model.Append(Sockets(), FTransform(FVector(0.08, Castor + 0.5, -Front - 0.001)));
		AddLeads(Model, FVector(0.025, Castor + 0.5, -Front - 0.01), FVector(0.085, Castor + 0.5, -Front - 0.01), 0.3);
		return Model;
	}

	FPlanModel FogMachine()
	{
		constexpr double Axis = 0.235;
		const FQuat Tip = FPlanModel::Turn(FVector::XAxisVector, -12.0);
		FPlanModel Model = FPlanModel::ForProp();

		// The bracket: flat steel bent round the body, standing on rubber, with a hand wheel at each pivot.
		Model.Block(FVector(0.0, 0.016, 0.0), FVector(0.372, 0.006, 0.05), 0.001, Trim);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.183 * Side, 0.5 * Axis + 0.018, 0.0), FVector(0.006, Axis + 0.01, 0.05), 0.001, Trim);
			Model.Block(FVector(0.15 * Side, 0.0085, 0.0), FVector(0.05, 0.011, 0.34), 0.004, Matte);
			Model.Drum(FVector(0.192 * Side, Axis, 0.0), FVector::XAxisVector, 0.026, 0.02, 0.005, Matte);
			Model.Drum(FVector(0.174 * Side, Axis, 0.0), FVector::XAxisVector, 0.014, 0.014, 0.002, Trim);
		}

		FPlanModel Machine = FPlanModel::ForProp();
		Machine.Block(FVector(0.0, 0.0, 0.03), FVector(0.33, 0.21, 0.4), 0.018, Body);
		Machine.Block(FVector(0.0, 0.0, 0.232), FVector(0.31, 0.19, 0.014), 0.006, Matte);

		for (const double Side : {-1.0, 1.0})
		{
			AddLouvres(Machine, FVector(0.166 * Side, -0.055, 0.1), 7, 0.017, 0.13);
			Machine.Drum(FVector(0.14 * Side, 0.078, 0.241), FVector::ZAxisVector, 0.006, 0.005, 0.001, Trim);
			Machine.Drum(FVector(0.14 * Side, -0.078, 0.241), FVector::ZAxisVector, 0.006, 0.005, 0.001, Trim);
		}

		// The nozzle through its heat shield.
		const FVector2D Shield[] = {{0.062, 0.236}, {0.058, 0.252}, {0.04, 0.262}, {0.034, 0.292}, {0.026, 0.294}, {0.024, 0.262}, {0.0, 0.26}};
		Machine.Turned(FVector::ZeroVector, FVector::ZAxisVector, Shield, Trim);
		Machine.Drum(FVector(0.0, 0.0, 0.2615), FVector::ZAxisVector, 0.0235, 0.002, 0.0005, Matte);

		const FVector Handle[] = {FVector(0.0, 0.1, -0.03), FVector(0.0, 0.132, -0.015), FVector(0.0, 0.132, 0.095), FVector(0.0, 0.1, 0.11)};
		Machine.Cable(Handle, 0.009, Matte);
		Machine.Append(ControlPanel(), FTransform(FPlanModel::Turn(FVector::YAxisVector, 180.0), FVector(0.06, 0.07, -0.174)));

		// The shelf behind the body with the canister on it, and the hose from its cap into the pump.
		Machine.Block(FVector(0.0, -0.1, -0.25), FVector(0.3, 0.005, 0.17), 0.001, Trim);
		Machine.Block(FVector(0.0, -0.085, -0.333), FVector(0.3, 0.034, 0.005), 0.001, Trim);
		Machine.Append(Canister(FVector(0.13, 0.24, 0.24)), FTransform(FPlanModel::Turn(FVector::YAxisVector, 90.0), FVector(0.0, -0.097, -0.255)));
		const FVector Hose[] = {FVector(0.075, 0.13, -0.255), FVector(0.09, 0.16, -0.235), FVector(0.12, 0.12, -0.2), FVector(0.12, 0.02, -0.19), FVector(0.12, 0.0, -0.165)};
		Machine.Cable(Hose, 0.0055, Plastic);
		Model.Append(Machine, FTransform(Tip, FVector(0.0, Axis, 0.0)));
		Model.Append(Sockets(), FTransform(FVector(-0.075, 0.2, -0.172)));
		AddLeads(Model, FVector(-0.13, 0.2, -0.18), FVector(-0.07, 0.2, -0.18), 0.6);
		return Model;
	}
}
