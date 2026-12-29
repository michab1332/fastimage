#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uBody; // x, y, width and height of the photo
uniform float uPixelRatio;
uniform float uTime;
uniform float uTurn; // angle of the flip: PI is upside down, 2 PI is back again
uniform float uGloom; // how dark the photo is before and after the flip, 0 to 1
uniform float uStorm; // strength of the fog, the spores and the lightning, 0 to 1
uniform float uVines; // how far the vines have crept in, 0 to 1
uniform float uShowResult;

out vec4 outColor;

const vec3 FOG = vec3(0.02, 0.03, 0.055);
const vec3 COLD = vec3(0.42, 0.66, 0.86);
const vec3 RED = vec3(1.0, 0.1, 0.07);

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

float clouds(vec2 p) {
    return noise(p) * 0.55 + noise(p * 2.1 + 17.0) * 0.3 + noise(p * 4.3 + 41.0) * 0.15;
}

vec4 over(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
}

// Where the photo, turned around its horizontal axis, is hit by a pixel.
vec2 turned(vec2 offset) {
    float eye = uStage.y * 2.2;
    float c = cos(uTurn);
    float s = sin(uTurn);
    float y = offset.y * eye / (c * eye - offset.y * s);

    return vec2(offset.x * (eye + y * s) / eye, y);
}

// Distant lightning: one slow, soft flash at a time.
float flash() {
    float age = fract(uTime / 1.7) * 1.7;

    return (exp(-age * 3.2) + 0.45 * exp(-abs(age - 0.38) * 9.0)) * uStorm;
}

// x is the bolt itself, y the glow around it.
vec2 bolt(vec2 offset) {
    float strike = floor(uTime / 1.7);
    float depth = offset.y / uBody.w + 0.5;
    float x = (hash(vec2(strike, 2.0)) - 0.5) * uBody.z * 0.7;
    float bend = (noise(vec2(depth * 5.0, strike)) - 0.5) * 0.4
        + (noise(vec2(depth * 17.0, strike + 9.0)) - 0.5) * 0.12
        + (noise(vec2(depth * 48.0, strike + 5.0)) - 0.5) * 0.035;
    float gap = abs(offset.x - x - bend * uBody.w);

    // One branch leaves the bolt on its way down.
    float fork = 0.25 + 0.25 * hash(vec2(strike, 4.0));
    float side = hash(vec2(strike, 6.0)) < 0.5 ? -1.0 : 1.0;
    float beyond = max(depth - fork, 0.0);
    float away = beyond * side * 0.55 + (noise(vec2(depth * 21.0, strike + 13.0)) - 0.5) * 0.1 * step(fork, depth);
    float branch = abs(offset.x - x - (bend + away) * uBody.w);
    float end = 1.0 - smoothstep(0.7, 0.95, depth);

    float light = max(
        (1.0 - smoothstep(0.6, 2.0, gap)) * end,
        (1.0 - smoothstep(0.3, 1.4, branch)) * (1.0 - smoothstep(fork + 0.2, fork + 0.35, depth)) * step(fork, depth)
    );
    float glow = exp(-gap / 16.0) * end;

    return vec2(light, glow);
}

// One generation of vines: winding lines that get thinner towards their tips.
float stems(vec2 p, float width) {
    vec2 bend = vec2(noise(p * 1.7 + 11.0), noise(p * 1.7 + 47.0)) * 0.7;
    float gap = abs(noise(p + bend) - 0.5);

    return width > 0.0 ? sqrt(max(1.0 - gap / width, 0.0)) : 0.0;
}

// Height of the vines above the photo, 0 where there are none.
float vines(vec2 p) {
    vec2 inset = uBody.zw * 0.5 - abs(p);
    float edge = min(inset.x, inset.y) / min(uBody.z, uBody.w);
    float reach = uVines * 0.4 * (0.3 + noise(p / 55.0 + 8.0)) - edge;

    float trunks = stems(p / 105.0, clamp(reach * 0.45, 0.0, 0.07));
    float shoots = stems(p / 58.0 + 60.0, clamp(reach * 0.35, 0.0, 0.05));
    float twigs = stems(p / 27.0 + 90.0, clamp(reach * 0.22, 0.0, 0.035));

    return max(trunks, max(shoots * 0.7, twigs * 0.45));
}

// Ash and spores: a few layers of soft specks, the nearer the larger.
float spores(vec2 point) {
    float light = 0.0;

    for (float layer = 0.0; layer < 4.0; layer++) {
        float size = 34.0 + layer * 17.0;
        vec2 p = point / size + layer * 19.0;
        p += vec2(sin(uTime * 0.35 + layer) * 0.5, uTime * (0.1 + layer * 0.035));
        vec2 cell = floor(p);
        vec2 place = 0.25 + 0.5 * vec2(hash(cell), hash(cell + 7.0));
        place += 0.12 * vec2(sin(uTime + hash(cell) * 40.0), cos(uTime * 0.8 + hash(cell) * 40.0));
        float radius = (0.7 + 1.5 * hash(cell + 11.0)) * (0.7 + layer * 0.3);
        float gap = length(fract(p) - place) * size;
        light += (1.0 - smoothstep(radius * 0.3, radius, gap)) * step(0.35, hash(cell + 3.0)) * (0.35 + 0.5 * hash(cell + 5.0));
    }

    return light;
}

// What the photo looks like on the other side.
vec3 otherSide(vec3 color, vec2 p, float lightning) {
    float light = dot(color, vec3(0.3, 0.59, 0.11));
    vec3 cold = mix(vec3(light), color, 0.18) * COLD * 0.62;
    float mist = clouds(p / 120.0 + vec2(uTime * 0.12, 0.0));

    return cold * (0.45 + 0.75 * mist) + RED * lightning * (0.12 + light * 0.55) * mist;
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 offset = point - uBody.xy - uBody.zw * 0.5;
    float lightning = flash();
    vec4 color = vec4(0.0);

    if (uStorm > 0.0) {
        // The fog opens like a rift, from a thin line across the middle.
        vec2 outside = abs(offset) - uBody.zw * 0.5 * vec2(1.0, uStorm);
        float gap = length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0);
        float ragged = gap + (clouds(offset / 46.0 + vec2(0.0, uTime * 0.35)) - 0.5) * 52.0 * uStorm;
        float fog = (1.0 - smoothstep(2.0, 6.0 + 26.0 * uStorm, ragged)) * min(uStorm * 6.0, 1.0);
        vec2 inset = min(point, uStage - point);
        fog *= smoothstep(0.0, 14.0, min(inset.x, inset.y));
        vec3 sky = FOG + RED * lightning * 0.5 * clouds(offset / 70.0 - uTime * 0.1);
        color = vec4(sky * fog, fog);
    }

    vec2 p = turned(offset);
    vec2 inside = uBody.zw * 0.5 - abs(p);
    float margin = min(inside.x, inside.y);

    if (margin >= 0.0) {
        vec2 uv = p / uBody.zw + 0.5;
        bool isBack = cos(uTurn) < 0.0;
        vec4 photo = uShowResult > 0.5 && !isBack ? texture(uResult, uv) : texture(uPhoto, uv);
        float gloom = isBack ? 1.0 : uGloom;

        photo.rgb = mix(photo.rgb, otherSide(photo.rgb, p, lightning), gloom);
        // It catches less light when seen at an angle.
        photo.rgb *= 0.35 + 0.65 * abs(cos(uTurn));
        color = over(photo * (sin(uTurn) * sin(uTurn) > 0.0001 ? smoothstep(0.0, 1.2, margin) : 1.0), color);

        if (isBack) {
            vec2 strike = bolt(offset) * lightning;
            color.rgb += RED * strike.y * 0.55 + vec3(1.0, 0.62, 0.55) * strike.x;
        }

        if (uVines > 0.0) {
            float height = vines(p);
            float slope = height - vines(p + vec2(1.4, 1.4));
            float cover = smoothstep(0.0, 0.3, height);
            vec3 bark = vec3(0.035, 0.03, 0.045) + max(slope, 0.0) * (COLD * 0.5 + RED * lightning * 1.6);
            color = over(vec4(bark, 1.0) * cover, color);
        }
    }

    float specks = spores(point) * uStorm * color.a;
    color.rgb += (vec3(0.72, 0.8, 0.86) + RED * lightning) * specks;

    outColor = vec4(min(color.rgb, color.a), color.a);
}
