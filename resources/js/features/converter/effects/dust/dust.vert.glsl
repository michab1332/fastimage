#version 300 es
precision highp float;

uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uRect; // x, y, width and height of the photo
uniform float uPixelRatio;
uniform vec2 uGrid; // columns and rows of grains
uniform float uTime;
uniform float uScatter; // 0 to 1: the photo blowing away
uniform float uGather; // 0 to 1: the grains coming back

flat out vec2 vHome; // middle of the grain within the photo, in pixels
flat out float vSpan; // side of the piece of photo it shows
flat out float vLoose; // 0 in its place, 1 in the air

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

// A flock circling the middle of the stage. Neighbours fly together, so the
// colours of the photo stay together too, while a few grains stray far off.
vec2 flock(vec2 local, vec2 seed) {
    vec2 stray = vec2(hash(seed + 3.7) - hash(seed + 5.3), hash(seed + 9.1) - hash(seed + 7.9));
    vec2 p = (local - 0.5) * 1.7 + stray * (0.16 + 0.9 * pow(hash(seed + 13.3), 5.0));

    float angle = uTime * 0.4 + sin(uTime * 0.6 + length(p) * 1.6) * 0.9;
    float s = sin(angle);
    float c = cos(angle);
    p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) * vec2(0.68, 0.36);

    // Waves of different lengths fold the flock like a piece of silk.
    p += vec2(sin(p.y * 5.0 + uTime * 1.1), cos(p.x * 4.2 - uTime * 0.9)) * 0.2;
    p += vec2(sin(p.y * 11.0 - uTime * 1.6), cos(p.x * 9.0 + uTime * 1.3)) * 0.08;

    return p;
}

void main() {
    int columns = int(uGrid.x);
    vec2 cell = vec2(gl_VertexID % columns, gl_VertexID / columns);
    vec2 cellSize = uRect.zw / uGrid;
    vec2 home = (cell + 0.5) * cellSize;
    vec2 local = home / uRect.zw;

    // The wind starts at the right edge and tears off uneven patches.
    float patches = noise(local * vec2(5.0, 6.0) + 4.0) * 0.7 + noise(local * 19.0) * 0.3;
    float turn = clamp((1.0 - local.x) * 0.68 + patches * 0.36 + (hash(cell) - 0.5) * 0.1, 0.0, 1.0);

    float left = clamp((uScatter - turn * 0.6) / 0.4, 0.0, 1.0);
    float back = clamp((uGather - (1.0 - turn) * 0.45) / 0.55, 0.0, 1.0);
    float leaving = left * left * (3.0 - 2.0 * left);
    float returning = 1.0 - pow(1.0 - back, 3.0);
    float loose = uGather > 0.0 ? 1.0 - returning : leaving;

    vec2 middle = uRect.xy + uRect.zw * 0.5;
    vec2 room = min(uStage * 0.5 - 16.0, max(uRect.zw * 0.5, vec2(90.0)));
    vec2 airborne = middle + flock(local, cell) * room;

    // Halfway there the wind carries it off to the side.
    float gust = sin(loose * PI);
    vec2 drift = vec2(0.16, -0.2) + (vec2(
        noise(local * 6.0 + uTime * 0.7),
        noise(local * 6.0 - uTime * 0.7 + 50.0)
    ) - 0.5) * 0.5;
    vec2 position = mix(uRect.xy + home, airborne, loose) + drift * gust * room;

    // In place the grains overlap by a pixel, so that no gaps show between them.
    float whole = max(cellSize.x, cellSize.y) + 1.0 / uPixelRatio;
    float grain = mix(1.1, 2.6, pow(hash(cell + 21.0), 2.0));
    float size = mix(whole, grain, smoothstep(0.0, 0.25, loose));

    vHome = home;
    vSpan = size;
    vLoose = loose;
    gl_PointSize = size * uPixelRatio;
    gl_Position = vec4(position / uStage * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}
