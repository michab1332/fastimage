#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform float uMix; // from the original to the converted photo
uniform vec2 uGrid; // number of blocks in a row and in a column
uniform float uDetail; // pixels along the side of a block, 0 for the smooth photo
uniform float uBlocky; // 0 for a plain photo, 1 for a wall of blocks

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // how cracked the block is, from 0 to 1

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(0.3, -0.45, 0.8));

float random(vec2 seed) {
    return fract(sin(dot(seed, vec2(127.1, 311.7))) * 43758.5453);
}

/** Jagged, pixelated lines that run out from the middle of a block. */
float cracks(vec2 place, vec2 block, float reach) {
    vec2 pixel = floor(place * 16.0) - 7.5;
    float radius = length(pixel);
    float angle = atan(pixel.y, pixel.x);
    float start = random(block) * 6.28;
    float dark = 0.0;

    for (float ray = 0.0; ray < 5.0; ray++) {
        float bend = random(block + vec2(ray, floor(radius / 3.0) * 7.0)) - 0.5;
        float turn = angle - (start + ray * 1.257 + bend * 0.7);
        float across = abs(sin(turn * 0.5)) * 2.0 * radius;

        dark = max(dark, step(across, 0.6) * step(radius, reach * 11.0));
    }

    return dark;
}

void main() {
    vec2 block = vUv * uGrid;
    vec2 uv = vUv;

    if (uDetail > 0.0) {
        uv = (floor(block * uDetail) + 0.5) / uDetail / uGrid;
    }

    vec4 color = mix(texture(uPhoto, uv), texture(uResult, uv), uMix);

    // Lets the blocks behind show through the transparent parts of a photo.
    if (color.a < 0.02) {
        discard;
    }

    vec2 pixel = floor(block * 8.0);
    vec2 place = fract(block);
    vec2 inset = min(place, 1.0 - place);
    float rim = 1.0 - step(0.0625, min(inset.x, inset.y));
    float grain = (random(pixel) - 0.5) * 0.14;

    color.rgb *= 1.0 + (grain - rim * 0.16) * uBlocky;
    // A wall seen straight on is lit exactly like the untouched photo.
    color.rgb *= clamp(1.0 + (dot(normalize(vNormal), LIGHT) - LIGHT.z) * 0.7, 0.35, 1.25);
    color.rgb *= 1.0 - cracks(place, floor(block), vExtra) * step(0.01, vExtra) * 0.7;

    outColor = color;
}
