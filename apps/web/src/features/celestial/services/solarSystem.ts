import type { Body, BodyInput, Vec3 } from '../types'

const G = 6.67430e-20 // km³ kg⁻¹ s⁻²
const day = 86400

// Horizons DE441 geometric states, JD 2461041.5 TDB (2026-01-01 00:00).
// Solar System barycenter, ecliptic J2000, km and km/s. Targets 10 and 1–8.
// Each planet stands for its system, including the Moon in Earth's GM.
// https://ssd.jpl.nasa.gov/astro_par.html and /planets/phys_par.html
function planet(name: string, gm: number, radius: number, color: string, position: Vec3, velocity: Vec3): Body {
  return { id: name, name, mass: gm / G, radius, color, position, velocity, tracked: name !== 'Sun' }
}

export const solarSystem: Body[] = [
  planet('Sun', 132712440041.27942, 695700, '#ffcf59',
    [-458863.9674035421, -827774.2469901335, 19699.67502418195],
    [0.01242505794360611, 0.0003078762484369151, -0.0002352803314883807]),
  planet('Mercury', 22031.868551, 2439.4, '#dbcbc0',
    [-32652520.87416521, -62044362.22997473, -2030280.277555656],
    [33.31154717745245, -20.32288538992848, -4.71526222465071]),
  planet('Venus', 324858.592, 6051.8, '#ffbc76',
    [12836983.32887579, -108801889.7929847, -2230859.155295417],
    [34.5351814114598, 4.156437812065552, -1.935089462258685]),
  planet('Earth', 403503.235625, 6371.0084, '#56baff',
    [-26529248.7736331, 143950901.9258725, 11192.63033731282],
    [-29.78870911139435, -5.390848902333839, 0.0002432472011266729]),
  planet('Mars', 42828.375816, 3389.5, '#ff775d',
    [50491130.49485879, -208320322.4891076, -5577837.779912025],
    [24.45957744529935, 7.86147373029345, -0.4349787567767081]),
  planet('Jupiter', 126712764.1, 69911, '#e6af86',
    [-253878110.2425539, 736522584.7926259, 2626628.058868796],
    [-12.50707427525374, -3.638417682823274, 0.2949797151579847]),
  planet('Saturn', 37940584.8418, 58232, '#e7d396',
    [1421819459.483561, 37729350.23771362, -57266640.00511483],
    [-0.7893858514988443, 9.635297518174019, -0.1361360445949984]),
  planet('Uranus', 5794556.4, 25362, '#69e5db',
    [1477615666.960595, 2512418758.788962, -9811842.338749647],
    [-5.920240469676753, 3.134898573731015, 0.08833577235935497]),
  planet('Neptune', 6836527.10058, 24622, '#718eff',
    [4468346687.444384, 76804464.47608322, -104559261.2117025],
    [-0.129203313587451, 5.466702984381064, -0.1095998574264916]),
]

// The normalized solver accepts GM directly. Use km and days throughout the
// stream (including retries), keeping the editor in kg, km and km/s.
export function inSolarUnits(body: BodyInput): BodyInput {
  const [x, y, z] = body.velocity
  return { ...body, mass: body.mass * G * day ** 2, velocity: [x * day, y * day, z * day] }
}
