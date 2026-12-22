#pragma once

#include "CoreMinimal.h"

/**
 * The rig's laser projectors are all one class, a 30 W RGB show laser on galvanometer scanners, modelled on
 * Laserworld's PL-30.000RGB MK3. What the data sheet publishes (Laserworld (Switzerland) AG, "Laserworld PL-30.000RGB
 * MK3" technical data sheet, printed 12 May 2026,
 * leisuretec.co.uk/cdn/shop/files/Laserworld_PL-30_000RGB_MK3_DataSheet.pdf):
 * - 30 W guaranteed at the aperture, from diodes: red 9 W at 638 nm, green 12 W at 520 nm, blue 12 W at 450 nm, mixed
 *   by analogue modulation of each line;
 * - a beam of about 6.5 mm with a divergence of 1.0 mrad (the sheet's footnote: the divergence's full width at half
 *   maximum);
 * - scanners of 40 kpps at 8° (the ILDA test pattern's rate at an 8° optical angle) and a largest scan angle of 50°;
 * - safety settings stored in the projector, which apply in every mode of control.
 * Each line's colour and luminous efficacy are the CIE 1931 2° colour-matching functions at its wavelength (CIE
 * 015:2018; 638 nm interpolated between the 630 and 640 nm rows), so the beams' colour is the mixture of three spectral
 * lines, a yellow red and green together.
 *
 * Estimates, which a high-speed photodiode trace of the projector drawing a figure from its controller would settle:
 * how long the controller dwells on each beam (12 points, a beam show's usual brightness setting), how long a jump
 * between two beams takes, blanked (the scanner's travel time, which grows with the root of the jump's angle as for any
 * motor at its torque, scaled so the rated 8° takes 8 points, plus 3 points of settling), how closely it sets the
 * points of an unbroken line (2 a degree) and how many it holds the beam for where a line starts and ends (6: the
 * anchor points a controller adds there, https://wiki.pangolin.com/doku.php?id=quickshow%3Aprojector_settings, which
 * make a scanned figure's ends brighter than its lines).
 *
 * The audience's clearance is the 3 m a show laser's beams keep above any surface the audience stands on:
 * - the maker's rule: project "above audience head level – at least 3m above floor level" (Kvant, "Spectrum series user
 *   manual" v181220, p. 6);
 * - the condition of the US FDA's standard variance for a laser light show: 3 m above the surface where the audience is
 *   reasonably expected to stand, and 2.5 m to the side of or below where it can be (ILDA, "Laser Light Show Safety
 *   Overview", v7, https://www.ilda.com/resources/Safety/Laser_Light_Show_Safety_Overview_One_Page-v7-ILDA-logo.pdf);
 * - in the UK no distance is set: HSE's "The safety of laser lighting displays" (INDG224,
 *   https://www.hse.gov.uk/pubns/indg224.htm), whose industry guide replaced the withdrawn HS(G)95, asks for a risk
 *   assessment and names the controls, blanking plates and scan-failure safety systems among them.
 *
 * A real controller does not refuse a cue that would cross it: the projector's safety zones mask (blank) the beams that
 * would, in every mode, as the data sheet says of its stored settings. So the personality blanks them, and the desk
 * takes any cue.
 *
 * A beam into a lens damages the camera's sensor, so the producers of televised shows work with their clients to "avoid
 * TV camera locations" (ILDA, "Camera sensor damage", https://ilda.com/camera-sensor-damage.htm, which gives no
 * distance). The tool for it is the projector's attenuation map, "a 64 by 64 "pixel" brightness control map" over the
 * scan field, each cell at 0 to 100 % (Pangolin, BEYOND's manual, "Projection zones",
 * https://wiki.pangolin.com/beyond:projection_zones-new). So the cell is the map's own grain, and how the stage uses
 * it is its own choice: dark for half a cell each way and 10 cm round the lens, back at the full level from the second
 * cell on, and told where the camera stands at every moment, the moving crane's too. No source describes a map that
 * follows a camera.
 */
namespace Perihelion
{
	/**
	 * One diode line of a projector.
	 */
	struct FLaserLine
	{
		/**
		 * The line's wavelength, nanometres.
		 */
		double Nanometres = 0.0;

		/**
		 * Its optical power at the aperture at full modulation, watts.
		 */
		double Watts = 0.0;

		/**
		 * The colour-matching function x̄ at its wavelength (CIE 1931 2°).
		 */
		double X = 0.0;

		/**
		 * The colour-matching function ȳ at its wavelength, the line's luminous efficacy as a share of the eye's best.
		 */
		double Y = 0.0;

		/**
		 * The colour-matching function z̄ at its wavelength.
		 */
		double Z = 0.0;
	};

	/**
	 * A laser projector's published numbers and its controller's beam drawing.
	 */
	struct FLaserPersonality
	{
		/**
		 * The red, green and blue lines, in the order of a laser's colour channels.
		 */
		FLaserLine Lines[3];

		/**
		 * The beam's diameter at the aperture, metres.
		 */
		double BeamDiameterMetres = 0.0;

		/**
		 * The angle the beam widens by from there, radians, full.
		 */
		double DivergenceRadians = 0.0;

		/**
		 * The scanners' rated speed, points a second.
		 */
		double PointsPerSecond = 0.0;

		/**
		 * The optical angle that speed is rated at, degrees.
		 */
		double RatedStepDegrees = 0.0;

		/**
		 * The largest scan angle, degrees, full: the scanners reach half of it either side of the projector's axis,
		 * across and up.
		 */
		double ScanDegrees = 0.0;

		/**
		 * How many points the controller draws a beam for in each pass of its scan.
		 */
		double DwellPoints = 0.0;

		/**
		 * How many points a jump of the rated step takes, the beam blanked.
		 */
		double RatedJumpPoints = 0.0;

		/**
		 * How many points the scanner settles for after any jump, the beam blanked still.
		 */
		double SettlePoints = 0.0;

		/**
		 * How many points the controller draws an unbroken line with, a degree.
		 */
		double LinePointsPerDegree = 0.0;

		/**
		 * How many points it holds the beam for at each end of such a line.
		 */
		double AnchorPoints = 0.0;

		/**
		 * How far over the floor the beams keep wherever they cross the audience, metres.
		 */
		double AudienceClearanceMetres = 0.0;

		/**
		 * How many cells the projector's attenuation map divides the scan field into, across and up, each with a level
		 * of its own.
		 */
		double ZoneMapCells = 0.0;

		/**
		 * The margin round a camera's lens no light enters, metres, whatever the distance: the stage's own number.
		 */
		double CameraMarginMetres = 0.0;

		/**
		 * How many cells of the map lie dark each way round a camera, beyond the margin. The cell is the map's own
		 * grain; half of one each way, so that the dark middle is one cell wide, is the stage's own choice.
		 */
		double ZoneDarkCells = 0.0;

		/**
		 * Over how many cells more the light comes back to its full level: the stage's own choice.
		 */
		double ZoneFadeCells = 0.0;
	};

	namespace LaserPersonalities
	{
		/**
		 * The 30 W RGB show laser every projector of the rig is.
		 */
		inline constexpr FLaserPersonality ShowLaser = {
			.Lines =
				{
					{.Nanometres = 638.0, .Watts = 9.0, .X = 0.48680, .Y = 0.19300, .Z = 0.00003},
					{.Nanometres = 520.0, .Watts = 12.0, .X = 0.06327, .Y = 0.71000, .Z = 0.07825},
					{.Nanometres = 450.0, .Watts = 12.0, .X = 0.33620, .Y = 0.03800, .Z = 1.77211},
				},
			.BeamDiameterMetres = 0.0065,
			.DivergenceRadians = 0.001,
			.PointsPerSecond = 40000.0,
			.RatedStepDegrees = 8.0,
			.ScanDegrees = 50.0,
			.DwellPoints = 12.0,
			.RatedJumpPoints = 8.0,
			.SettlePoints = 3.0,
			.LinePointsPerDegree = 2.0,
			.AnchorPoints = 6.0,
			.AudienceClearanceMetres = 3.0,
			.ZoneMapCells = 64.0,
			.CameraMarginMetres = 0.1,
			.ZoneDarkCells = 0.5,
			.ZoneFadeCells = 1.5,
		};
	}
}
