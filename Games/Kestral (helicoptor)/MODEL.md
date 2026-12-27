# Engineering notes

## Frames and timing

The solver uses SI units and radians, a right-handed body basis of right/up/aft, and a local east/up/south frame with negative Z forward at zero heading. Positive body X rotation pitches up, positive Y yaws left and positive Z banks left. Heading is negative yaw modulo 360°. Origin is the mass center. See [aircraft parameters](src/aircraft.ts) for values, [physics](src/physics.ts) for load integration and [guidance](src/assist.ts) for the actuator controller.

One browser frame driver owns a 120 Hz accumulator. It accepts up to 125 ms per frame, records excess elapsed time, interpolates position and slerps the airframe quaternion. Pause discards the accumulator, clears buttons and freezes dynamics. The step mutates only its supplied state, reusing module-local scratch math. It uses no wall clock or renderer. Recorded wind is a deterministic sum of phase-seeded harmonics, with a prevailing easterly velocity in non-calm presets.

In World, WGS84 geodetic samples are converted to ECEF and transformed into the local basis before rendering. Every 3 km the simulation changes tangent frame. The position and velocity, attitude, hold coordinates, heading target and ground friction displacements transform together. The display history is reset. Body angular rates remain in body axes. Gravity is locally vertical. There is no Coriolis or centrifugal navigation correction. The air density approximation uses local vertical altitude as a scale-height proxy. The overlay reports estimated skid clearance above the surface, not MSL. CSV AGL is measured from the center of gravity.

## Rotor and airframe

With disk area A, solidity σ = blades × chord / (πR), lift slope a, tip speed U, in-plane speed V, collective pitch θ, axial climb speed C and induced velocity v, the uniform-pitch blade element approximation is

```
T = max(0, ρ A σ a/2 [θ (U²/3 + V²/2) − U(v + C)/2])
v_hover² = T / (2 ρ A)
v_target = sqrt(hypot(V²/2, v_hover²) − V²/2)
P_main = ρ A σ Cd0 U (U² + 4.6 V²)/8 + T max(0, C + 1.16 v)
```

The target is modified by an empirical axial-flow factor, a smooth slope-sensitive ground-effect reduction that vanishes at one rotor diameter, and a bounded recirculation term. Inflow relaxes over 0.21 s. Translational lift emerges from the in-plane momentum solution. Rotor speed couples to net shaft power via rotational energy. The engine governor has a 0.24 s response, 310 kW maximum power, torque limit and high-altitude derating. The exposed tail rotor has an aerodynamic power cost and a 5.4 m moment arm. Net main drive torque is counted once. Positive collective at fixed pedal initially drives right yaw. The tail force also produces real sideways acceleration and roll.

Angular integration uses a diagonal inertia tensor, body gyroscopic term, aerodynamic damping, hub and stabilizer moments and per-contact loads. Angular rate advances before a normalized incremental quaternion rotation. The airframe, fin and rotor use relative air flow including velocity at their offsets. The Newton solver varies pitch, bank, longitudinal and lateral disk commands, pedal, collective and inflow until the three forces, three moments and inflow residual vanish. The pad start lowers the lever and lets the dampers settle.

Hold uses capped position, rate and heading feedback with a ramp and a bounded vertical integral. It drives the normal actuators. The manual mode leaves governor, passive aerodynamic damping and physical trim in place. Four spring-damper contacts have independent bristle friction capped by normal load. Fuselage, tail and disk probes detect strikes. Practice airfield structures have simplified volumes. Trees are visual only.

## Scope and tradeoffs

- The ideal sea-level reference is 80.12 m², 13.24 kN, about 8.21 m/s induced velocity and 108.7 kW induced power. Profile drag, induced losses, drivetrain and tail loads raise total shaft demand. The base mass, rotor, RPM, power and tail arm retain the supplied values. Blade chord, drag, response rates and inertias are fictional design parameters.
- The disk model has no spanwise stall, compressibility, individual blade elasticity, autorotation, freewheel or engine failure. Descent recirculation modifies inflow for powered descents from roughly 3–13 m/s and fades with in-plane speed. Only its onset and exit envelope have been checked. Deep descent and high-speed performance are qualitative. The simulation is unsuitable for flight training or navigation.
- Local terrain uses the same grid triangles for rendering and contact. The bundled Massachusetts raster is sampled separately from its display mesh. Resolution, capture dates, color masking and datum differences can cause modest discrepancies near shores. No pad start is offered there.
- World uses immutable 65 × 65 sample patches per imagery tile. It requests the highest available elevations before admitting a patch, so there is no successive coarse-to-fine height replacement under parked skids. Nearby samples are synchronous in the physics loop and requested ahead between ticks. Failed tiles retain adjacent patches. Unavailable contact coverage pauses the simulation. Camera culling and world tile budgets depend on quality. Network overhead and account limits can constrain long flights. World water detection depends on available provider masks. There is no worldwide obstacle database.
- Pilot inputs are shared by the production browser and flight replay. The solver is independent of terrain I/O, graphics and sound. Rotor speed drives both rotor phases, blade-pass audio and gear harmonics. The helicopter and instruments are generated at runtime from original geometry. No recorded music, stock aircraft, screen backgrounds or streamed photos are stored in the local model.

## References

The simplified dynamics use [FAA helicopter aerodynamics](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/helicopter_flying_handbook/hfh_ch02.pdf) and [NASA momentum and vortex-ring analysis](https://rotorcraft.arc.nasa.gov/Publications/files/Johnson_AHS-SF2004.pdf) as qualitative references. The coefficients are project choices. Terrain uses [Cesium sampling](https://cesium.com/learn/cesiumjs/ref-doc/global.html#sampleTerrainMostDetailed) and controller loss uses the [browser gamepad disconnection event](https://developer.mozilla.org/en-US/docs/Web/API/Window/gamepaddisconnected_event).
