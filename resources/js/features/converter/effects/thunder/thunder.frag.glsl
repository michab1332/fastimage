#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform sampler2D uEngraving;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec2 uSize; // size of the photo
uniform vec2 uImpact; // where the hammer stands on the photo, from 0 to 1
uniform float uPixelRatio;
uniform float uTime;
uniform float uStorm; // 0 for a plain photo, 1 for a slab in the storm
uniform float uFlash; // light of the large lightning
uniform float uCharge; // electricity under the slab
uniform float uShadow; // the hammer is on the slab
uniform float uReveal; // radius of the converted photo, in its longer sides

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // what is drawn, see `surfaces` in buildHammer.ts
in vec3 vPosition;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.5, -0.75, 0.75));
const vec3 STONE = vec3(0.42, 0.44, 0.5);
const vec3 ELECTRIC = vec3(0.35, 0.68, 1.0);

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

float cloud(vec2 point) {
    float sum = 0.0;
    float weight = 0.5;

    for (int octave = 0; octave < 5; octave++) {
        sum += noise(point) * weight;
        point = mat2(1.6, 1.2, -1.2, 1.6) * point + 7.0;
        weight *= 0.5;
    }

    return sum;
}

/** What polished metal reflects: a stormy sky with a bright gap in the clouds. */
vec3 surroundings(vec3 direction) {
    float up = -direction.y;
    vec3 sky = mix(vec3(0.05, 0.06, 0.09), vec3(0.46, 0.55, 0.7), smoothstep(-0.35, 0.9, up));

    sky += vec3(1.0, 0.96, 0.9) * smoothstep(0.55, 1.0, dot(direction, LIGHT)) * 0.75;
    sky += vec3(0.95) * smoothstep(0.1, 0.0, abs(up - 0.12)) * 0.28;
    sky += ELECTRIC * smoothstep(0.35, 1.0, direction.x) * 0.5;
    // The charged slab shines from below.
    sky += ELECTRIC * smoothstep(0.1, 0.9, -up) * uCharge * 0.8;

    return sky + vec3(0.7, 0.85, 1.0) * uFlash * smoothstep(-0.4, 0.8, up) * 0.9;
}

/** Tilts the normal as if the surface went up and down by `height` pixels. */
vec3 bump(vec3 normal, float height) {
    vec3 right = dFdx(vPosition);
    vec3 down = dFdy(vPosition);
    vec3 first = cross(down, normal);
    vec3 second = cross(normal, right);
    float size = dot(right, first);
    vec3 slope = sign(size) * (dFdx(height) * first + dFdy(height) * second);

    return normalize(abs(size) * normal - slope);
}

vec4 metal(vec3 normal, float isEngraved) {
    float side = floor(vUv.y);
    float across = fract(vUv.y);
    float relief = 0.0;
    float dirt = 0.0;

    if (isEngraved > 0.5 && mod(side, 2.0) < 0.5) {
        relief = texture(uEngraving, vec2(vUv.x, across)).r;
        dirt = (1.0 - relief) * smoothstep(0.2, 0.24, vUv.x) * smoothstep(0.8, 0.76, vUv.x);
    }

    float scratches = noise(vec2(vUv.x * 260.0, vUv.y * 14.0)) * 0.6 + cloud(vUv * vec2(26.0, 9.0)) * 0.9;
    vec3 bumped = bump(normal, relief * 2.6 + scratches * mix(0.1, 0.32, isEngraved));
    vec3 mirrored = reflect(vec3(0.0, 0.0, -1.0), bumped);
    float grazing = pow(1.0 - clamp(bumped.z, 0.0, 1.0), 3.0);
    vec3 color = surroundings(mirrored) * mix(vec3(0.72, 0.74, 0.78), vec3(1.0), grazing);

    color += 0.1 + max(dot(bumped, LIGHT), 0.0) * vec3(0.2, 0.21, 0.24);
    color *= 1.0 - dirt * 0.62;
    color += ELECTRIC * dirt * uCharge * (0.35 + 0.25 * sin(uTime * 2.4 + vUv.x * 9.0));

    return vec4(color, 1.0);
}

vec4 leather(vec3 normal) {
    // A strip wound around the handle.
    float turn = fract(vUv.x * 9.0 + vUv.y / 20.0);
    float edge = smoothstep(0.0, 0.16, turn) * smoothstep(1.0, 0.9, turn);
    float grain = cloud(vec2(vUv.x * 90.0, vUv.y * 2.4));
    vec3 bumped = bump(normal, edge * 1.6 + grain * 0.7);
    float light = 0.3 + max(dot(bumped, LIGHT), 0.0) * 0.95;
    float shine = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), bumped), LIGHT), 0.0), 14.0);

    vec3 color = mix(vec3(0.16, 0.08, 0.05), vec3(0.5, 0.29, 0.17), grain * 0.7 + 0.25) * light;
    color *= 0.45 + 0.55 * edge;

    return vec4(color + shine * 0.22 + ELECTRIC * uFlash * 0.16, 1.0);
}

vec4 sky(vec2 point) {
    vec2 place = (point - uStage * 0.5) / uStage.y;
    vec2 drift = vec2(uTime * 0.045, uTime * 0.015);
    float bend = cloud(place * 2.4 + drift);
    float thick = cloud(place * vec2(2.6, 4.2) + bend * 1.5 - drift * 1.4);
    vec3 color = mix(vec3(0.035, 0.045, 0.085), vec3(0.42, 0.49, 0.64), smoothstep(0.3, 0.72, thick));

    // Sheet lightning deep in the clouds, slow enough not to flicker.
    float glow = pow(0.5 + 0.5 * sin(uTime * 1.3), 6.0) * smoothstep(0.55, 0.0, length(place - vec2(0.25, -0.3)));
    color += vec3(0.4, 0.5, 0.85) * thick * (glow * 0.8 + uFlash * 1.2 * smoothstep(0.75, 0.0, length(place + vec2(0.0, 0.25))));

    vec2 oval = (point - uStage * 0.5) / (uStage * 0.5);
    float cover = 1.0 - smoothstep(0.66, 1.02, length(oval) + (thick - 0.5) * 0.35);
    cover *= smoothstep(0.0, 26.0, min(min(point.x, uStage.x - point.x), min(point.y, uStage.y - point.y)));

    return vec4(color, 1.0) * cover * uStorm * 0.97;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec3 normal = normalize(vNormal);
    // Lying flat it is lit exactly like the untouched photo.
    float light = clamp(1.0 + (dot(normal, vec3(-0.35, -0.45, 0.82)) - 0.82) * 0.75, 0.25, 1.25);
    vec4 color;

    if (vExtra < 1.5) {
        vec2 away = (vUv - uImpact) * uSize / max(uSize.x, uSize.y);
        float distance = length(away);
        bool isPhoto = vExtra < 0.5;

        if (isPhoto) {
            float edge = distance + (noise(vUv * 14.0) - 0.5) * 0.09;
            float isNew = smoothstep(uReveal, uReveal - 0.012, edge);

            color = mix(texture(uPhoto, vUv), texture(uResult, vUv), isNew);
            color += vec4(STONE, 1.0) * (1.0 - color.a) * uStorm;
            color.rgb *= light;
            color.rgb *= 1.0 - uShadow * 0.62 * smoothstep(0.3, 0.06, distance);

            float front = smoothstep(0.032, 0.0, abs(uReveal - edge)) * step(0.001, uReveal) * uStorm;
            color.rgb += ELECTRIC * front * 1.3 + front * front * 0.5;
        } else {
            float grain = cloud(vPosition.xy * 0.09 + vPosition.z * 0.05);
            float depth = (vExtra - 1.0) / 0.4;
            color = vec4(STONE * (0.2 + grain * 0.95) * light * (1.0 - depth * 0.35), 1.0) * uStorm;
            // Lit from below by what flows under the slab.
            color.rgb += ELECTRIC * uCharge * smoothstep(0.7, 0.0, distance) * (0.12 + depth * 1.5) * uStorm;
        }

        color.rgb += vec3(0.5, 0.65, 0.9) * uFlash * smoothstep(0.7, 0.0, distance) * 0.55 * color.a;
    } else if (vExtra < 2.5) {
        color = metal(normal, 1.0);
    } else if (vExtra < 3.5) {
        color = leather(normal);
    } else if (vExtra < 4.5) {
        color = sky(point);
    } else if (vExtra < 5.5) {
        vec2 away = (vUv - uImpact) * uSize / max(uSize.x, uSize.y);
        float flow = cloud(away * 9.0 + cloud(away * 7.0 - uTime * 0.5) * 2.0 + uTime * 0.25);
        float veins = 1.0 - abs(flow * 2.0 - 1.0);
        float strength = uCharge * smoothstep(0.62, 0.05, length(away));

        color = vec4(mix(ELECTRIC * 0.75, vec3(0.86, 0.96, 1.0), pow(veins, 7.0)), 1.0) * strength;
    } else if (vExtra < 6.5) {
        // Across it goes from -1 to 1; the strength stands in the other number.
        float across = abs(vUv.x);
        float glow = pow(1.0 - across, 2.6) * 0.62;
        float core = smoothstep(0.2, 0.07, across);

        color = vec4(mix(ELECTRIC, vec3(0.95, 0.99, 1.0), core), 1.0) * min(glow + core, 1.0) * vUv.y;
    } else {
        color = metal(normal, 0.0);
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
