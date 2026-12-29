#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uBody; // x, y, width and height of the photo as it shakes and shrinks
uniform float uPixelRatio;
uniform float uTime;
uniform float uPower; // strength of the aura, 0 to 1 and beyond during the burst
uniform float uGlow; // how hot the photo is, 0 to 1
uniform float uBurst; // progress of the shock wave, 0 to 1
uniform float uShowResult;

out vec4 outColor;

const vec3 INK = vec3(0.24, 0.07, 0.02);
const vec3 ORANGE = vec3(1.0, 0.42, 0.04);
const vec3 GOLD = vec3(1.0, 0.8, 0.16);
const vec3 CREAM = vec3(1.0, 0.98, 0.82);
const vec3 ELECTRIC = vec3(0.1, 0.36, 1.0);
const float PI = 3.14159265;

float hash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1137, 0.1367));
    p += dot(p, p.yzx + 31.7);

    return fract((p.x + p.y) * p.z);
}

float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
        mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
        mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
        f.y
    );
}

// Straight pieces between random points, unlike the rounded noise.
float zigzag(float x, float seed) {
    float cell = floor(x);

    return mix(hash(vec2(cell, seed)), hash(vec2(cell + 1.0, seed)), x - cell) - 0.5;
}

vec4 over(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
}

vec4 paint(vec3 color, float amount) {
    return vec4(color, 1.0) * clamp(amount, 0.0, 1.0);
}

// Flat layers of colour with hard edges and a dark outline, as in a cartoon.
vec4 cel(float depth, float thickness) {
    vec4 color = paint(INK, depth);
    color = over(paint(ORANGE, depth - 3.0), color);
    color = over(paint(GOLD, depth - 3.0 - thickness * 0.3), color);

    return over(paint(CREAM, depth - 3.0 - thickness * 0.68), color);
}

// Noise folded into sharp crests, which become the tips of the flames.
float spikes(vec2 p) {
    return 1.0 - abs(noise(p) * 2.0 - 1.0);
}

vec4 aura(vec2 offset) {
    float thickness = clamp(min(uBody.z, uBody.w) * 0.24, 34.0, 66.0) * uPower;
    vec2 halfSize = uBody.zw * 0.5 * min(uPower * 2.0, 1.0);
    float up = smoothstep(halfSize.y, -halfSize.y, offset.y);

    // Above the photo the flames grow longer and lean towards the middle.
    float rise = max(-offset.y - halfSize.y * 0.6, 0.0);
    vec2 p = vec2(offset.x * (1.0 + rise / halfSize.y * 0.45), offset.y + rise * 0.36);

    float corner = min(halfSize.x, halfSize.y) * 0.55;
    vec2 outside = abs(p) - halfSize * 0.98 + corner;
    float distance = length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0) - corner;

    // Leaning on the distance makes the flames at the sides point upwards.
    float y = p.y + max(distance, 0.0) * 2.2;
    float tongues = spikes(vec2(p.x / 58.0, y / 120.0 + uTime * 2.6)) * 0.6
        + spikes(vec2(p.x / 24.0 + 40.0, y / 62.0 + uTime * 4.1)) * 0.4;
    float reach = mix(0.45, 0.55 + 1.15 * tongues * tongues, mix(0.35, 1.0, up));

    return cel(thickness * reach - distance, thickness);
}

// Bolts leap between two points around the photo and vanish at once.
vec4 lightning(vec2 offset) {
    vec4 color = vec4(0.0);

    for (float bolt = 0.0; bolt < 4.0; bolt++) {
        float clock = uTime * 2.3 + bolt * 0.61;
        float strike = floor(clock);
        float age = fract(clock) / 0.42;
        vec2 seed = vec2(strike, bolt * 13.0);

        if (age > 1.0 || hash(seed + 5.0) > uPower) {
            continue;
        }

        float angle = hash(seed) * PI * 2.0;
        float reach = 0.5 + 0.9 * hash(seed + 1.0);
        vec2 radius = uBody.zw * 0.5 * 1.2;
        vec2 from = vec2(cos(angle), sin(angle)) * radius;
        vec2 to = vec2(cos(angle + reach), sin(angle + reach)) * radius * 1.12;

        vec2 along = to - from;
        float span = length(along);
        vec2 direction = along / span;
        float s = clamp(dot(offset - from, direction) / span, 0.0, 1.0);
        float side = dot(offset - from, vec2(-direction.y, direction.x));

        float jagged = zigzag(s * 6.0, strike + bolt * 31.0) * 0.5
            + zigzag(s * 17.0, strike + bolt * 57.0) * 0.14;
        float path = jagged * span * sin(s * PI);
        float past = abs(dot(offset - from, direction) - s * span);
        float gap = length(vec2(side - path, past)) * 0.8;
        float width = 4.2 * (1.0 - age * age) * (0.25 + sin(s * PI));

        color = over(paint(ELECTRIC, width + 2.6 - gap), color);
        color = over(paint(vec3(1.0), width - gap), color);
    }

    return color;
}

float ringRadius() {
    return length(uStage) * (0.16 + 0.46 * uBurst);
}

// A ring of light racing outwards.
vec4 shockWave(vec2 offset) {
    float width = 26.0 * (1.0 - uBurst) * smoothstep(0.0, 0.12, uBurst);

    return cel(width - abs(length(offset) - ringRadius()), width);
}

// Wedges pointing at the photo, like the speed lines of a comic book.
vec4 speedLines(vec2 offset) {
    float r = length(offset);
    float turn = (atan(offset.y, offset.x) / PI + 1.0) * 28.0;
    float line = floor(turn);
    float start = length(uBody.zw) * (0.34 + 0.12 * hash(vec2(line, 3.0)));
    float halfWidth = 0.34 * hash(vec2(line, 8.0)) * smoothstep(start, start * 1.3, r);
    float fade = (1.0 - uBurst) * step(r, ringRadius());
    float edge = (halfWidth * fade - abs(fract(turn) - 0.5)) * r * PI / 28.0;

    return over(paint(CREAM, edge - 2.0), paint(ORANGE, edge));
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 offset = point - uBody.xy - uBody.zw * 0.5;
    vec4 color = vec4(0.0);

    if (uBurst > 0.0 && uBurst < 1.0) {
        color = speedLines(offset);
    }

    if (uPower > 0.0) {
        color = over(aura(offset), color);
    }

    vec2 uv = offset / uBody.zw + 0.5;

    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
        vec4 photo = uShowResult > 0.5 ? texture(uResult, uv) : texture(uPhoto, uv);

        // White-hot, yet its shapes still show in shades of gold.
        float light = dot(photo.rgb, vec3(0.3, 0.59, 0.11)) / max(photo.a, 0.001);
        vec3 glow = mix(mix(ORANGE, GOLD, smoothstep(0.0, 0.55, light)), CREAM, smoothstep(0.45, 1.0, light));
        photo.rgb = mix(photo.rgb, glow * photo.a, uGlow);
        color = over(photo, color);
    }

    if (uPower > 0.0) {
        color = over(lightning(offset), color);
    }

    if (uBurst > 0.0 && uBurst < 1.0) {
        color = over(shockWave(offset), color);
    }

    // Whatever reaches the edge of the stage fades instead of being cut.
    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 22.0, min(inset.x, inset.y));
}
