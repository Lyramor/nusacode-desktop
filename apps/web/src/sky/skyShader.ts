/**
 * NusaCode's sky: an aurora over a planet's horizon, a pure function of its uniforms. The dithered
 * field, its waves and the opening follow Sable's (MIT, (c) 2026 Leonxlnx; notice in
 * third-party-licenses.config.json), redone here for the GPU.
 */
export const SKY_VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** "opening" is the splash: smooth, and able to open. "field" is the app's own: cells and waves. */
export const skyFragment = (variant: "opening" | "field") => `#version 300 es
#define ${variant.toUpperCase()}
precision highp float;
out vec4 outColor;

uniform sampler2D uNoise;
uniform vec2 uSize;      // canvas pixels
uniform float uCell;     // canvas pixels per dither cell
uniform float uTime;     // seconds
uniform float uDark;     // 1 dark theme, 0 light
uniform int uScene;      // 0 horizon, 1 streaks
uniform int uStyle;      // 0 smooth, 1 dither, 2 halftone
uniform float uHorizon;  // height of the planet's crest, 0 bottom .. 1 top
uniform float uRadius;   // planet radius, in canvas heights
uniform float uWake;     // how far the light has come up, 0..1
uniform float uSun;      // where along the horizon the light stands, -1 left .. 1 right
uniform float uGain;
uniform vec3 uGround;    // the surface under the sky
uniform float uTurn;     // radians from NusaGate's green to the theme's accent
uniform float uReach;    // how high above the horizon light may stand, in canvas heights
uniform float uCalm;     // how much the light dims behind the reading column, 0..1
uniform vec4 uWave;      // x, y (0..1 from the top left), age in seconds, kind (0 none, 1 out, 2 in, 3 dip)
uniform float uOpen;     // how far the splash has opened, 0..1, below 0 while closed
uniform vec2 uOrigin;    // where it opens from, 0..1 from the top left

// Random texels, smoothed by the sampler. Arithmetic noise made D3D11 compile for a second.
float hash(vec2 p) {
  return texelFetch(uNoise, ivec2(mod(p, 256.0)), 0).r;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r;
}
float fbm(vec2 p) {
  return 0.53 * noise(p) + 0.27 * noise(p * 2.03 + 7.1) + 0.2 * noise(p * 4.1 + 3.7);
}
float bayer(vec2 c) {
  ivec2 p = ivec2(mod(c, 8.0));
  int v = 0;
  for (int b = 0; b < 3; b++) {
    int x = (p.x >> b) & 1, y = (p.y >> b) & 1;
    v |= (((x ^ y) << 1) | y) << (2 * (2 - b));
  }
  return (float(v) + 0.5) / 64.0;
}

vec3 turned(vec3 v) {
  const vec3 k = vec3(0.57735);
  return v * cos(uTurn) + cross(k, v) * sin(uTurn) + k * dot(k, v) * (1.0 - cos(uTurn));
}

vec3 accent() {
  return mix(vec3(0.13, 0.66, 0.44), vec3(0.31, 0.85, 0.60), uDark);
}

// One curtain: a wandering lower edge, rays standing on it, fading as they rise.
vec4 curtain(float a, float h, float base, float reach, float seed) {
  float t = uTime;
  float fold = a + 0.16 * (fbm(vec2(a * 2.1 + seed, t * 0.11)) - 0.5);
  float foot = base + 0.075 * (fbm(vec2(fold * 2.6 + seed * 3.0, t * 0.09 + seed)) - 0.5);
  float up = (h - foot) / reach;
  float rays = 0.34 + 0.66 * pow(noise(vec2(fold * 46.0 + seed * 9.0, t * 0.35 + up * 0.35)), 1.6)
    + 0.5 * pow(noise(vec2(fold * 15.0 - t * 0.13, seed)), 3.0);
  float patches = smoothstep(0.26, 0.74, fbm(vec2(fold * 1.7 - t * 0.05, seed * 5.0)));
  float body = smoothstep(-0.07, 0.05, up) * exp(-2.5 * max(up, 0.0)) * smoothstep(1.55, 0.35, up);
  float light = body * rays * patches;
  vec3 low = mix(vec3(0.16, 0.74, 0.50), vec3(0.45, 1.0, 0.72), uDark);
  vec3 mid = mix(vec3(0.20, 0.70, 0.66), vec3(0.10, 0.72, 0.62), uDark);
  vec3 top = mix(vec3(0.58, 0.48, 0.92), vec3(0.42, 0.34, 0.95), uDark);
  vec3 tint = mix(mix(low, mid, smoothstep(0.02, 0.45, up)), top, smoothstep(0.42, 1.15, up));
  return vec4(tint, light);
}

void over(inout vec3 c, vec3 tint, float a) {
  a = clamp(a, 0.0, 1.0);
  c = mix(mix(c, tint, a), c + tint * a, 0.55 * uDark);
}

vec3 horizon(vec2 p, float aspect, vec2 px) {
  vec2 centre = vec2(0.0, uHorizon - uRadius);
  vec2 r = p - centre;
  float h = length(r) - uRadius;
  float a = atan(r.x, r.y) * uRadius;
  float sun = exp(-pow((a - uSun * aspect * 0.5) / (0.42 * aspect), 2.0));
  float lit = uWake * mix(0.3, 1.0, sun);
  vec3 c = uGround;
  vec3 air = mix(vec3(0.42, 0.84, 0.66), vec3(0.12, 0.62, 0.42), uDark);
  vec3 deep = mix(vec3(0.62, 0.84, 0.90), vec3(0.05, 0.22, 0.30), uDark);
#ifdef OPENING
  vec3 rim = mix(vec3(1.0), vec3(0.86, 1.0, 0.93), uDark);
#else
  // Cells are too coarse for a white line to show on a light page.
  vec3 rim = mix(vec3(0.12, 0.62, 0.42), vec3(0.86, 1.0, 0.93), uDark);
#endif

  if (h > 0.0) {
#ifdef OPENING
    vec2 g = floor(px / 2.0);
    float star = step(0.996, hash(g)) * step(0.55, hash(g.yx + 91.0)) * hash(g + 37.0);
    c += uDark * star * 0.7 * smoothstep(0.02, 0.3, h) * smoothstep(0.0, 0.5, uWake);
#endif
    float fade = smoothstep(0.62 * aspect, 0.2 * aspect, abs(a));
    vec4 back = curtain(a * 0.9 + 0.4, h, 0.17, 0.34, 4.7);
    vec4 front = curtain(a, h, 0.075, 0.42, 1.3);
    float rise = smoothstep(0.1, 1.0, uWake) * mix(0.55, 1.0, sun) * fade * uGain;
    over(c, deep, 0.5 * lit * exp(-h * 5.0));
    over(c, back.rgb, back.a * 0.55 * rise);
    over(c, front.rgb, front.a * 0.95 * rise);
    over(c, air, 0.75 * lit * exp(-h * 15.0));
    over(c, rim, lit * (0.85 * exp(-h * 150.0) + 0.2 * exp(-h * 46.0)));
  } else {
    // The night side: islands with their lights on, under a thin shell of lit air.
    vec3 body = mix(vec3(0.90, 0.955, 0.93), uGround * 0.45, uDark);
#ifdef OPENING
    c = mix(uGround, body, smoothstep(0.0, 0.25, uWake));
#endif
    float depth = -h;
    vec2 land = vec2(a * 3.4 + 2.0, depth * 9.0 / (0.35 + depth * 2.2));
    float isle = smoothstep(0.56, 0.68, fbm(land * vec2(1.0, 1.5) + 11.0));
    float lamps = pow(noise(land * 26.0), 5.0) * 1.3 + pow(noise(land * 60.0), 9.0) * 1.6;
#ifdef OPENING
    isle *= smoothstep(0.12, 0.5, abs(p.x));
#endif
    vec3 lamp = mix(vec3(0.10, 0.55, 0.38), vec3(0.72, 1.0, 0.80), uDark);
    over(c, lamp, isle * (0.05 + lamps * 0.6) * uWake * smoothstep(0.0, 0.05, depth) * smoothstep(0.75, 0.05, depth) * mix(0.35, 0.8, uDark));
    over(c, air, 0.6 * lit * exp(h * 26.0));
    over(c, rim, 0.9 * lit * exp(h * 190.0));
  }
  return c;
}

// Broad bands of light drifting across the whole stage.
float streaks(vec2 p) {
  vec2 q = mat2(0.80, 0.60, -0.60, 0.80) * p;
  float warp = fbm(q * vec2(1.3, 2.2) + uTime * 0.04);
  float bands = fbm(vec2(q.x * 0.9 + warp * 0.9, q.y * 4.2 + warp * 2.4 - uTime * 0.08));
  return smoothstep(0.36, 0.8, bands) * smoothstep(0.12, 0.6, length(p * vec2(0.62, 0.9)));
}

#ifdef OPENING
void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  float aspect = uSize.x / uSize.y;
  vec3 c = horizon(vec2((px.x / uSize.x - 0.5) * aspect, 1.0 - px.y / uSize.y), aspect, px);
  c = uGround + turned(c - uGround) + (hash(px + floor(uTime * 60.0)) - 0.5) / 255.0;
  c = clamp(c, 0.0, 1.0);
  float alpha = 1.0;

  // The opening: a crest of light leaves, and behind it the sky goes in dither order.
  if (uOpen >= 0.0) {
    vec2 cell = floor(px / uCell), centre = uOrigin * uSize / uCell;
    float threshold = bayer(cell), d = distance(cell + 0.5, centre);
    vec2 corner = max(centre, uSize / uCell - centre);
    float u = clamp(uOpen, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - u, 2.3);
    float front = e * (length(corner) + 56.0);
    float gap = 3.0 + 9.0 * e, width = 8.0 + 30.0 * e, tail = 10.0 + 12.0 * e;
    if ((front - gap - d) / width * 1.08 > threshold || u >= 1.0) alpha = 0.0;
    float s = d - front;
    if (s < 2.5 && s > -tail) {
      float q = s >= 0.0 ? 1.0 - s / 2.5 : 1.0 + s / tail;
      float crest = (0.3 + 0.7 * pow(1.0 - u, 1.1)) * (s >= 0.0 ? q * q : 0.7 * pow(q, 6.0) + 0.3 * q * q);
      if (crest > threshold) {
        c = mix(turned(accent()), mix(vec3(1.0), vec3(0.93, 1.0, 0.965), uDark), smoothstep(0.0, 0.4, crest - threshold));
        alpha = 1.0;
      }
    }
  }
  outColor = vec4(c * alpha, alpha);
}
#endif

#ifdef FIELD
void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  float aspect = uSize.x / uSize.y;
  vec2 cell = floor(px / uCell);
  vec2 at = uStyle == 0 ? px : (cell + 0.5) * uCell;
  vec2 p = vec2((at.x / uSize.x - 0.5) * aspect, 1.0 - at.y / uSize.y);

  // A wave bends the picture outward as it passes and carries its own light.
  float wave = 0.0;
  if (uWave.w > 0.5) {
    vec2 away = p - vec2((uWave.x - 0.5) * aspect, 1.0 - uWave.y);
    float d = length(away), age = uWave.z;
    if (uWave.w < 1.5) {
      float left = 1.0 - min(age / 1.25, 1.0);
      float s = d - 1.75 * (1.0 - pow(left, 2.2)), amp = pow(left, 1.2);
      float crest = s > 0.0 ? exp(-s * s * 900.0) : exp(s * 13.0);
      wave = amp * (crest - 0.5 * exp(-pow((s + 0.2) * 9.0, 2.0)));
      p -= (away / max(d, 0.001)) * amp * 0.05 * crest;
    } else if (uWave.w < 2.5) {
      float s = d - 0.95 * pow(1.0 - min(age / 0.9, 1.0), 1.7);
      wave = smoothstep(0.0, 0.18, age) * smoothstep(1.25, 0.75, age) * exp(-s * s * 160.0) * 0.5;
    } else {
      wave = -0.85 * smoothstep(0.0, 0.16, age) * smoothstep(1.25, 0.3, age) * exp(-d * 0.6);
    }
  }

  vec3 c = uGround;
  if (uScene == 0) c = horizon(p, aspect, at);
  else over(c, accent(), streaks(vec2(p.x, p.y - 0.5)) * uWake * uGain * 0.5);
  vec3 light = c - uGround;
  float above = p.y - uHorizon;
  light *= smoothstep(uReach, uReach * 0.25, above);
  // Text sits in the middle of the canvas; the horizon below it keeps its full light.
  float column = smoothstep(0.62, 0.3, length(vec2(p.x * 0.8, (p.y - 0.5) * 0.8)));
  light *= 1.0 - uCalm * column * smoothstep(0.0, 0.07, above);
  light = light * (1.0 + 0.9 * wave) + (accent() - uGround) * max(wave, 0.0) * 0.34;

  // How far this cell is from the ground, stepped through the cell's own threshold. The ground
  // itself stays transparent, so the field sits on whatever the theme paints under it.
  float level = clamp(length(light) * 1.05, 0.0, 1.0);
  vec3 hue = light / max(level, 0.001);
  light = turned(light);
  hue = turned(hue);
  float alpha = smoothstep(0.0, 0.02, level);
  if (uStyle == 1) {
    float q = floor(level * 5.0 + bayer(cell)) / 5.0;
    light = hue * q;
    alpha = step(0.1, q);
  } else if (uStyle == 2) {
    float r = length(fract(px / uCell) - 0.5);
    light = hue * max(level, 0.35);
    alpha = smoothstep(0.02, -0.08, r - 0.62 * sqrt(level)) * step(0.03, level);
  }
  outColor = vec4(clamp(uGround + light, 0.0, 1.0) * alpha, alpha);
}
#endif`;
