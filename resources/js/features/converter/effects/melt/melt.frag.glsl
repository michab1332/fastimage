#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform vec4 uRect; // place of the photo: left, top, width, height
uniform float uConverted; // 1 once the metal cools into the new photo
uniform float uHeat; // 0 for a cold photo, 1 when all of it is liquid
uniform float uMelt; // 0 for a full photo, 1 for a pool
uniform float uUneven; // how much some parts melt sooner than others
uniform float uPool; // height of the pool in CSS pixels
uniform float uWaves; // height of the waves in CSS pixels
uniform float uFire; // height of the flames in CSS pixels
uniform float uBlast; // from 0 to 1 while the ball of fire spreads
uniform float uTime;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.75, 0.6));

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

float clouds(vec2 point) {
    return noise(point) * 0.5 + noise(point * 2.1 + 3.7) * 0.27 + noise(point * 4.3 + 9.1) * 0.15 + noise(point * 8.7) * 0.08;
}

vec2 slopeAt(vec2 cell) {
    float angle = hash(cell) * 6.2831853;

    return vec2(cos(angle), sin(angle));
}

/** Smooth hills and valleys from about -1 to 1, without the grid that `noise` shows. */
float hills(vec2 point) {
    vec2 cell = floor(point);
    vec2 within = fract(point);
    vec2 blend = within * within * within * (within * (within * 6.0 - 15.0) + 10.0);

    return 1.5 * mix(
        mix(dot(slopeAt(cell), within), dot(slopeAt(cell + vec2(1, 0)), within - vec2(1, 0)), blend.x),
        mix(dot(slopeAt(cell + vec2(0, 1)), within - vec2(0, 1)), dot(slopeAt(cell + vec2(1, 1)), within - vec2(1, 1)), blend.x),
        blend.y
    );
}

/** The surface of a thick liquid that slowly runs down. */
float liquidAt(vec2 point) {
    vec2 place = point * vec2(0.017, 0.0095) - vec2(0.0, uTime * 0.42);
    vec2 bend = vec2(hills(place * 0.8 + 4.0), hills(place * 0.8 + 11.0 - uTime * 0.1));

    return hills(place + bend * 0.9) * 0.75 + hills(place * 2.3 + bend * 1.3 + 7.0) * 0.25;
}

/** From dark red to white. */
vec3 glowOf(float heat) {
    vec3 color = mix(vec3(0.05, 0.015, 0.015), vec3(0.62, 0.07, 0.02), smoothstep(0.0, 0.35, heat));

    color = mix(color, vec3(1.0, 0.36, 0.04), smoothstep(0.3, 0.6, heat));
    color = mix(color, vec3(1.0, 0.78, 0.25), smoothstep(0.58, 0.85, heat));

    return mix(color, vec3(1.0, 0.97, 0.86), smoothstep(0.85, 1.1, heat));
}

/** The upper edge of the metal above a given x. */
float topAt(float x) {
    float u = (x - uRect.x) / uRect.z;
    float later = (noise(vec2(u * 4.0, 2.0)) * 0.7 + noise(vec2(u * 11.0, 7.0)) * 0.3) * uUneven;
    float melted = clamp(uMelt * (1.0 + uUneven) - later, 0.0, 1.0);
    float waves = sin(x * 0.021 + uTime * 5.2) * 0.6 + sin(x * 0.047 - uTime * 7.3) * 0.4;
    // Bubbles lift the surface before they burst.
    float bubble = pow(noise(vec2(x * 0.03, floor(uTime * 2.5) * 5.0)), 4.0) * sin(fract(uTime * 2.5) * 3.14159);

    return uRect.y + (uRect.w - uPool) * melted * melted * (3.0 - 2.0 * melted) + waves * uWaves - bubble * min(uWaves, 4.0) * 5.0;
}

/** How deep inside the metal a point lies; negative outside. */
float insideAt(vec2 point) {
    float top = topAt(point.x);
    float slope = (topAt(point.x + 2.0) - top) * 0.5;
    float spread = uMelt * 9.0;
    float across = min(point.x - uRect.x + spread, uRect.x + uRect.z + spread - point.x);

    return min((point.y - top) / sqrt(1.0 + slope * slope), across);
}

/** Thickness of the liquid: round at the edges, with streams that run down. */
float thicknessAt(vec2 point, float inside) {
    float radius = min(uPool * 0.6, 20.0);
    float t = clamp(inside / radius, 0.0, 1.0);

    return sqrt(1.0 - (1.0 - t) * (1.0 - t)) * radius + liquidAt(point) * 22.0 * t * t * (3.0 - 2.0 * t);
}

vec4 metal(vec2 point) {
    float inside = insideAt(point);
    float bottom = uRect.y + uRect.w;
    float cover = clamp(inside * uPixelRatio + 0.5, 0.0, 1.0) * clamp((bottom - point.y) * uPixelRatio + 0.5, 0.0, 1.0);

    if (cover == 0.0) {
        return vec4(0.0);
    }

    float top = topAt(point.x);
    vec2 place = clamp(vec2((point.x - uRect.x) / uRect.z, (point.y - top) / max(bottom - top, 1.0)), 0.0, 1.0);
    vec4 color = mix(texture(uPhoto, place), texture(uResult, place), uConverted);
    float shape = clouds(point * 0.03 + uConverted * 5.0);
    float distance = length((place - 0.5) * vec2(1.0, 0.9));
    float heat = clamp(uHeat * 1.95 - distance * 0.75 - shape * 0.55, 0.0, 1.0);

    if (heat <= 0.0) {
        return color * cover;
    }

    // Before it melts, the picture darkens and starts to glow.
    float scorched = smoothstep(0.0, 0.45, heat);
    float liquid = smoothstep(0.42, 0.72, heat);

    color.rgb *= 1.0 - scorched * 0.75;
    color.rgb += glowOf(heat * 0.95) * scorched * scorched * color.a;

    vec2 step = vec2(1.5, 0.0);
    float thickness = thicknessAt(point, inside);
    vec3 normal = normalize(vec3(
        thickness - thicknessAt(point + step.xy, insideAt(point + step.xy)),
        thickness - thicknessAt(point + step.yx, insideAt(point + step.yx)),
        1.7
    ));
    float level = liquidAt(point);
    // Thin places are the hottest; a dark skin swims on the thick ones.
    float temperature = 0.65 - level * 0.4 + (normal.z - 0.85) * 0.5;
    float skin = smoothstep(0.3, 0.55, level + (clouds(point * 0.05) - 0.5) * 0.5) * (0.25 + 0.5 * uMelt);
    float shine = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), normal), LIGHT), 0.0), 22.0);
    vec3 molten = glowOf(temperature - skin * 0.5) * (0.84 + 0.26 * max(dot(normal, LIGHT), 0.0)) + shine * vec3(0.85, 0.7, 0.5);

    color = mix(color, vec4(molten, 1.0), liquid);

    return color * cover;
}

vec4 flames(vec2 point) {
    float above = topAt(clamp(point.x, uRect.x, uRect.x + uRect.z)) - point.y;
    float side = max(max(uRect.x - point.x, point.x - uRect.x - uRect.z), 0.0);
    float height = above / max(uFire, 1.0) + side * 0.03;
    bool isBlasting = uBlast > 0.0 && uBlast < 1.0;

    if (!isBlasting && (height > 1.4 || above < -uFire * 0.35)) {
        return vec4(0.0);
    }

    float turbulence = clouds(vec2(point.x * 0.022, point.y * 0.013 + uTime * 2.3));
    float strength = smoothstep(0.0, 0.42, turbulence - 0.22 - height * 0.6) * smoothstep(-uFire * 0.35, 0.0, above) * step(1.0, uFire);
    vec2 fromMiddle = point - uRect.xy - uRect.zw * 0.5;
    float reach = min(uStage.x, uStage.y) * 0.62;
    float grown = 1.0 - pow(1.0 - uBlast, 3.0);
    float ball = length(fromMiddle) / (reach * (0.12 + grown * 0.88));
    float swirl = clouds(fromMiddle * 0.02 - normalize(fromMiddle + 0.01) * uTime * 2.6);
    float burst = smoothstep(0.1, 0.55, 1.0 - ball + (swirl - 0.5) * 1.3) * smoothstep(0.0, 0.08, uBlast) * smoothstep(1.0, 0.45, uBlast);

    strength = max(strength, burst);

    vec3 color = mix(vec3(0.75, 0.12, 0.02), vec3(1.0, 0.5, 0.08), smoothstep(0.1, 0.65, strength));

    color = mix(color, vec3(1.0, 0.9, 0.55), smoothstep(0.7, 1.1, strength));

    return vec4(color, 0.75) * strength;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;

    vec4 color = metal(point);

    if (uFire > 0.0 || uBlast > 0.0) {
        vec4 fire = flames(point);

        color = color * (1.0 - fire.a) + fire;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
