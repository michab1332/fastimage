#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform vec2 uSize; // size of the photo
uniform float uGrowth; // 0 without frost, 1 when all of the photo is under ice
uniform vec2 uImpact; // where the ice begins to crack, in the same pixels
uniform float uCracked; // how far from there the cracks have run
uniform float uGleam; // position of the light sweeping over the ice

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // distance to the edge of the piece of ice

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.4, -0.6, 0.8));
const vec3 HALFWAY = normalize(vec3(-0.22, -0.32, 1.0));

float random(vec2 seed) {
    return fract(sin(dot(seed, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 random2(vec2 seed) {
    return vec2(random(seed), random(seed + 19.7));
}

float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 t = fract(point);

    t = t * t * (3.0 - 2.0 * t);

    return mix(
        mix(random(cell), random(cell + vec2(1.0, 0.0)), t.x),
        mix(random(cell + vec2(0.0, 1.0)), random(cell + 1.0), t.x),
        t.y
    );
}

/** Frost ferns: every cell has a stem with needles on both sides. */
float ferns(vec2 point, float seed) {
    // Bent a little, as nothing in frost is perfectly straight.
    point += (vec2(noise(point * 1.7), noise(point * 1.7 + 50.0)) - 0.5) * 0.7;

    vec2 cell = floor(point);
    float nearest = 9.0;
    float pattern = 0.0;

    for (float row = -1.0; row <= 1.0; row++) {
        for (float column = -1.0; column <= 1.0; column++) {
            vec2 other = cell + vec2(column, row);
            vec2 arm = point - other - random2(other + seed);
            float distance = dot(arm, arm);

            if (distance < nearest) {
                float angle = random(other + seed + 7.0) * 6.283;
                vec2 along = vec2(cos(angle), sin(angle));
                float x = dot(arm, along);
                float y = abs(dot(arm, vec2(-along.y, along.x)));
                float needle = abs(fract((x - y * 0.8) * 8.0 + noise(arm * 9.0 + other) * 0.7) - 0.5) * 2.0;
                float twig = abs(fract((x + y * 1.7) * 19.0 + noise(arm * 14.0) * 0.8) - 0.5) * 2.0;

                nearest = distance;
                pattern = max(
                    (smoothstep(0.35 + y, 1.0, needle) * 0.8 + smoothstep(0.55, 1.0, twig) * 0.35) * exp(-y * 2.6),
                    (1.0 - smoothstep(0.0, 0.03, y)) * (1.0 - smoothstep(0.2, 0.75, abs(x)))
                );
            }
        }
    }

    return pattern * (1.0 - smoothstep(0.35, 1.0, sqrt(nearest)) * 0.6);
}

void main() {
    vec2 place = vUv * uSize;
    float unit = max(min(uSize.x, uSize.y), 160.0);
    vec2 inset = min(place, uSize - place);

    // Frost creeps in from the edges, faster in some places.
    float depth = min(inset.x, inset.y) / (0.5 * min(uSize.x, uSize.y));
    float when = depth * 0.62 + noise(place / unit * 5.0) * 0.26 + noise(place / unit * 17.0) * 0.12;
    float reached = uGrowth * 1.35 - when;
    float covered = smoothstep(0.0, 0.3, reached);

    float large = ferns(place / unit * 4.2, 0.0);
    float small = ferns(place / unit * 11.0, 31.0);
    float frost = max(large, small * 0.6);

    // Needles come first, and the space between them freezes later.
    float needles = smoothstep(0.0, 0.05, reached) * frost;
    float opacity = clamp(max(covered, needles * 0.95), 0.0, 1.0);

    // Ice bends what lies under it.
    vec2 bend = vec2(
        noise(place / unit * 9.0) - 0.5,
        noise(place / unit * 9.0 + 40.0) - 0.5
    ) * 0.05 * covered;
    vec4 photo = vec4(0.0);

    for (float turn = 0.0; turn < 6.0; turn++) {
        vec2 step = vec2(cos(turn * 1.047), sin(turn * 1.047)) * 0.007 * covered;

        photo += texture(uPhoto, clamp(vUv + bend + step, 0.0, 1.0)) / 6.0;
    }

    vec3 under = photo.rgb + vec3(0.62, 0.8, 0.9) * (1.0 - photo.a);
    float brightness = dot(under, vec3(0.3, 0.59, 0.11));
    vec3 ice = mix(under, vec3(brightness), 0.45) * vec3(0.72, 0.9, 1.0);
    float cloud = noise(place / unit * 3.0 + 8.0) * 0.6 + noise(place / unit * 7.0) * 0.4;
    // Thin cloudy veins frozen deep in the ice.
    float vein = 1.0 - abs(noise(place / unit * 6.0 + bend * 30.0) - 0.5) * 2.0;

    ice = mix(ice, mix(vec3(0.42, 0.7, 0.9), vec3(0.8, 0.93, 1.0), cloud), 0.42);
    ice += smoothstep(0.86, 1.0, vein) * 0.06;
    ice = mix(ice, vec3(0.96, 0.99, 1.0), clamp(frost * mix(0.75, 0.38, smoothstep(0.1, 0.7, depth)) + (1.0 - smoothstep(0.0, 0.16, depth)) * 0.4, 0.0, 1.0));

    vec3 normal = normalize(vNormal);
    bool isBack = normal.z < 0.0;

    normal = isBack ? -normal : normal;
    ice *= clamp(1.0 + (dot(normal, LIGHT) - LIGHT.z) * 0.7, 0.78, 1.2);

    float cracked = 1.0 - smoothstep(uCracked - 30.0, uCracked, distance(place, uImpact));
    float edge = (1.0 - smoothstep(0.5, 1.8, vExtra)) * 0.95;
    float bevel = (1.0 - smoothstep(0.0, 8.0, vExtra)) * 0.35;
    float shine = max(edge, bevel) * cracked;

    shine = max(shine, pow(max(dot(normal, HALFWAY), 0.0), 60.0) * step(normal.z, 0.999) * 0.6);

    float sweep = (vUv.x + vUv.y * 0.5 - uGleam) / 0.12;
    float sparkle = step(0.985, random(floor(place / 2.5))) * exp(-sweep * sweep * 0.5);

    shine = clamp(max(shine, exp(-sweep * sweep) * 0.28 + sparkle), 0.0, 1.0);

    // Falling pieces fade at the edges of the stage instead of being cut.
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 gap = min(point, uStage - point);

    outColor = vec4(mix(ice, vec3(1.0), shine), 1.0) * opacity * smoothstep(0.0, 24.0, min(gap.x, gap.y));
}
