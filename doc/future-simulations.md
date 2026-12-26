# Future simulation ideas

This is a teaching and design notebook. Each numbered item describes one proposed screen. Read across a sequence as a student would, from making a prediction to collecting evidence and testing an explanation. The screens can also stand alone for a short classroom demonstration.

The ideas came from comparing the [PhET catalog](https://phet.colorado.edu/en/simulations/browse) with [OpenLyceum’s catalog](../structure/repos.json). Coverage changes, and related activities sometimes live under different titles. **Extension** identifies a particularly close match in OpenLyceum. Check the current screens before deciding whether to add a screen or [start a new simulation](add-simulation.md). Inclusion here makes no commitment to build or publish a project.

## Where to start

| First prototype | What makes it worth trying | Evidence that the prototype works |
| --- | --- | --- |
| [Rolling Without Slipping](#rolling-without-slipping) | A small change in the pull angle can reverse a spool’s motion. | Students locate the reversal angle before releasing a second spool. |
| [Entropy and Microstates](#entropy-and-microstates) | Students can watch a rare event become commonplace by reducing the system size. | They predict which of two systems will fluctuate more as a fraction of its size. |
| [Gauss’s Law](#gausss-law) | A large field can coexist with zero net flux. | Students predict the effect of deforming a surface around an external charge. |
| [Sampling and Aliasing](#sampling-and-aliasing) | A wheel and a sampled signal can share one time control. | Students design a second measurement that distinguishes two plausible frequencies. |
| [Computed Tomography](#computed-tomography) | Students create the data that produce their own reconstruction artifacts. | They recover a hidden feature on a limited exposure budget. |

The rest of the initial shortlist includes Polarization Lab, Non-Inertial Reference Frames, Millikan Oil Drop Experiment, Divergence and Curl, Transmission Lines, Galaxy Rotation Curves, Taylor Series, Ising Model, PID Controller and Brachistochrone.

## Browse by subject

- [Mechanics](#mechanics)
- [Electricity and magnetism](#electricity-and-magnetism)
- [Thermodynamics and statistical mechanics](#thermodynamics-and-statistical-mechanics)
- [Waves and optics](#waves-and-optics)
- [Modern physics](#modern-physics)
- [Experimental techniques](#experimental-techniques)
- [Astronomy](#astronomy)
- [Mathematics](#mathematics)
- [Chemistry and materials](#chemistry-and-materials)
- [Interdisciplinary applications](#interdisciplinary-applications)

## Design choices to share across projects

- Let students freeze motion, step through an event and overlay two trials. Provide keyboard controls and numerical or textual equivalents for visual measurements.
- For mystery samples, keep the underlying values fixed across screens. Let students record a prediction and inspect residuals before revealing the answer. A repeatable random seed lets a class discuss the same case.
- Start with an ideal instrument. Introduce resolution, noise and calibration errors separately so students can identify their effects. Offer a data table and CSV export for analysis in DataLab.
- For computational models, distinguish physical parameters from numerical settings. Test conservation laws, limiting cases and convergence before treating a surprising result as physics.

## Mechanics

### Rolling Without Slipping

1. **Contact point** — Mark points on a rolling wheel. Switch between ground and axle frames and predict which point is momentarily at rest.
2. **Race** — Redistribute mass between hub and rim while holding radius and total mass fixed. Rank finishing times on a rough incline.
3. **Pull the spool** — Vary the pull angle and inner radius. Extend the string’s line of action to predict when the torque about the contact point changes sign.
4. **Slip and grip** — Set independent initial spin and translation. Plot contact velocity and friction until rolling begins, then check the force needed to maintain it.

### Non-Inertial Reference Frames

1. **Accelerating train** — Release a ball in an accelerating carriage. Compare synchronized tracks from the platform and carriage.
2. **Turntable** — Launch a puck across a rotating disk. Reverse the rotation and predict the apparent deflection.
3. **Hit the target** — Aim at a moving receiver from the rotating frame. Toggle centrifugal and Coriolis terms in the prediction and compare with the recorded path.

### Gyroscopes and Precession

**Extension** for [Precession](https://github.com/OpenLyceum/Precession).

1. **Impulse** — Apply a short torque to a spinning wheel and construct the change in angular momentum tip to tail.
2. **Steady motion** — Vary spin and lever arm and test the fast-spin approximation against measured precession periods.
3. **Nutation** — Release the same wheel with different initial precession rates. Find the launch that minimizes wobble.

### Center of Mass

1. **Build** — Arrange point masses and locate the balance point before revealing the weighted coordinates.
2. **Suspend** — Hang an irregular plate from two pins in succession. Intersect the plumb lines and verify with a third suspension.
3. **Throw** — Toss the plate with adjustable spin. Track a corner and the center of mass to identify the parabolic trajectory.

### Statics and Structures

1. **Supports** — Move a load along a supported beam and predict the two scale readings.
2. **Truss** — Assemble a pin-jointed bridge. Isolate a joint and balance the member forces to identify compression and tension.
3. **Load test** — Move a cart across the bridge. Strengthen the first overloaded member under a material budget and retest.

### Rocket Equation

1. **Exhaust** — Eject equal packets of mass from a cart. Compare successive speed changes as the cart gets lighter.
2. **Burn** — Set exhaust speed and fuel fraction. Compare the measured free-space velocity change with the logarithmic prediction.
3. **Staging** — Allocate fuel and dry mass between stages. Maximize delivered payload for a specified velocity change.

### Granular Materials

1. **Pile** — Pour grains with adjustable friction and measure the resting slope over repeated trials.
2. **Avalanche** — Tilt a tray slowly, then lower it. Compare the angles at which motion starts and stops.
3. **Hopper** — Vary outlet width in grain diameters. Measure discharge rate and the fraction of trials that jam.

### Brachistochrone

1. **Race** — Draw two frictionless tracks between fixed endpoints. Predict the winner and compare travel times.
2. **Shape** — Move control points and inspect time spent on each segment. Find when a steeper start compensates for a longer path.
3. **Cycloid** — Overlay the cycloid generated by a rolling circle. Move the endpoint and try to improve on its time.

## Electricity and magnetism

### Gauss’s Law

1. **Surface patch** — Tilt a small area in a uniform field and compare projected area with signed flux.
2. **Closed surface** — Move an external charge close to a box. Sum the contributions of its faces and explain the cancellation.
3. **Deform** — Stretch a mesh around several charges. Predict when the total changes and refine the mesh to check numerical error. Flag charges on the boundary.
4. **Mystery charges** — Use overlapping surfaces and a flux meter to infer the net charge in each region. Identify configurations the measurements cannot distinguish.
### Ampère’s Law

1. **Wire** — Sample the tangential magnetic field around a circular path. Double the radius and compare circulation.
2. **Paths** — Draw a closed loop around several steady currents. Reverse its orientation and tally signed crossings.
3. **Hidden currents** — Use a sequence of loops to isolate unknown currents. Explain why a zero reading need not mean an empty loop.

### Conductors and Cavities

1. **Induction** — Bring a charge near a neutral conductor and map induced surface charge and interior field.
2. **Grounding** — Change the order of grounding and removing the source. Predict the final net charge.
3. **Cavity** — Place a charge off center in a closed cavity. Compare the integrated inner and outer surface charges for isolated and grounded shells.

### Method of Images

1. **Mirror charge** — Adjust a fictitious charge until probes along a grounded plane all read zero potential.
2. **Surface charge** — Sample the normal field just outside the plane and reconstruct the induced charge density.
3. **Force** — Measure attraction at different heights. Test the distance law using the separation from the image.

### Hall Effect

1. **Drift** — Reverse the magnetic field and carrier sign while holding conventional current fixed. Predict the side that becomes positive.
2. **Balance** — Watch charge accumulate until electric and magnetic forces balance. Measure the transverse voltage.
3. **Unknown sample** — Sweep current and field for a slab of known thickness. Infer carrier sign and density in a single-carrier model.

### Transmission Lines

1. **Pulse** — Send a short pulse down a cable and time its arrival at movable probes.
2. **Termination** — Adjust the load from a short to an open circuit. Measure the signed reflection coefficient and find a match.
3. **Cable fault** — Use only the source trace to estimate the location and type of a hidden impedance change.

### Electric Motors

1. **Loop** — Rotate a current loop in a magnetic field and predict torque from the forces on its sides.
2. **Commutation** — Choose when to reverse the current and eliminate intervals of braking torque.
3. **Load** — Add a mechanical load. Compare speed, back EMF and current at startup and in steady operation.

### Maxwell’s Displacement Current

1. **Charging** — Drive a parallel-plate capacitor and compare wire current with the rate of change of electric flux in the gap.
2. **Two surfaces** — Span one loop with a surface crossing the wire and another passing through the gap. Account for the same circulation with both.
3. **Radial scan** — Move a magnetic probe across the plate radius. Test the predicted change in radial dependence in the uniform-field approximation.

### Poynting Vector

1. **Fields** — Set voltage and current on a coaxial line. Inspect electric and magnetic vectors in a cross section.
2. **Power** — Construct the local energy flux and integrate it across the dielectric. Compare with voltage times current.
3. **Load** — Follow energy into a matched resistive termination. Reconcile delivered energy with accumulated heat.

### Eddy Currents

1. **Falling magnet** — Drop identical magnets through insulating and conducting tubes. Compare speed histories.
2. **Current paths** — Cut slots in a sheet and predict how the available loops affect braking.
3. **Brake design** — Adjust gap, conductivity and disk speed. Meet a stopping-time target while tracking dissipated energy.

## Thermodynamics and statistical mechanics

### Entropy and Microstates

1. **Coins** — Enumerate outcomes for a few coins and group them by head count. Compare multiplicity with observed frequency.
2. **Free expansion** — Remove a partition and count particles on the left. Compare fractional fluctuations across system sizes.
3. **Energy sharing** — Exchange energy quanta between two Einstein solids. Locate the split with the largest product of multiplicities.
4. **Time reversal** — Reverse every velocity in a small elastic gas. Repeat with a tiny perturbation and compare return accuracy with a numerical baseline.

### Maxwell’s Demon

1. **Gate** — Open a gate selectively between two gas chambers and record the speed distributions.
2. **Memory** — Log each decision in a finite register. Measure how long sorting can continue before memory fills.
3. **Cycle** — Include the minimum cost of erasing unbiased bits at a chosen reservoir temperature. Compare the full cycle with the gas alone.

### Phase Diagrams

1. **Map** — Move a state point through pressure and temperature space and inspect the stable phase.
2. **Paths** — Heat at fixed pressure above and below the triple-point pressure. Compare transitions and energy uptake.
3. **Unknown substance** — Measure transition points and use the melting-line slope to infer which phase is denser.

### Brownian Motion

1. **Collisions** — Slow down solvent impacts on a tracer and predict its next displacement.
2. **Tracks** — Record many paths at different viscosities and particle radii. Compare typical distances after equal times.
3. **Diffusion** — Fit mean squared displacement against lag time in two dimensions. Estimate the diffusion coefficient and infer a hidden radius.

### Boltzmann Distribution

1. **Levels** — Move two energy levels apart and count their populations at fixed temperature.
2. **Degeneracy** — Add states at one energy. Compare population per state with total population of the level.
3. **Thermometer** — Fit the logarithm of population per state against energy to infer an unknown temperature.

### Ising Model

1. **Neighbors** — Flip a spin and calculate the energy change from its four neighbors.
2. **Domains** — Heat and cool a lattice in zero field. Compare snapshots and absolute magnetization after equilibration.
3. **Transition** — Repeat temperature sweeps for several lattice sizes. Use fluctuations to estimate the transition region and its uncertainty.

### Osmotic Pressure

1. **Membrane** — Select which species can cross a partition and follow solvent movement.
2. **Balance** — Apply pressure to stop net solvent flow. Compare the required pressure at several dilute concentrations.
3. **Unknown solute** — Use a series of mass concentrations and measured osmotic pressures to infer molar mass for a non-dissociating solute.

### Refrigerators and Heat Pumps

1. **Cycle** — Follow refrigerant through compressor, condenser, expansion valve and evaporator on a pressure–enthalpy diagram.
2. **Energy ledger** — Measure heat at each exchanger and compressor work. Calculate heating and cooling coefficients of performance.
3. **Weather** — Change outdoor temperature and compare the work needed to maintain a room with the reversible limit.

### Adiabatic Atmosphere

1. **Dry parcel** — Lift an insulated parcel and follow expansion, pressure and temperature.
2. **Cloud base** — Set initial humidity and estimate the altitude where rising air reaches saturation.
3. **Stability** — Draw an environmental temperature profile. Displace a parcel and predict whether buoyancy restores or amplifies the displacement.

## Waves and optics

### Polarization Lab

**Extension** for [LightPropagation](https://github.com/OpenLyceum/LightPropagation).

1. **Analyzer** — Rotate an analyzer and plot transmitted intensity against angle. Infer the incident linear polarization.
2. **Optical bench** — Insert a movable polarizer between crossed filters. Find the orientation that maximizes transmission.
3. **Wave plates** — Combine retarders and analyzers to distinguish circular from unpolarized light using intensity readings.
4. **State navigator** — Rotate ideal plates and follow a fully polarized state on the Poincaré sphere. Reach a target state with two plates.

### Group and Phase Velocity

1. **Beats** — Superpose nearby frequencies and separately track a crest and the envelope.
2. **Packet** — Choose a dispersion relation and vary bandwidth. Compare the packet speed with the local slope of the dispersion curve.
3. **Spreading** — Send identical pulses through two media and identify which preserves the envelope over a specified distance.

### Rayleigh Criterion

**Extension** for [DiffractionLab](https://github.com/OpenLyceum/DiffractionLab).

1. **Single source** — Adjust wavelength and aperture. Locate the first dark ring in an intensity profile.
2. **Double source** — Change angular separation and mark when one maximum meets the other source’s first minimum.
3. **Telescope** — Add pixel sampling, unequal brightness and noise. Determine when an ideal resolution estimate ceases to predict detection reliably.

### Thin Film Interference

1. **Reflections** — Change refractive indices and mark phase reversals at the two interfaces.
2. **Wedge** — Drag a thickness probe along a wedge and compare monochromatic fringes with white-light colors.
3. **Coating** — Choose layer index and thickness to minimize reflectance at a target wavelength. Test the design at oblique incidence.

### Room Acoustics

1. **Echoes** — Move a source and listener. Match reflected paths to peaks in an impulse response.
2. **Decay** — Change wall absorption and room dimensions. Estimate reverberation time from the decay curve.
3. **Auditorium** — Allocate absorbing panels and compare early reflections and decay at several seats.

### Acoustic Localization

1. **Timing** — Move a source around a head and measure the difference in arrival times at the ears.
2. **Shadow** — Vary frequency and azimuth and compare level differences in a simplified head model.
3. **Find the source** — Infer direction from paired traces. Rotate the head to resolve a front–back ambiguity.

### Musical Temperament

1. **Intervals** — Tune two oscillators until selected harmonics coincide and measure their frequency ratio.
2. **Fifths** — Stack twelve pure fifths and compare with seven octaves. Measure the mismatch in cents.
3. **Temperament** — Switch between just and equal tuning. Compare beating in the same interval after changing key.

### Shock Waves

1. **Wavefronts** — Emit equally spaced pulses from a moving source and mark their arrival times.
2. **Mach cone** — Increase speed through the wave speed. Measure cone angle and infer Mach number.
3. **Boom** — Place ground sensors along a flight path. Predict arrival times from the moving wavefront envelope.

### Graded-Index Optics

1. **Layers** — Approximate a continuous index gradient with slabs. Increase the layer count and compare ray paths.
2. **Mirage** — Change the near-ground temperature profile and trace an incoming ray backward to its apparent source.
3. **Fiber** — Launch rays at several angles. Design a radial index profile that reduces arrival-time spread.

## Modern physics

### Michelson–Morley Experiment

**Extension** for [InterferometryLab](https://github.com/OpenLyceum/InterferometryLab).

1. **Calibrate** — Translate one mirror and count fringe crossings to determine the source wavelength.
2. **Historical prediction** — Rotate the apparatus in a classical stationary-ether model without length contraction. Predict the fringe shift after a quarter turn.
3. **Null result** — Compare simulated noisy measurements with the prediction. Bound the signal amplitude permitted by the instrument resolution.

### Millikan Oil Drop Experiment

1. **Terminal speed** — Time a falling drop between reticle marks. Infer radius from drag, weight and buoyancy.
2. **Suspend** — Adjust plate voltage until the drop hovers. Reverse the field to check the sign of its charge.
3. **Quantization** — Collect charges from multiple drops with uncertainty bars. Find a common spacing and test it on a new drop.

### Franck–Hertz Experiment

1. **Collision** — Accelerate one electron toward an atom and identify the threshold for inelastic energy loss.
2. **Tube** — Sweep accelerating voltage while adjusting retarding bias and vapor density. Record collector current.
3. **Unknown gas** — Fit successive minima by index to separate excitation spacing from a voltage offset.

### Compton Scattering

**Extension** for [PhotonInteractions](https://github.com/OpenLyceum/PhotonInteractions).

1. **Event** — Choose incident energy and scattering angle. Complete the recoil momentum triangle.
2. **Spectrometer** — Rotate a detector and collect scattered spectra at several angles. Identify shifted and unshifted peaks.
3. **Estimate** — Plot wavelength shift against one minus the cosine of the angle. Extract the electron Compton wavelength from the slope.

### Moseley’s Law

1. **Target** — Raise the tube voltage and distinguish characteristic lines from the continuous spectrum.
2. **Calibration** — Measure the same line family for known elements. Fit square root of frequency against atomic number.
3. **Unknown** — Identify a hidden target and verify the assignment with a second line family.

### Electron Diffraction

1. **Beam** — Set accelerating voltage and compare electron wavelength with a selected lattice spacing.
2. **Rings** — Adjust camera length and measure diameters of diffraction rings from a polycrystalline target.
3. **Calibrate** — Use a known spacing to estimate Planck’s constant, then use that calibration to determine an unknown spacing.

### Scanning Tunneling Microscope

1. **Approach** — Vary tip distance and barrier height. Estimate the exponential decay rate from a logarithmic current plot.
2. **Scan** — Raster the same surface in constant-height and constant-current modes. Compare current and height maps.
3. **Artifacts** — Adjust scan speed and feedback gain. Reverse scan direction to distinguish feedback lag from a surface feature.

### Laser Cooling

1. **One beam** — Change detuning and atom velocity. Locate the velocity class that scatters most strongly.
2. **Opposing beams** — Balance two red-detuned beams and map the net force as a function of velocity.
3. **Ensemble** — Track the velocity distribution with random photon recoil. Find settings that minimize the steady velocity spread.

### Quantum Statistics

1. **Occupancy** — Distribute particles among a few states using classical, bosonic and fermionic counting rules.
2. **Distributions** — Compare populations at the same particle number and temperature. Observe the dilute limit.
3. **Cooling** — Reduce temperature and track ground-state occupation and the Fermi edge. Identify an unknown distribution.

### Bell’s Inequality

1. **Pairs** — Choose analyzer angles and tally paired binary outcomes. Compare individual randomness with joint correlations.
2. **Local model** — Assign predetermined responses for two settings per side. Try to exceed the CHSH bound with independent random setting choices.
3. **Quantum test** — Run the same settings on simulated entangled pairs. Estimate the CHSH statistic and its sampling uncertainty over repeat runs.

### Neutrino Oscillations

1. **Mixing** — Rotate between two flavor and mass bases. Predict the largest possible conversion probability.
2. **Baseline** — Vary energy and detector distance. Check which combinations produce the same vacuum survival probability.
3. **Fit** — Use simulated event counts in energy bins to estimate mixing amplitude and mass-squared splitting magnitude.

### Particle Detectors

1. **Tracks** — Vary a uniform magnetic field and infer charge sign and transverse momentum from curvature.
2. **Detector layers** — Toggle tracker, calorimeters and muon chambers. Classify particles from their hit patterns.
3. **Event** — Reconstruct two daughter momenta and energies. Use the invariant mass distribution to identify a parent particle.

### Thomson’s Charge-to-Mass Experiment

1. **Deflection** — Send a beam between charged plates. Reverse polarity and predict the screen displacement.
2. **Velocity selector** — Balance crossed electric and magnetic fields and infer the undeflected beam speed.
3. **Curvature** — Remove the electric field and measure the orbit radius. Estimate the magnitude of charge divided by mass.

### Cavendish Experiment

1. **Torsion balance** — Time free oscillations for a known moment of inertia to calibrate the torsion constant.
2. **Attraction** — Move source masses between opposite configurations. Use the change in equilibrium angle to remove the zero offset.
3. **Estimate G** — Repeat at several separations and infer the gravitational constant. Test sensitivity to an error in center-to-center distance.

## Experimental techniques

### Uncertainty Lab

1. **Repeatability** — Measure one object repeatedly with adjustable resolution and noise. Compare individual scatter with uncertainty in the mean.
2. **Bias** — Introduce an unknown zero offset. Use a reference standard to diagnose why averaging fails to correct it.
3. **Measurement plan** — Spend a fixed time budget on calibration and repeated measurements. Check interval coverage across simulated classes.

### Error Propagation

1. **Sensitivity** — Perturb the measured dimensions of a cylinder one at a time and rank their effects on volume.
2. **Propagation** — Set input uncertainties and correlations. Compare a first-order calculation with a Monte Carlo histogram.
3. **Failure cases** — Move a denominator toward zero and inspect skew and outliers. Compare percentile intervals with symmetric error bars.

### Sampling and Aliasing

1. **Wagon wheel** — Set wheel speed, spoke count and camera frame rate. Step frame by frame to explain apparent reverse rotation.
2. **Indistinguishable waves** — Fit two different sinusoids through identical samples. Pick a second sampling rate that separates them.
3. **Filter first** — Mix a desired tone with high-frequency interference. Compare filtering before sampling with filtering afterward.
4. **Moiré** — Rotate and resize a sampling grid over stripes. Relate the observed coarse pattern to the frequency difference.

### Digital Filters

1. **Moving average** — Change the averaging window on a noisy step and measure both noise reduction and delay.
2. **Frequency response** — Sweep a sinusoid through low-pass, high-pass and band-pass filters. Record gain and phase.
3. **Recover a pulse** — Choose filter settings to suppress interference while preserving peak time and amplitude.

### PID Controller

1. **Proportional** — Set a heater target and change proportional gain. Measure settling time and steady error under a constant heat loss.
2. **Integral and derivative** — Add integral action, then damping. Compare overshoot and recovery after a disturbance.
3. **Stress test** — Introduce sensor noise, delay and actuator limits. Tune the controller to meet a tolerance without prolonged saturation.

### Wheatstone Bridge

1. **Null** — Adjust a known resistor until the detector reads zero. Infer the unknown resistance.
2. **Sensitivity** — Unbalance one arm slightly and compare output changes for different bridge configurations.
3. **Strain gauge** — Load a beam and calibrate voltage against strain. Add a compensating gauge and test temperature drift.

### Operational Amplifiers

1. **Open loop** — Sweep differential input and locate saturation at the supply rails.
2. **Feedback** — Wire inverting and non-inverting circuits. Predict gain from resistor ratios and test clipping.
3. **Wave shaping** — Build a practical integrator or differentiator. Predict the response to a triangle wave and find the useful frequency range.

### Vacuum Technology

1. **Pump down** — Change chamber volume and pumping speed. Estimate a time constant from the pressure trace.
2. **Conductance** — Insert a narrow pipe between chamber and pump. Compare pressures at both ends and infer effective pumping speed.
3. **Leak hunt** — Isolate sections and measure pressure rise. Locate a simulated leak and distinguish it from declining outgassing.

### Signal and Noise

1. **Averaging** — Align noisy pulses and measure how the uncertainty of the average changes with trial count.
2. **Correlation** — Slide a template along a noisy record and locate a delayed echo from the correlation peak.
3. **Detection** — Choose a threshold and test it on hidden signal-present and signal-absent trials. Compare misses with false alarms.

### Sensor Calibration

1. **Standards** — Select reference values across a sensor’s range and record replicate outputs.
2. **Model choice** — Compare linear and nonlinear fits. Use residuals and withheld standards to decide where each is reliable.
3. **Drift** — Repeat the calibration after temperature changes. Correct an unknown reading and report its uncertainty.

## Astronomy

### Cosmic Distance Ladder

1. **Parallax** — Measure a nearby star’s seasonal displacement against a distant background and infer distance.
2. **Standard candles** — Use parallax distances to calibrate a period–luminosity relation. Apply it to variables in another galaxy.
3. **Reach** — Calibrate a brighter distance indicator in overlapping galaxies. Trace the effect of a parallax bias through the ladder.

### Hubble’s Law

1. **Spectra** — Match shifted absorption lines to their laboratory wavelengths and measure redshift.
2. **Expansion rate** — Combine nearby galaxy distances with low-redshift recession estimates. Fit a slope and inspect residuals.
3. **Local motions** — Vary the distance cutoff and peculiar velocity scatter. Explain why the nearest galaxies can give a poor estimate.

### Stellar Structure

1. **Balance** — Adjust the pressure gradient across a stellar shell and compare the resulting force with gravity.
2. **Energy** — Move through a radial model and identify where energy is produced and how luminosity accumulates.
3. **Transport** — Change opacity in a simplified model. Locate regions where the required radiative temperature gradient favors convection.

### Stellar Evolution

**Extension** for [HabitabilityLab](https://github.com/OpenLyceum/HabitabilityLab).

1. **Birth mass** — Select two initial masses and run their tracks on a shared clock. Compare main-sequence lifetimes.
2. **Inside the star** — Scrub through evolutionary stages and match core fuel and shell burning to motion on the Hertzsprung–Russell diagram.
3. **Cluster age** — Generate a coeval population. Fit its main-sequence turnoff and test the estimate against a second cluster.

### Galaxy Rotation Curves

1. **Observe** — Place a spectrograph slit across a disk. Correct measured line-of-sight speeds for inclination.
2. **Visible matter** — Adjust bulge and disk mass-to-light ratios. Plot velocity residuals as a function of radius.
3. **Halo** — Add a halo and fit the outer curve. Find two mass models consistent with the same noisy data.

### Binary Stars

1. **Visual orbit** — Measure period and physical semimajor axis of a relative orbit to infer total mass.
2. **Spectroscopic pair** — Follow two sets of spectral lines and use their velocity amplitudes to infer the mass ratio.
3. **Eclipses** — Vary inclination and stellar radii to match a light curve. Combine the constraints to estimate individual masses.

### Tidal Forces

1. **Differential gravity** — Subtract the acceleration of a planet’s center from local gravitational accelerations. Predict the near and far bulges.
2. **Alignment** — Rotate the Moon relative to the Sun and compare spring and neap tides in an equilibrium model.
3. **Locking** — Introduce a delayed bulge and track spin and orbital angular momentum as rotation approaches synchronization.
4. **Disruption** — Change satellite density and separation. Compare tidal stretching with self-gravity in a simplified strengthless model.

### Orbital Maneuvers

1. **Burns** — Apply brief radial or tangential velocity changes. Predict the new apoapsis and periapsis.
2. **Transfer** — Plan a two-burn Hohmann transfer and measure the total velocity change.
3. **Rendezvous** — Select departure phase and burn time to arrive with both position and velocity matched.
4. **Flyby** — Compare incoming and outgoing velocities in planet and star frames. Choose a flyby side to gain heliocentric energy.

### Radio Interferometry

1. **Two dishes** — Move a pair of antennas and inspect how a source’s angular position changes fringe phase.
2. **Coverage** — Arrange antennas and advance Earth’s rotation. Mark the spatial frequencies each baseline samples.
3. **Reconstruct** — Compare images from different arrays at fixed dish count. Identify sidelobes by changing the array geometry.

### Cosmic Expansion

1. **Coordinates** — Pin markers to a growing grid and switch between proper and comoving separations.
2. **Light travel** — Emit successive wave crests and compare observed redshift with the ratio of scale factors.
3. **Histories** — Choose expansion histories with the same present rate. Compare lookback times and distances at fixed redshift.

## Mathematics

### Taylor Series

1. **Local match** — Move the expansion point and successively match value, slope and curvature.
2. **Order** — Increase polynomial degree and measure the interval satisfying a chosen error tolerance.
3. **Convergence** — Compare the exponential with a geometric series. Find a point where more terms make the approximation worse.

### Vector Fields

1. **Components** — Edit two component functions and predict the vector at a probe before revealing it.
2. **Streamlines** — Release tracers into a steady field. Compare their tracks with the local tangent arrows.
3. **Time dependence** — Animate a changing field and compare an instantaneous streamline with the path of a single particle.

### Gradient and Directional Derivatives

1. **Contours** — Move across a height map and match changes in elevation with contour spacing.
2. **Direction** — Rotate a unit vector and measure the slope of the corresponding vertical slice.
3. **Steepest climb** — Predict the gradient from two perpendicular slopes and verify its direction and magnitude by scanning angles.

### Divergence and Curl

1. **Expansion** — Place a tiny material square in a flow and estimate its fractional area change per unit time.
2. **Rotation** — Move a paddle wheel between shear, rigid rotation and radial flow. Compare its angular velocity with half the planar curl.
3. **Local tests** — Shrink a loop and compare outward flux and circulation per unit area with the derivatives at its center.

### Line and Surface Integrals

1. **Work** — Draw a path through a force field and sum tangential contributions. Reverse the path and compare signs.
2. **Path dependence** — Race two paths between fixed endpoints and search for a field where their work differs.
3. **Surface flux** — Tilt and subdivide a curved patch. Compare signed normal contributions and check convergence as the mesh is refined.

### Green’s and Stokes’ Theorems

1. **Tiles** — Join neighboring oriented tiles and inspect cancellation along shared edges.
2. **Plane** — Draw a planar boundary and compare circulation with the integral of scalar curl over its interior.
3. **Space** — Bend a spanning surface while keeping the boundary fixed. Compare integrated normal curl and reverse the orientation consistently.

### Divergence Theorem

1. **Cell** — Measure flux through opposite faces of a small box and relate the differences to partial derivatives.
2. **Volume** — Assemble cells and watch internal contributions cancel. Compare the volume sum with boundary flux.
3. **Challenge** — Carve a cavity out of a region. Choose the inner normals and test equality for a smooth field.

### Eigenvalues and Eigenvectors

**Extension** for [LinearTransformations](https://github.com/OpenLyceum/LinearTransformations).

1. **Invariant lines** — Rotate a vector until its image is parallel or antiparallel. Measure the signed scale factor.
2. **Iteration** — Repeatedly apply a matrix and normalize. Test when a dominant direction emerges and when it fails.
3. **Exceptions** — Construct a shear, a rotation and a reflection. Count real invariant directions and explain the differences.

### Complex Functions

1. **Mapping** — Drag a point in the complex plane and follow its image, modulus and argument.
2. **Grid** — Transform a grid with powers, inversion and the exponential. Locate where multiple inputs share an output.
3. **Angles** — Move two intersecting curves and measure their image angle near regular points and critical points.

### Fourier Transform

1. **Pairs** — Resize a rectangular pulse or Gaussian and measure how spectral width responds.
2. **Phase** — Translate a pulse. Compare magnitude and phase spectra and attempt reconstruction without phase.
3. **Window** — Truncate a finite record and change the window. Resolve two nearby frequencies while controlling leakage.

### Numerical Integration

1. **One step** — Draw the next state from a local slope and compare Euler and Runge–Kutta estimates with an exact solution.
2. **Long runs** — Integrate an oscillator with Euler, velocity Verlet and fourth-order Runge–Kutta. Compare energy drift and phase error.
3. **Cost** — Halve the time step repeatedly. Plot error against force evaluations and select a method for a fixed budget.

### Optimization

1. **Descent** — Choose a starting point on a contour map and step along the negative gradient.
2. **Learning rate** — Change step size in a narrow valley. Identify convergence, oscillation and divergence.
3. **Local minima** — Spend a limited evaluation budget on restarts and compare the best values found on a rugged landscape.

### Lagrange Multipliers

1. **Constraint** — Drag a bead around a closed curve and record the objective value along it.
2. **Tangency** — Move a contour to a constrained extremum and compare objective and constraint gradients at regular points.
3. **Sensitivity** — Change the constraint level slightly and compare the optimum’s change with the multiplier prediction.

### Bifurcation Explorer

1. **Iteration** — Build a cobweb diagram for the logistic map and identify an attracting fixed point.
2. **Doubling** — Sweep the growth parameter and count distinct long-term values after discarding transients.
3. **Chaos** — Launch nearby trajectories and estimate their separation rate. Locate a periodic window inside a chaotic region.

### Random Walks

1. **Steps** — Set a left–right bias and compare individual paths with ensemble displacement.
2. **Spread** — Choose dimension and step length and fit mean squared distance against time for unbiased walks.
3. **First passage** — Place absorbing boundaries and compare arrival-time distributions as the starting point changes.

### Central Limit Theorem

1. **Population** — Draw a skewed or bimodal distribution and take repeated samples. Distinguish observations from sample means.
2. **Scaling** — Vary sample size and measure the standard deviation of the means. Test inverse square-root scaling.
3. **Limits** — Compare bounded samples with Cauchy samples. Investigate why increasing sample size need not stabilize every mean.

## Chemistry and materials

### Chromatography

1. **Partition** — Change affinity for stationary and mobile phases. Follow individual molecules and average migration speed.
2. **Separate** — Adjust solvent composition and flow. Measure retention times and resolution for overlapping peaks.
3. **Unknown** — Run standards and spike a mixture. Decide which components are supported and which remain unresolved.

### Mass Spectrometry

1. **Ions** — Change mass and charge independently and predict which ions share a mass-to-charge ratio.
2. **Isotopes** — Adjust isotope abundances and compare predicted peak clusters with a measured spectrum.
3. **Fragments** — Select plausible bond cleavages and assign fragment masses. Eliminate candidate structures using multiple peaks.

### NMR Spectroscopy

**Extension** for [SpectroscopyLab](https://github.com/OpenLyceum/SpectroscopyLab).

1. **Environments** — Mark equivalent nuclei on a molecule and predict the number of signals.
2. **Splitting** — Change neighboring proton groups in a first-order model. Compare predicted multiplets and integrals.
3. **Assignment** — Assign an unlabeled spectrum to structural candidates and use a carbon spectrum to break a tie.

### Infrared Spectroscopy

**Extension** for [SpectroscopyLab](https://github.com/OpenLyceum/SpectroscopyLab).

1. **Vibrations** — Change reduced mass and bond stiffness and measure the shift in vibrational frequency.
2. **Activity** — Animate normal modes and track the molecular dipole to predict which absorb infrared light.
3. **Mixture** — Compare a sample with reference spectra. Use missing bands as well as present bands to reject candidates.

### Unknown Compound Laboratory

**Extension** for [SpectroscopyLab](https://github.com/OpenLyceum/SpectroscopyLab).

1. **Candidate list** — Use molecular mass and isotope patterns to narrow a set of plausible structures.
2. **Evidence** — Select IR and NMR measurements within a budget. Record which structural features each observation supports.
3. **Identification** — Submit a structure with peak assignments. Reveal an independent spectrum and revise any inconsistent assignments.

### Reaction Mechanisms

1. **Steps** — Combine elementary steps and cancel intermediates to recover the net reaction.
2. **Kinetics** — Change initial concentrations and rate constants. Compare intermediate buildup with product formation.
3. **Discriminate** — Find two mechanisms with the same net equation and design a concentration or time-course test that separates them.

### Chemical Potential

1. **Transfer** — Move particles between compartments and compare the change in free energy at fixed temperature and pressure.
2. **Coexistence** — Plot chemical potential against temperature for two phases and locate their intersection.
3. **Mixing** — Adjust composition and compare chemical potentials across a permeable boundary. Predict the direction of transfer.

### Distillation

1. **Boiling** — Set liquid composition and read equilibrium vapor composition from a binary phase diagram.
2. **Column** — Step between equilibrium and operating lines. Count ideal stages for a target purity.
3. **Azeotrope** — Change to a nonideal mixture and identify the composition ordinary distillation cannot cross at fixed pressure.

### Colligative Properties

1. **Particles** — Compare equal molalities of molecular and ionic solutes with adjustable dissociation.
2. **Transitions** — Inspect vapor-pressure curves and locate changes in boiling and freezing temperatures.
3. **Molar mass** — Measure freezing-point depression for several dilute solutions of an unknown nonelectrolyte and estimate its molar mass.

### Crystal Defects

1. **Point defects** — Introduce vacancies and substitutional atoms. Inspect local distortion and count defects.
2. **Diffusion** — Track vacancy-mediated jumps at several temperatures and compare net displacement over equal times.
3. **Dislocations** — Drive an edge dislocation across a lattice and compare the required shear with simultaneous plane sliding.

### Stress and Strain

1. **Tensile test** — Stretch specimens of different dimensions and compare force–extension with engineering stress–strain curves.
2. **Unload** — Reverse loading before and after yield. Measure elastic recovery and permanent strain.
3. **Select a material** — Estimate modulus, yield strength and toughness from unknown curves. Choose a specimen for a specified load and deformation limit.

### Polymer Physics

1. **Chains** — Generate random coils of different lengths and measure typical end-to-end distance.
2. **Elasticity** — Stretch a chain and compare the number of accessible configurations at each extension.
3. **Networks** — Vary cross-link density in a simplified rubber model and compare force–extension curves at several temperatures.

### Corrosion

1. **Galvanic pair** — Connect dissimilar metals in an electrolyte and identify the anode from current and mass changes.
2. **Area effects** — Vary exposed areas and compare local corrosion current density for a small versus large anode.
3. **Protection** — Attach a sacrificial anode and estimate how long it lasts under a measured current.

## Interdisciplinary applications

### Computed Tomography

1. **Attenuation** — Send a narrow beam through adjustable layers. Convert transmitted intensity into a sum of attenuation contributions.
2. **Projections** — Rotate a source and detector around a hidden object. Trace one inclusion through the sinogram.
3. **Reconstruction** — Compare ordinary and filtered backprojection from the same data. Vary angular coverage and identify streak artifacts.
4. **Exposure budget** — Divide a fixed photon budget among views. Locate a low-contrast inclusion and check the estimate against the hidden object.

### Ultrasound Imaging

1. **Echo** — Change acoustic impedance and depth. Read interface positions from a pulse–echo trace.
2. **Scan** — Sweep a probe to build a brightness image. Compare resolution and penetration at different frequencies.
3. **Artifacts** — Change the assumed sound speed and probe angle. Distinguish a misplaced interface from a real structure.

### GPS and Trilateration

1. **Ranges** — Intersect distance circles from known beacons and resolve an ambiguous position with another measurement.
2. **Clock bias** — Add a common timing offset. Solve for two coordinates and receiver clock error with three or more appropriately placed beacons.
3. **Satellites** — Move to three dimensions and vary satellite geometry. Compare position errors from timing noise and uncorrected satellite clock drift.

### Human Hearing

1. **Cochlea** — Sweep a tone and locate the peak response along a simplified basilar membrane.
2. **Masking** — Change the frequency and level of a masker. Inspect the modeled detection threshold of a neighboring tone.
3. **Audiogram** — Use simulated listener responses to map frequency-dependent thresholds and predict which parts of a signal remain detectable.

### Vision and Accommodation

1. **Focus** — Move an object and vary lens power to focus its image on the retina.
2. **Limits** — Change eye length and available accommodation. Measure near and far points.
3. **Correction** — Choose a corrective lens for a model eye and check image quality at several distances.

### Biomechanics of Walking

1. **Stride** — Mark heel strike and toe-off in a gait cycle. Measure cadence, step length and speed.
2. **Forces** — Compare ground reaction forces with center-of-mass acceleration. Integrate force over a stride.
3. **Joint loads** — Move a carried mass and estimate the change in joint moments from simplified free-body diagrams.

### Wind Turbine Design

1. **Wind power** — Vary air density, rotor radius and wind speed. Measure how available power scales.
2. **Rotor** — Change pitch and rotation speed and map power coefficient against tip-speed ratio.
3. **Site** — Choose a rotor and control settings for a wind-speed distribution. Compare annual energy with peak power.

### Solar Cell Design

1. **Junction** — Illuminate a junction and follow carrier generation, separation and recombination.
2. **Load** — Sweep load resistance and plot current and power against voltage. Locate the maximum power point.
3. **Array** — Shade a cell and compare series, parallel and bypass-diode configurations under changing illumination.

### Carbon Cycle

1. **Reservoirs** — Move carbon among atmosphere, ocean, land and rocks. Balance fluxes and check total carbon.
2. **Pulse** — Inject a known carbon pulse and follow the fraction remaining in each reservoir over time.
3. **Scenarios** — Compare emissions pathways in a simplified model. Vary uptake rates and identify conclusions sensitive to those assumptions.

### Traffic Flow

1. **Following** — Adjust reaction time and desired spacing on a circular road. Introduce one brief braking event.
2. **Phantom jam** — Track individual vehicles and the congestion wave. Measure how their directions and speeds differ.
3. **Throughput** — Change density and speed policy. Plot flow against density and compare travel-time variability.

### Crowd Dynamics

1. **Agents** — Change preferred speed, personal spacing and steering rules for simulated pedestrians.
2. **Crossing** — Mix opposing streams and measure how often lanes form under different rules.
3. **Bottleneck** — Vary doorway width and obstacle placement across repeated runs. Compare throughput distributions and identify model-dependent results.

### Earth’s Energy Budget

1. **Sunlight** — Change albedo and solar input and balance absorbed and reflected shortwave radiation.
2. **Atmosphere** — Adjust infrared absorptivity in a one-layer model. Compare surface temperature with outgoing radiation at equilibrium.
3. **Transient** — Change heat capacity and apply a forcing step. Separate the effect on response time from the effect on final temperature.
