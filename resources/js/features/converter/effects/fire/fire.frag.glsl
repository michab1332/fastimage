#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uRect; // x, y, width and height of the photo
uniform float uPixelRatio;
uniform float uTime;
uniform float uSeed;
uniform float uBurn; // how far the fire has eaten the photo, 0 to 1
uniform float uReveal; // how far the new photo has come out, 0 to 1
uniform float uCampfire; // strength of the flames standing on the bar

out vec4 outColor;

const float CHAR_WIDTH = 0.16;
const float COOLING_WIDTH = 0.22;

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

// Several layers of noise: large shapes with finer and finer detail.
float cloud(vec2 p) {
    float sum = 0.0;
    float strength = 0.5;

    for (int layer = 0; layer < 4; layer++) {
        sum += noise(p) * strength;
        p = p * 2.03 + 17.0;
        strength *= 0.5;
    }

    return sum / 0.9375;
}

// From deep red at 0 to nearly white at 1.
vec3 fireColor(float heat) {
    vec3 color = mix(vec3(0.5, 0.03, 0.0), vec3(0.96, 0.27, 0.01), smoothstep(0.0, 0.4, heat));
    color = mix(color, vec3(1.0, 0.68, 0.12), smoothstep(0.35, 0.7, heat));

    return mix(color, vec3(1.0, 0.95, 0.72), smoothstep(0.7, 1.0, heat));
}

// `above` is the distance over the burning edge, `reach` the height of the flames.
vec4 flame(float above, float reach, float strength, vec2 p) {
    vec2 sway = vec2(noise(vec2(p.y * 4.0 + uTime * 1.5, uSeed)) - 0.5, 0.0) * 0.25;
    float tongues = cloud((p + sway) * vec2(8.0, 3.0) + vec2(uSeed, uTime * 2.6));
    float heat = smoothstep(0.3, 1.0, tongues + 0.34 - max(above, 0.0) / reach * 0.8);
    heat *= mix(0.6, 1.0, smoothstep(-0.03, 0.05, above)); // an orange rim stands out on a light page
    float alpha = smoothstep(0.02, 0.35, heat) * smoothstep(-0.03, 0.0, above) * strength;

    return vec4(fireColor(heat) * alpha, alpha);
}

vec4 over(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 local = (point - uRect.xy) / uRect.zw;
    vec2 p = (point - uRect.xy) / min(uRect.z, uRect.w);
    float height = 1.0 - local.y;

    // The moment each spot catches fire: roughly bottom to top, with ragged edges.
    float waves = height * 0.7 + noise(p * 2.6 + uSeed) * 0.2;
    float ignition = waves + cloud(p * 9.0 + uSeed) * 0.1;
    float toBurn = ignition - mix(-CHAR_WIDTH, 1.02, uBurn);
    float toReveal = ignition - mix(-0.01, 1.0 + COOLING_WIDTH, uReveal);

    vec4 color = vec4(0.0);
    bool inside = all(greaterThanEqual(local, vec2(0.0))) && all(lessThanEqual(local, vec2(1.0)));

    if (inside && toBurn > 0.0) {
        // Hot air bends what is just above the fire.
        float shimmer = (noise(p * 14.0 + vec2(0.0, uTime * 6.0)) - 0.5) * 0.02;
        vec2 uv = local + vec2(shimmer * falloff(0.0, 0.35, toBurn), 0.0);

        color = texture(uPhoto, uv);
        color.rgb *= mix(0.05, 1.0, smoothstep(0.0, CHAR_WIDTH, toBurn));
        color.rgb += fireColor(0.75) * color.a * falloff(0.004, 0.022, toBurn);
    }

    if (inside && toReveal < 0.0) {
        float heat = smoothstep(-COOLING_WIDTH, 0.0, toReveal);
        vec4 fresh = texture(uResult, local);

        fresh.rgb = mix(fresh.rgb, fireColor(heat * 0.75) * fresh.a, heat * heat);
        color = over(fresh, color);
    }

    // Flames follow the waves but not the finest rips, which would tear them apart.
    float edge = waves + 0.05;
    float burning = smoothstep(0.0, 0.12, uBurn) * falloff(0.8, 1.0, uBurn);
    float revealing = smoothstep(0.0, 0.1, uReveal) * falloff(0.6, 0.85, uReveal);

    vec4 fire = flame(height + 0.02, 0.36 * uCampfire + 0.01, min(uCampfire * 2.0, 1.0), p);
    fire = over(flame(edge - mix(-CHAR_WIDTH, 1.02, uBurn), 0.2, burning, p), fire);
    fire = over(flame(edge - mix(-0.01, 1.0 + COOLING_WIDTH, uReveal), 0.26, revealing, p), fire);

    // Pull the fire in at the sides and at the top of the stage.
    float center = abs(local.x - 0.5) * 2.0;
    float flicker = (noise(p * 5.0 + vec2(0.0, uTime * 2.0)) - 0.5) * 0.12;
    fire *= falloff(0.94, 1.05, center + flicker) * smoothstep(0.0, 24.0, point.y) * step(-0.015, height);

    outColor = over(fire, color);
}
