#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uTime;
uniform float uShowsResult;
uniform float uBent; // 0 while the photo is flat
uniform float uRadius; // of the portal in CSS pixels
uniform vec3 uRipple; // where something crossed the portal and how long ago

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // what is drawn, see `surfaces` in PortalEffect.ts
in vec3 vPosition;

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.7, 0.7));
const vec3 DARK = vec3(0.01, 0.2, 0.05);
const vec3 GREEN = vec3(0.24, 0.8, 0.1);
const vec3 PALE = vec3(0.9, 1.0, 0.55);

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

float swirl(vec2 point) {
    return noise(point) * 0.55 + noise(point * 2.1 + 5.0) * 0.3 + noise(point * 4.3 + 9.0) * 0.15;
}

vec2 turn(vec2 point, float angle) {
    float c = cos(angle);
    float s = sin(angle);

    return vec2(point.x * c - point.y * s, point.x * s + point.y * c);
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

/** The edge of the portal keeps flowing. */
float edgeAt(vec2 place) {
    vec2 direction = normalize(place + 0.0001);

    return 0.93 + (noise(direction * 2.2 + uTime * 0.7) - 0.5) * 0.14 + (noise(direction * 6.0 - uTime * 0.9) - 0.5) * 0.06;
}

vec3 shine(vec3 normal, float sharpness) {
    float key = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), normal), LIGHT), 0.0), sharpness);

    return vec3(key);
}

vec4 gel(vec3 normal, vec2 place) {
    float distance = length(place);
    float edge = edgeAt(place);
    float inside = edge - distance;

    if (inside < 0.0) {
        discard;
    }

    // The nearer to the middle, the more it is wound up.
    vec2 wound = turn(place, 5.2 * pow(1.0 - min(distance, 1.0), 1.6) + uTime * 0.9);
    float warp = swirl(wound * 2.6 + uTime * 0.12);
    float thick = swirl(wound * vec2(3.4, 5.4) + warp * 2.6);
    float arms = 0.5 + 0.5 * sin(atan(wound.y, wound.x) * 3.0 + distance * 9.0 + thick * 5.0);
    float level = thick * 0.65 + arms * 0.35;

    // The rim is a thick ring of the same goo.
    float across = clamp(inside / 0.17, 0.0, 1.0);
    float ring = sqrt(max(1.0 - pow(across * 2.0 - 1.0, 2.0), 0.0));
    float away = length(place - uRipple.xy);
    float ripple = sin(away * 34.0 - uRipple.z * 17.0) * exp(-uRipple.z * 2.6) * smoothstep(uRipple.z * 1.4 + 0.05, uRipple.z * 1.4 - 0.25, away);

    float height = (level * 0.12 + ring * 0.1 + ripple * 0.028) * uRadius;
    vec3 bumped = bump(normal, height);
    float light = 0.45 + max(dot(bumped, LIGHT), 0.0) * 0.8;

    vec3 color = mix(DARK, GREEN, smoothstep(0.22, 0.62, level));
    color = mix(color, PALE, smoothstep(0.6, 0.88, level) * 0.9);
    color = mix(color, mix(GREEN, PALE, 0.25 + 0.4 * thick), ring * step(across, 0.999) * 0.75);
    // It leads somewhere bright.
    color = mix(color, vec3(0.97, 1.0, 0.8), smoothstep(0.34, 0.0, distance) * 0.85);
    color = color * mix(light, 1.0, smoothstep(0.3, 0.0, distance)) + shine(bumped, 28.0) * 0.55;

    return vec4(color, 1.0) * smoothstep(0.0, 0.012, inside);
}

/** How the photo looks where physics is different. */
vec3 otherDimension(float style, vec2 uv) {
    if (style < 0.5) {
        vec3 color = texture(uPhoto, uv).rgb;

        return 1.0 - color.gbr;
    }

    if (style < 1.5) {
        vec3 color = texture(uPhoto, (floor(uv * 11.0) + 0.5) / 11.0).rgb;
        vec2 within = abs(fract(uv * 11.0) - 0.5);

        return (floor(color * 4.0 + 0.5) / 4.0) * (0.72 + 0.28 * step(max(within.x, within.y), 0.42));
    }

    if (style < 2.5) {
        float heat = dot(texture(uPhoto, uv).rgb, vec3(0.3, 0.59, 0.11));

        return clamp(vec3(heat * 3.0 - 0.7, 1.0 - abs(heat * 3.0 - 1.9), 1.0 - abs(heat * 3.4 - 0.9)), 0.03, 1.0);
    }

    float grey = dot(texture(uPhoto, uv).rgb, vec3(0.3, 0.59, 0.11));
    vec2 dots = fract(turn(uv, 0.7) * 26.0) - 0.5;

    return mix(vec3(0.98, 0.25, 0.62), vec3(1.0, 0.93, 0.35), smoothstep(-0.06, 0.06, length(dots) - (1.0 - grey) * 0.62));
}

void main() {
    vec3 normal = normalize(vNormal);
    float rim = pow(1.0 - clamp(normal.z, 0.0, 1.0), 2.5);
    vec4 color;

    if (vExtra < 0.5) {
        vec3 folded = normalize(cross(dFdx(vPosition), dFdy(vPosition)));
        folded *= sign(folded.z + 0.0001);
        normal = normalize(mix(normal, folded, uBent));

        // Lying flat it is lit exactly like the untouched photo.
        float light = clamp(1.0 + (dot(normal, vec3(-0.35, -0.45, 0.82)) - 0.82) * 0.8, 0.3, 1.25);

        color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uShowsResult);
        color.rgb *= light;
        // What dives into the portal takes on its light.
        color.rgb += GREEN * uBent * (1.0 - clamp(normal.z, 0.0, 1.0)) * 0.55 * color.a;
    } else if (vExtra < 1.5) {
        color = gel(normal, vUv);
    } else if (vExtra < 2.5) {
        float outside = max(length(vUv) - edgeAt(vUv), 0.0);

        color = vec4(GREEN, 1.0) * pow(max(1.0 - outside / 0.42, 0.0), 2.5) * 0.5;
    } else if (vExtra < 3.5) {
        float light = 0.4 + max(dot(normal, LIGHT), 0.0) * 0.8;

        color = vec4(mix(GREEN, PALE, 0.25 + rim * 0.4) * light + shine(normal, 24.0) * 0.8, 1.0);
    } else if (vExtra < 4.5) {
        // Pupils look where the fraction tells them to.
        float glance = (vExtra - 4.25) * 4.0;
        vec3 look = normalize(vec3(glance * 0.5, 0.08, 1.0));
        float pupil = smoothstep(0.9, 0.915, dot(normal, look));
        float light = 0.62 + max(dot(normal, LIGHT), 0.0) * 0.45;

        color = vec4(mix(vec3(light), vec3(0.03), pupil) + shine(normal, 60.0), 1.0);
    } else {
        float light = 0.42 + max(dot(normal, LIGHT), 0.0) * 0.78;

        color = vec4(otherDimension(vExtra - 5.0, vUv) * light + GREEN * rim * 0.7 + shine(normal, 34.0) * 0.35, 1.0);
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
