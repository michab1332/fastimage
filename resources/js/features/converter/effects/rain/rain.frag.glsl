#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform sampler2D uGlyphs;
uniform float uSheetSize; // glyphs in a row and in a column of uGlyphs
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uRect; // x, y, width and height of the photo
uniform vec2 uGrid; // columns and rows of glyphs
uniform float uPixelRatio;
uniform float uTime;
uniform float uFall; // the photo turning into code, 0 to 1
uniform float uReturn; // code turning into the new photo, 0 to 1
uniform float uImprint; // how clearly the glyphs show the photo, 0 to 1

out vec4 outColor;

const vec3 GREEN = vec3(0.16, 1.0, 0.36);
const vec3 HEAD = vec3(0.82, 1.0, 0.88);
const vec3 SCREEN = vec3(0.008, 0.045, 0.022);

float hash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1137, 0.1367));
    p += dot(p, p.yzx + 31.7);

    return fract((p.x + p.y) * p.z);
}

// How far down its column a wave of drops has got; 1 is the bottom row.
float front(float column, float amount) {
    float delay = hash(vec2(column, 7.0)) * 0.45;

    return clamp((amount - delay) / 0.55, 0.0, 1.0) * 1.1;
}

// Shape and glow of the glyph now shown in a cell.
vec2 glyph(vec2 cell, vec2 inside) {
    float pace = 0.6 + 5.0 * pow(hash(cell + 3.0), 6.0);
    float turn = floor(uTime * pace + hash(cell) * 10.0);
    float index = floor(hash(cell + turn * 17.3) * uSheetSize * uSheetSize);
    vec2 slot = vec2(mod(index, uSheetSize), floor(index / uSheetSize));

    return texture(uGlyphs, (slot + inside) / uSheetSize).rb;
}

// Light of the drops running down a column: x is the trail, y the head.
vec2 drops(vec2 cell) {
    float seed = hash(vec2(cell.x, 21.0));
    float spacing = mix(16.0, 38.0, hash(vec2(cell.x, 33.0)));
    float head = uTime * mix(9.0, 24.0, seed) + seed * 97.0;
    float behind = mod(head - cell.y, spacing);

    return vec2(pow(1.0 - behind / spacing, 1.8), step(behind, 1.0));
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 uv = (point - uRect.xy) / uRect.zw;

    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
        outColor = vec4(0.0);

        return;
    }

    vec2 cell = min(floor(uv * uGrid), uGrid - 1.0);
    vec2 inside = uv * uGrid - cell;
    float row = (cell.y + 0.5) / uGrid.y;
    float passed = front(cell.x, uFall) - row;
    float returned = front(cell.x, uReturn) - row;

    if (passed < 0.0) {
        outColor = texture(uPhoto, uv);

        return;
    }

    if (returned > 0.0) {
        // The new photo cools down from green right behind the drop.
        vec4 color = texture(uResult, uv);
        float fresh = exp(-returned * 14.0) * color.a;
        outColor = vec4(mix(color.rgb, GREEN * color.a, fresh * 0.6), color.a);

        return;
    }

    vec2 middle = (cell + 0.5) / uGrid;
    vec4 source = uReturn > 0.0 ? texture(uResult, middle) : texture(uPhoto, middle);
    // More contrast than in the photo, or it would be hard to recognise.
    float strongest = max(source.r, max(source.g, source.b));
    float brightness = mix(dot(source.rgb, vec3(0.3, 0.59, 0.11)), strongest, 0.35);
    brightness = smoothstep(0.08, 0.85, brightness);
    brightness *= mix(brightness, 1.0, 0.3);

    vec2 rain = drops(cell);
    float light = mix(rain.x, 0.06 + brightness * 1.1 + rain.x * 0.1, uImprint);
    float head = rain.y * (1.0 - uImprint * 0.75);

    // The drops that change the photo are the brightest.
    float edge = min(
        uFall < 1.0 ? passed : 1.0,
        returned > -row ? -returned : 1.0
    ) * uGrid.y;
    head = max(head, 1.0 - step(1.5, edge));
    light = max(light, exp(-edge * 0.25));

    vec2 shape = glyph(cell, inside);
    vec3 ink = mix(source.rgb * 1.3 + 0.1, GREEN, max(smoothstep(0.0, 0.3, passed), smoothstep(0.8, 1.0, uFall)));
    ink = mix(ink, HEAD, head);

    vec3 color = SCREEN + GREEN * brightness * uImprint * 0.42;
    color += ink * (shape.x * light + shape.y * light * light * 0.4);

    outColor = vec4(min(color, 1.0), 1.0);
}
