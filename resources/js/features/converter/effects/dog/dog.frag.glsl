#version 300 es
precision highp float;

uniform vec2 uStage; // size of the canvas in CSS pixels
uniform float uPixelRatio;
uniform vec4 uBody[3]; // hips, chest and neck; w is the radius
uniform vec4 uLegs[12]; // three joints per leg, the paw is the last one
uniform vec4 uTail[3];
uniform vec4 uEars[6]; // three joints per ear
uniform vec3 uHead;
uniform vec3 uSide;
uniform vec3 uTop;
uniform vec3 uFront;
uniform float uJaw; // 0 closed, 1 wide open
uniform float uTongue;
uniform float uAnger;
uniform vec2 uLook;
uniform float uEyes; // 0 open, 1 squeezed shut, 2 happily closed

out vec4 outColor;

const float COAT = 0.0;
const float EAR = 1.0;
const float NOSE = 2.0;
const float MOUTH = 3.0;
const float TONGUE = 4.0;
const float COLLAR = 5.0;
const float TAG = 6.0;
const float EYE = 7.0;
const float HEAD = 8.0;
const float PAW = 9.0;

const vec3 INK = vec3(0.2, 0.1, 0.09);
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

vec3 onHead(vec3 point) {
    vec3 away = point - uHead;

    return vec3(dot(away, uSide), dot(away, uTop), dot(away, uFront));
}

vec2 nearer(vec2 a, vec2 b) {
    return a.x < b.x ? a : b;
}

/** x is the distance, y what lies there. */
vec2 scene(vec3 point) {
    vec2 result = vec2(blend(bone(point, uBody[0], uBody[1]), bone(point, uBody[1], uBody[2]), 0.05), COAT);

    for (int leg = 0; leg < 4; leg++) {
        vec4 top = uLegs[leg * 3];
        vec4 knee = uLegs[leg * 3 + 1];
        vec4 paw = uLegs[leg * 3 + 2];
        float limb = blend(bone(point, top, knee), bone(point, knee, paw), 0.03);

        result.x = blend(result.x, limb, 0.035);
        result = nearer(result, vec2(egg(point - paw.xyz - vec3(-0.035, -0.002, 0.03), vec3(0.092, 0.056, 0.08)), PAW));
    }

    result.x = min(result.x, blend(bone(point, uTail[0], uTail[1]), bone(point, uTail[1], uTail[2]), 0.03));

    vec3 neck = normalize(uBody[2].xyz - uBody[1].xyz);
    vec3 fromNeck = point - mix(uBody[1].xyz, uBody[2].xyz, 0.72);
    float up = dot(fromNeck, neck);
    float ring = length(vec2(length(fromNeck - neck * up) - 0.135, up)) - 0.026;

    result = nearer(result, vec2(ring, COLLAR));

    vec3 place = onHead(point);
    vec3 mirrored = vec3(abs(place.x), place.yz);
    float skull = blend(egg(place - vec3(0.0, 0.03, 0.0), vec3(0.245, 0.215, 0.205)), egg(place - vec3(0.0, -0.06, 0.05), vec3(0.215, 0.135, 0.18)), 0.05);
    float muzzle = egg(mirrored - vec3(0.045, -0.075, 0.2), vec3(0.092, 0.068, 0.115));
    float drop = 0.03 + uJaw * 0.075;
    float jaw = egg(place - vec3(0.0, -0.13 - drop, 0.14 - uJaw * 0.02), vec3(0.09, 0.036, 0.125));

    result = nearer(result, vec2(blend(blend(skull, muzzle, 0.03), jaw, 0.012), HEAD));
    result = nearer(result, vec2(egg(place - vec3(0.0, -0.12 - drop * 0.5, 0.15), vec3(0.082, 0.03 + drop * 0.62, 0.115)), MOUTH));
    result = nearer(result, vec2(egg(place - vec3(0.0, -0.032, 0.305), vec3(0.054, 0.039, 0.036)), NOSE));

    if (uTongue > 0.05) {
        float tongue = bone(
            place * vec3(0.8, 1.0, 1.0),
            vec4(0.0, -0.12 - drop, 0.2, 0.034),
            vec4(0.02, -0.13 - drop - 0.11 * uTongue, 0.285, 0.036)
        );

        result = nearer(result, vec2(tongue, TONGUE));
    }

    if (uEyes < 0.5) {
        result = nearer(result, vec2(egg(mirrored - vec3(0.088, 0.055, 0.158), vec3(0.078, 0.094, 0.055)), EYE));
    }

    for (int ear = 0; ear < 2; ear++) {
        float flap = blend(bone(point, uEars[ear * 3], uEars[ear * 3 + 1]), bone(point, uEars[ear * 3 + 1], uEars[ear * 3 + 2]), 0.04);

        result = nearer(result, vec2(flap, EAR));
    }

    vec3 tag = fromNeck - neck * -0.03 - normalize(uFront * vec3(1.0, 0.0, 1.0) + vec3(0.0, -0.35, 0.0)) * 0.16;

    return nearer(result, vec2(length(tag) - 0.036, TAG));
}

vec3 normalAt(vec3 point) {
    vec2 step = vec2(0.002, -0.002);

    return normalize(
        step.xyy * scene(point + step.xyy).x + step.yyx * scene(point + step.yyx).x +
        step.yxy * scene(point + step.yxy).x + step.xxx * scene(point + step.xxx).x
    );
}

float lineTo(vec2 point, vec2 from, vec2 to) {
    vec2 along = to - from;

    return length(point - from - along * clamp(dot(point - from, along) / dot(along, along), 0.0, 1.0));
}

/** Flat colors; `ink` gets how much of a drawn line is there. */
vec3 paint(vec3 point, float part, inout float ink) {
    const vec3 CREAM = vec3(1.0, 0.94, 0.84);
    const vec3 GINGER = vec3(0.96, 0.5, 0.2);

    if (part == NOSE) return vec3(0.13, 0.09, 0.17);
    if (part == TONGUE) return vec3(1.0, 0.42, 0.52);
    if (part == COLLAR) return vec3(0.08, 0.72, 0.85);
    if (part == TAG) return vec3(1.0, 0.86, 0.2);

    if (part == EAR) {
        return GINGER * vec3(0.86, 0.76, 0.72);
    }

    vec3 place = onHead(point);
    float side = place.x < 0.0 ? -1.0 : 1.0;

    if (part == MOUTH) {
        float x = place.x * 26.0;
        float tooth = abs(fract(x) - 0.5) * 0.055;

        return place.y > -0.142 + tooth ? vec3(1.0) : vec3(0.52, 0.07, 0.17);
    }

    if (part == EYE) {
        vec2 eye = place.xy - vec2(side * 0.088, 0.055);
        vec2 pupil = eye - uLook * vec2(0.036, 0.04) - vec2(-side * 0.012, 0.0);
        // Angry brows hang lower on the side of the nose.
        float lid = eye.y - 0.078 + uAnger * (0.036 - side * eye.x * 0.6);

        ink = max(ink, smoothstep(0.041, 0.037, length(pupil)));
        ink *= smoothstep(0.012, 0.016, length(pupil - vec2(-0.014, 0.017)));

        if (uAnger > 0.05 && lid > 0.0) {
            ink = smoothstep(0.013, 0.008, lid);

            return CREAM;
        }

        return vec3(1.0);
    }

    if (part == HEAD) {
        float patchEdge = length((place - vec3(0.13, 0.09, 0.1)) * vec3(1.0, 0.85, 0.6)) - 0.135 + noise(place.xy * 14.0) * 0.02;
        vec3 color = patchEdge < 0.0 ? GINGER : CREAM;
        vec2 eye = vec2(abs(place.x) - 0.09, place.y - 0.045);

        if (place.z > 0.0) {
            if (uEyes > 1.5) {
                // Two happy arches.
                float arch = abs(length(eye - vec2(0.0, -0.035)) - 0.062);

                ink = max(ink, smoothstep(0.013, 0.009, arch) * step(-0.02, eye.y));
            } else if (uEyes > 0.5) {
                float squeezed = min(
                    lineTo(eye, vec2(-0.05, 0.0), vec2(0.05, 0.055)),
                    lineTo(eye, vec2(-0.05, 0.0), vec2(0.05, -0.045))
                );

                ink = max(ink, smoothstep(0.015, 0.011, squeezed));
            }

            // Freckles and the line under the nose.
            vec2 cheek = vec2(abs(place.x) - 0.085, place.y + 0.075);

            ink = max(ink, smoothstep(0.0085, 0.006, min(length(cheek), min(length(cheek - vec2(-0.025, -0.022)), length(cheek - vec2(0.024, -0.02))))));
            ink = max(ink, smoothstep(0.008, 0.005, lineTo(place.xy, vec2(0.0, -0.05), vec2(0.0, -0.12))) * step(0.2, place.z));
        }

        return color;
    }

    if (part == PAW) {
        for (int leg = 0; leg < 4; leg++) {
            vec3 away = point - uLegs[leg * 3 + 2].xyz;

            if (length(away) < 0.16 && away.z > 0.0) {
                float toe = min(abs(away.x + 0.075), abs(away.x + 0.042));

                ink = max(ink, smoothstep(0.0075, 0.005, toe) * step(away.y, 0.012));
            }
        }

        return CREAM;
    }

    // A saddle on the back and the tip of the tail.
    vec3 fromBack = point - mix(uBody[0].xyz, uBody[1].xyz, 0.25) - vec3(0.0, 0.13, 0.0);
    float saddle = length(fromBack * vec3(0.8, 1.15, 0.7)) - 0.145 + noise(point.xy * 13.0 + 5.0) * 0.03;
    float tip = length(point - uTail[2].xyz) - 0.085;

    return min(saddle, tip) < 0.0 ? GINGER : CREAM;
}

/** Two soft tones, the way 3D cartoons are painted. */
vec3 shade(vec3 color, vec3 normal, float open) {
    float light = (dot(normal, LIGHT) * 0.5 + 0.5) * mix(0.6, 1.0, open);
    vec3 result = mix(color * vec3(0.74, 0.62, 0.7), color, smoothstep(0.4, 0.5, light));
    float rim = 1.0 - max(normal.z, 0.0);

    result *= 0.93 + 0.1 * light;
    result += vec3(0.16, 0.13, 0.08) * smoothstep(0.55, 0.85, rim) * smoothstep(0.1, 0.5, normal.y);

    return min(result, 1.0);
}

void main() {
    vec2 screen = gl_FragCoord.xy / uPixelRatio;
    vec2 point = (screen / uStage - vec2(0.5, 0.22)) * 2.0;
    float pixel = 2.0 / (uStage.y * uPixelRatio);
    const float width = 0.0075;

    if (abs(point.x) > 0.95 || point.y < -0.08) {
        outColor = vec4(0.0);
        return;
    }

    float depth = 0.95;
    float before = 10.0;
    float ink = 0.0;
    float nearest = 10.0;
    vec2 hit = vec2(10.0, 0.0);

    for (int step = 0; step < 70; step++) {
        hit = scene(vec3(point, depth));
        nearest = min(nearest, hit.x);

        // The ray only brushed something, so its outline runs here.
        if (hit.x > before && before < width) {
            ink = max(ink, smoothstep(width, width - pixel * 1.6, before));
        }

        if (hit.x < 0.0015 || depth < -0.95 || ink > 0.99) {
            break;
        }

        before = hit.x;
        depth -= hit.x * 0.8;
    }

    if (hit.x >= 0.004 || ink > 0.99) {
        outColor = vec4(INK, 1.0) * max(ink, smoothstep(width, width - pixel * 1.6, nearest));
        return;
    }

    vec3 place = vec3(point, depth);
    vec3 normal = normalAt(place);
    float drawn = 0.0;
    vec3 color = paint(place, hit.y, drawn);
    float open = smoothstep(0.0, 0.05, scene(place + normal * 0.06).x);
    float crease = smoothstep(0.55, 0.3, scene(place + normal * 0.022).x / 0.022);

    if (hit.y != EYE && hit.y != MOUTH) {
        color = shade(color, normal, open);
    }

    if (hit.y == NOSE) {
        color += 0.75 * smoothstep(0.95, 0.975, dot(normal, normalize(LIGHT + vec3(0.0, 0.0, 1.0))));
    }

    outColor = vec4(mix(color, INK, max(max(drawn, ink), crease)), 1.0);
}
