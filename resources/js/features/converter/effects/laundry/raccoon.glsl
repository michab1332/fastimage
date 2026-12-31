const float FUR = 0.0;
const float HEAD = 1.0;
const float EYE = 2.0;
const float NOSE = 3.0;
const float MOUTH = 4.0;
const float PAW = 5.0;
const float TAIL = 6.0;
const float EAR = 7.0;

const vec3 INK = vec3(0.13, 0.1, 0.13);

/** x is the distance, y what lies there. */
vec2 scene(vec3 point) {
    float body = bone(point, uBody[0], uBody[1]);

    for (int index = 0; index < 4; index++) {
        body = blend(body, limb(point, index, 0.05), 0.04);
    }

    vec2 result = vec2(body, FUR);

    for (int index = 0; index < 4; index++) {
        vec3 radii = index < 2 ? vec3(0.062, 0.062, 0.055) : vec3(0.08, 0.05, 0.115);

        result = nearer(result, vec2(egg(point - uPaws[index] - vec3(0.0, 0.0, index < 2 ? 0.0 : 0.04), radii), PAW));
    }

    result = nearer(result, vec2(tail(point), TAIL));

    vec3 place = onHead(point);
    vec3 mirrored = vec3(abs(place.x), place.yz);
    float skull = blend(egg(place, vec3(0.205, 0.175, 0.175)), bone(mirrored, vec4(0.1, -0.06, 0.03, 0.1), vec4(0.225, -0.1, -0.02, 0.022)), 0.05);
    float snout = bone(place, vec4(0.0, -0.05, 0.12, 0.085), vec4(0.0, -0.065, 0.235, 0.045));

    result = nearer(result, vec2(blend(skull, snout, 0.04), HEAD));
    result = nearer(result, vec2(egg(mirrored - mix(vec3(0.135, 0.165, -0.02), vec3(0.2, 0.09, -0.05), uEars), vec3(0.066, 0.075, 0.035)), EAR));
    result = nearer(result, vec2(egg(mirrored - vec3(0.083, 0.03, 0.138), vec3(0.055, 0.06, 0.045)), EYE));
    result = nearer(result, vec2(egg(place - vec3(0.0, -0.045, 0.285), vec3(0.036, 0.027, 0.025)), NOSE));

    if (uMouth > 0.02) {
        result = nearer(result, vec2(egg(place - vec3(0.0, -0.118 - uMouth * 0.02, 0.18), vec3(0.055, 0.01 + uMouth * 0.05, 0.06)), MOUTH));
    }

    return result;
}

/** Flat colors; `ink` gets how much of a drawn line is there. */
vec3 paint(vec3 point, float part, inout float ink) {
    const vec3 GREY = vec3(0.6, 0.58, 0.6);
    const vec3 DARK = vec3(0.25, 0.22, 0.27);
    const vec3 PALE = vec3(0.95, 0.92, 0.88);

    if (part == NOSE) return vec3(0.12, 0.1, 0.13);
    if (part == MOUTH) return vec3(0.66, 0.2, 0.26);
    if (part == PAW) return DARK;

    if (part == TAIL) {
        vec3 root = uTail[0].xyz;
        float along = length(point - root);
        float whole = length(uTail[1].xyz - root) + length(uTail[2].xyz - uTail[1].xyz);

        return fract(along / whole * 3.4 + 0.3) > 0.55 || along > whole * 0.86 ? DARK : GREY * 1.12;
    }

    if (part == FUR) {
        vec3 middle = mix(uBody[0].xyz, uBody[1].xyz, 0.35);
        vec3 away = point - middle;

        return length(away.xy * vec2(1.15, 0.85)) < 0.15 && away.z > 0.08 ? PALE * vec3(0.93, 0.9, 0.87) : GREY;
    }

    vec3 place = onHead(point);
    float side = place.x < 0.0 ? -1.0 : 1.0;
    vec2 mirrored = vec2(abs(place.x), place.y);

    if (part == EAR) {
        vec3 middle = mix(vec3(0.135, 0.165, -0.02), vec3(0.2, 0.09, -0.05), uEars);

        return length(vec3(mirrored, 0.0).xy - middle.xy) < 0.045 && place.z > middle.z ? DARK : PALE;
    }

    if (part == EYE) {
        return paintEye(place.xy - vec2(side * 0.083, 0.03), 0.058, 1.0, vec3(1.0, 0.99, 0.95), DARK, ink);
    }

    if (place.z < 0.02) return GREY;

    // The mask of a thief, with pale brows and a pale snout.
    float mask = lineTo(mirrored, vec2(0.06, 0.035), vec2(0.2, -0.045)) - 0.068;
    float brows = lineTo(mirrored, vec2(0.055, 0.115), vec2(0.17, 0.07)) - 0.022;
    float snout = length((place.xy - vec2(0.0, -0.075)) * vec2(1.0, 1.1)) - 0.082;

    if (place.z > 0.17 && mirrored.x < 0.012 && place.y < -0.055 && place.y > -0.1) ink = 1.0;
    if (snout < 0.0) return PALE;
    if (mask < 0.0) return DARK;
    if (brows < 0.0) return PALE;

    return mirrored.x < 0.022 && place.y > 0.0 ? DARK : GREY;
}

bool isFlat(float part) {
    return part == EYE || part == MOUTH;
}

bool isShiny(float part) {
    return part == NOSE;
}
