#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uRect; // x, y, width and height of the photo
uniform float uPixelRatio;
uniform float uTime;
uniform float uFall; // how much of the photo has been swallowed, 0 to 1
uniform float uReturn; // how much of the new photo has come out, 0 to 1
uniform float uHole; // radius of the black hole
uniform float uDisk; // strength of the glowing ring and the darkness around it

out vec4 outColor;

const float TWIST = 1.9;
const vec3 HOT = vec3(1.0, 0.8, 0.5);

// The reverse of smoothstep: 1 up to `from`, 0 past `to`.
float falloff(float from, float to, float x) {
    return 1.0 - smoothstep(from, to, x);
}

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

vec2 rotate(vec2 v, float angle) {
    float s = sin(angle);
    float c = cos(angle);

    return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}

vec4 over(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
}

// The photo as water running down a drain. Each ring keeps its area on the way
// in, so a pixel at distance r shows what started at sqrt(r^2 + swallowed area).
vec4 drain(sampler2D photo, vec2 offset, float amount, float direction) {
    float r = max(length(offset), 0.5);
    float corner = length(uRect.zw) * 0.5;
    float origin = sqrt(r * r + amount * corner * corner * 1.02);
    float stretch = origin / r;
    vec2 source = rotate(offset / r * origin, direction * TWIST * log(stretch));
    vec2 uv = source / uRect.zw + 0.5;

    // Soft edges, except on a photo that has not moved yet.
    vec2 margin = min(uv, 1.0 - uv) * uRect.zw;
    float inside = amount == 0.0
        ? step(0.0, min(margin.x, margin.y))
        : smoothstep(0.0, clamp(stretch, 1.0, 12.0), min(margin.x, margin.y));

    vec4 color = texture(photo, uv) * inside;
    float heat = smoothstep(1.6, 7.0, stretch) * falloff(uHole, uHole * 4.0, r);
    color.rgb = mix(color.rgb, HOT * color.a, heat * 0.55) * (1.0 + heat * 0.5);

    return min(color, vec4(1.0));
}

// Light of the ring at `p`, measured in radii of the black hole.
vec4 disk(vec2 p) {
    float r = length(p);
    float band = smoothstep(1.35, 1.8, r) * falloff(2.2, 3.7, r);

    // Long streaks: noise that changes quickly outwards and slowly around.
    vec2 spin = rotate(p / r, -uTime * 1.7);
    vec2 slowSpin = rotate(p / r, -uTime * 1.1);
    float streaks = noise(vec2(r * 9.0, 3.0) + spin * 1.6) * 0.6
        + noise(vec2(r * 21.0, 40.0) + slowSpin * 2.2) * 0.4;

    // The ring is made of the photo: it keeps the colours of what fell in.
    vec3 matter = vec3(0.0);

    for (float smear = -1.5; smear < 2.0; smear++) {
        matter += texture(uPhoto, 0.5 + rotate(spin, smear * 0.3) * (r - 1.0) * 0.17).rgb * 0.25;
    }

    vec3 color = mix(matter * 1.35 + 0.08, HOT, 0.25 + 0.6 * falloff(1.4, 2.5, r));

    // Matter coming towards the viewer looks brighter.
    float beaming = 1.0 - 0.45 * p.x / r;
    float light = band * smoothstep(0.12, 0.85, streaks) * 1.5 * beaming * uDisk;
    color += vec3(1.0, 0.95, 0.85) * max(light - 0.9, 0.0) * 0.8;

    float alpha = clamp(light, 0.0, 1.0);

    return vec4(min(color, 1.0) * alpha, alpha);
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 offset = point - uRect.xy - uRect.zw * 0.5;
    vec4 color = vec4(0.0);

    if (uFall < 1.0) {
        color = drain(uPhoto, offset, uFall, 1.0);
    }

    if (uReturn > 0.0) {
        color = over(drain(uResult, offset, 1.0 - uReturn, -1.0), color);
    }

    if (uHole > 0.5) {
        vec2 p = offset / uHole;
        float r = length(p);

        // A pocket of space, so that light can glow on a bright page too.
        float reach = mix(1.1, 3.9, uDisk);
        float ragged = r + (noise(p * 1.3 + uTime * 0.3) - 0.5) * 0.35 * uDisk;
        float dark = falloff(reach * 0.62, reach, ragged);
        color = over(vec4(vec3(0.035, 0.02, 0.05) * dark, dark), color);

        // The ring is tilted, and gravity bends its far side up over the hole.
        vec2 tilted = rotate(p, -0.18);
        vec2 flatRing = vec2(tilted.x, tilted.y / 0.24);
        vec4 bent = disk(tilted * vec2(1.0, 1.04) * 1.32) * (tilted.y < 0.0 ? 1.0 : 0.55);
        vec4 ring = disk(flatRing);

        color = over(bent, color);
        color = tilted.y < 0.0 ? over(ring, color) : color;

        float hole = falloff(0.97, 1.03, r);
        color = over(vec4(0.0, 0.0, 0.0, hole), color);

        float rim = exp(-pow((r - 1.06) / 0.045, 2.0)) * smoothstep(4.0, 18.0, uHole);
        color = over(vec4(vec3(1.0, 0.93, 0.8) * rim, rim), color);
        color = tilted.y >= 0.0 ? over(ring, color) : color;
    }

    outColor = color;
}
