#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform vec4 uRect; // the photo: x, y, width, height
uniform float uTime;
uniform float uSand; // 0 for a plain photo, 1 for one made of sand
// Heights are counted from the bottom of the photo, which is 1 high.
uniform float uWater; // how high the water reaches now
uniform float uWashed; // up to here the waves have erased the original photo
uniform float uRevealed; // above this height the converted photo shows
uniform float uWet; // up to here the sand is still wet

out vec4 outColor;

const vec3 DRY = vec3(0.89, 0.77, 0.56);

float random(vec2 seed) {
    return fract(sin(dot(seed, vec2(127.1, 311.7))) * 43758.5453);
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

/** Bright lines between bubbles, 1 in the middle of a line. */
float lace(vec2 point) {
    // Bent, because bubbles do not have straight walls.
    point += (vec2(noise(point * 1.6), noise(point * 1.6 + 30.0)) - 0.5) * 1.1;
    point += (vec2(noise(point * 4.0 + 60.0), noise(point * 4.0 + 90.0)) - 0.5) * 0.35;

    vec2 cell = floor(point);
    float first = 9.0;
    float second = 9.0;

    for (float row = -1.0; row <= 1.0; row++) {
        for (float column = -1.0; column <= 1.0; column++) {
            vec2 other = cell + vec2(column, row);
            vec2 middle = other + vec2(random(other), random(other + 5.0));
            float distance = distance(point, middle);

            if (distance < first) {
                second = first;
                first = distance;
            } else {
                second = min(second, distance);
            }
        }
    }

    return 1.0 - smoothstep(0.0, 0.17, second - first);
}

vec4 picture(sampler2D image, vec2 uv) {
    vec4 color = texture(image, clamp(uv, 0.0, 1.0));

    return vec4(color.rgb + DRY * (1.0 - color.a), 1.0);
}

/** A picture drawn with coloured sand: its bright parts lie a little higher. */
vec3 sandPicture(sampler2D image, vec2 uv, vec2 texel) {
    const vec3 WEIGHTS = vec3(0.3, 0.59, 0.11);
    vec3 color = picture(image, uv).rgb;
    float relief = dot(
        picture(image, uv + texel * 2.5).rgb - picture(image, uv - texel * 2.5).rgb,
        WEIGHTS
    );

    return mix(color, DRY * (0.55 + dot(color, WEIGHTS) * 0.6), 0.2) * (1.0 + clamp(relief, -0.4, 0.4) * 0.9);
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 uv = (point - uRect.xy) / uRect.zw;

    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
        outColor = vec4(0.0);

        return;
    }

    float unit = clamp(min(uRect.z, uRect.w), 140.0, 600.0);
    vec2 place = (point - uRect.xy) / unit;
    float height = 1.0 - uv.y;
    float wobble = (noise(vec2(place.x * 2.6, uTime * 0.25)) - 0.5) * 0.13
        + (noise(vec2(place.x * 8.0, uTime * 0.4 + 9.0)) - 0.5) * 0.035;
    float level = height + wobble;
    float depth = uWater - level;

    vec2 grainCell = floor(point * 0.9);
    float grain = random(grainCell);
    vec2 jitter = (vec2(grain, random(grainCell + 3.0)) - 0.5) * 3.0 / uRect.zw * uSand;
    vec2 texel = 1.0 / uRect.zw;

    // Ripples that waves leave on a beach.
    float ripple = sin((place.y + noise(place * vec2(2.0, 3.0)) * 0.35) * 60.0);
    vec3 sand = DRY * (0.97 + ripple * 0.035 + (noise(place * 4.0) - 0.5) * 0.1);

    float kept = smoothstep(uWashed - 0.015, uWashed + 0.045, level);
    float revealed = smoothstep(uRevealed - 0.02, uRevealed + 0.05, level);

    // Water drags the sand down a little where it has just passed.
    vec2 drag = vec2(0.0, -0.05 * noise(vec2(place.x * 30.0, place.y * 2.0)));

    if (kept > 0.0) {
        float smear = 1.0 - smoothstep(0.0, 0.14, level - uWashed);

        sand = mix(sand, sandPicture(uPhoto, uv + jitter + drag * smear, texel), kept);
    }

    if (revealed > 0.0) {
        float smear = 1.0 - smoothstep(0.0, 0.1, level - uRevealed);

        sand = mix(sand, sandPicture(uResult, uv + jitter + drag * smear, texel), revealed);
    }

    sand *= 0.86 + grain * 0.28;
    // A few grains catch the sun.
    sand += step(0.994, random(grainCell + 11.0)) * 0.3;

    float wet = 1.0 - smoothstep(uWet - 0.05, uWet + 0.02, level);
    float sheen = smoothstep(0.55, 0.9, noise(place * vec2(3.0, 9.0) + vec2(0.0, uTime * 0.05)));

    sand = mix(sand, sand * vec3(0.7, 0.68, 0.7) + vec3(0.62, 0.78, 0.86) * (0.05 + sheen * 0.12), wet);

    // The edge of the water throws a thin shadow.
    sand *= 1.0 - (1.0 - smoothstep(0.0, 0.025, -depth)) * step(depth, 0.0) * 0.3;

    if (depth > 0.0) {
        float drift = uTime * 0.12;
        float light = lace(place * 7.0 + vec2(drift, noise(place * 5.0 + uTime * 0.5)));
        float deep = smoothstep(0.0, 0.75, depth);
        vec3 water = mix(vec3(0.36, 0.86, 0.82), vec3(0.02, 0.52, 0.68), deep);

        sand = mix(sand, water, 0.4 + deep * 0.52);
        sand += light * 0.1 * (1.0 - deep * 0.5);

        float bubbles = lace(place * 23.0 + vec2(noise(place * 6.0) * 1.5, drift * 2.0));
        float patches = smoothstep(0.35, 0.75, noise(place * 5.0 + vec2(drift, uTime * 0.2)));
        float edge = 1.0 - smoothstep(0.0, 0.03, depth);
        float trail = (1.0 - smoothstep(0.02, 0.05 + noise(place * 4.0 + drift) * 0.32, depth)) * bubbles;
        float foam = max(max(edge, trail), bubbles * patches * 0.55 * (1.0 - deep * 0.6));

        sand = mix(sand, vec3(0.98, 1.0, 1.0), clamp(foam, 0.0, 1.0) * 0.94);
    }

    // A plain photo, also a transparent one, has to stay exactly as it is.
    vec4 plain = uRevealed < 1.0 ? texture(uResult, uv) : texture(uPhoto, uv);

    outColor = mix(plain, vec4(clamp(sand, 0.0, 1.0), 1.0), uSand);
}
