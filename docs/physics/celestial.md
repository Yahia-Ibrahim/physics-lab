# Celestial mechanics

Edit the initial conditions, then choose **Run simulation**. The starting example uses
editable illustrative masses and radii and the following vectors.

| Body | Mass (kg) | Radius (km) | Position (km) | Velocity (km/s) |
| --- | ---: | ---: | --- | --- |
| Body 1 | 3 × 10²⁵ | 180 | (0, 0, 0) | (10, 20, 30) |
| Body 2 | 3 × 10²⁵ | 120 | (3000, 0, 0) | (0, 40, 0) |

Drag to orbit and scroll to zoom. Pan with the arrow keys or right mouse button.
Page Up and Page Down move forward and back. The camera starts in free mode.
Enable **Follow barycenter** to center the view on the mass-weighted position
of the bodies and follow it while retaining any subsequent manual offset.
Turning it off leaves the camera in place.

The physics model has no borders. The camera target can move up to ten times the
diagonal of the fitted system's bounding box from the framing center, which moves
with the barycenter when tracking. **Fit all bodies** updates these limits and
restores the framing. **Reset** returns to the edited starting state.
**Load example** loads the selected preset and discards the current run.

Edit the name or click the color swatch at the top of each body’s settings,
even during playback. Names must be unique. **Markers** shows dots and names
in any simulation. Changing a color also recolors the existing trail.

## Solar System

The preset starts at **1 January 2026, 00:00 TDB** (JD 2461041.5). The saved
[JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html) geometric vectors
use the Solar System barycenter as origin and the J2000 ecliptic as reference plane.
Horizons targets 10 and 1 through 8 represent the Sun and the eight planetary
systems. Each system is a single body, so Earth includes the Moon. The example
uses [JPL gravitational parameters](https://ssd.jpl.nasa.gov/astro_par.html),
[planetary mean radii](https://ssd.jpl.nasa.gov/planets/phys_par.html) and the
[nominal solar radius](https://science.nasa.gov/universe/glossary/).
After initialization the Newtonian solver advances the system locally. It omits
individual moons, minor bodies and relativistic corrections.

Use **Fit all bodies** to see out to Neptune or **Inner planets** for a closer
view. Toggle **Markers** to hide the enlarged dots and names. Distances and
collision radii always use kilometers. The editor retains full precision when
showing abbreviated values. Focus a field to edit the complete number.
Playback starts at 10 simulated days per second. The time display and rewind
controls use days, with about 128 days of browser history at 90-minute intervals.

## Paths and playback

For the two-body example, playback speed controls simulated seconds per real second. The client interpolates
between samples and requests more only as needed. **Track path** keeps the entire
trajectory from when tracking starts, including points older than the rewind
window. Rewinding hides later segments until playback reaches them again.
Unchecking the box, resetting or leaving the run clears the path. Each tracked
body uses a growing buffer of three 32-bit coordinates per sample.

## Rewind and collisions

**Rewind 10 s** and the timeline pause the run at a recorded time. **Resume**
replays saved motion before returning to the live stream. **Latest** jumps to
the furthest time already played. The browser keeps 2,048 samples for every
body in memory, about 17 simulated minutes at the default sampling interval.
Resetting or leaving the simulator clears the history.

The browser checks every pair of spheres along each straight segment between
streamed positions. It pauses at the earliest surface contact, including a
grazing touch, and shows the names and time. Initially touching or overlapping
bodies pause at time zero. Rewind to inspect the approach or reset to change
the initial conditions. Playback stops at contact without applying a bounce
or merge. Contact time follows the displayed interpolation and can differ
from a curved trajectory between samples.

If the solver fails while integrating a batch, the client retries from the
last received state with one quarter of the sample interval, up to six times.
This can recover contact points preceding a point-mass singularity. Shorter
intervals reduce the duration covered by the fixed history size.
See the [stream contract](../api.md).
