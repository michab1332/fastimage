#version 300 es
precision highp float;

uniform vec2 uStage; // size of the canvas in CSS pixels
uniform float uPixelRatio;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.5, 0.75, 0.62));

float hash(vec2 point) {
    return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 within = fract(point);
    within = within * within * (3.0 - 2.0 * within);

    return mix(
        mix(hash(cell), hash(cell + vec2(1, 0)), within.x),
        mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), within.x),
        within.y
    );
}

float blend(float a, float b, float softness) {
    float mixed = clamp(0.5 + 0.5 * (b - a) / softness, 0.0, 1.0);

    return mix(b, a, mixed) - softness * mixed * (1.0 - mixed);
}

float bone(vec3 point, vec4 from, vec4 to) {
    vec3 along = to.xyz - from.xyz;
    float t = clamp(dot(point - from.xyz, along) / max(dot(along, along), 1e-5), 0.0, 1.0);

    return length(point - from.xyz - along * t) - mix(from.w, to.w, t);
}

float egg(vec3 point, vec3 radii) {
    float outside = length(point / radii);

    return outside * (outside - 1.0) / max(length(point / (radii * radii)), 1e-4);
}

vec2 nearer(vec2 a, vec2 b) {
    return a.x < b.x ? a : b;
}

float lineTo(vec2 point, vec2 from, vec2 to) {
    vec2 along = to - from;

    return length(point - from - along * clamp(dot(point - from, along) / dot(along, along), 0.0, 1.0));
}
