// Pieces of shader code that several materials share.

/** Repeats a line of shader code for the numbers 0 to count - 1. */
export const repeat = (count, line) => Array.from({ length: count }, (_, i) => line(i)).join('\n');

/** Writes a number so that GLSL reads it as a float. */
export const float = (value) => value.toFixed(3);

export const NOISE = /* glsl */ `
float random(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

// Soft random patches, about one unit across.
float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(
    mix(random(cell), random(cell + vec2(1, 0)), f.x),
    mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), f.x),
    f.y);
}

// A different even value for each dot of the screen.
float dither() {
  return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
}

// Fades a surface out grain by grain: true for the dots that are gone already. 1 is all there.
bool faded(float amount) {
  return amount < 0.999 && dither() >= amount;
}
`;

/** The last lines of a material that is drawn to the screen. */
export const TO_SCREEN = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
