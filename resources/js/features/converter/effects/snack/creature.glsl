uniform float uRise; // how high the body is above its feet
uniform float uSquash; // above 1 for a tall and thin body
uniform float uLean;
uniform float uYaw; // how far it turns to the right
uniform vec2 uLook;
uniform float uPupil;
uniform float uLid; // 0 open, 1 shut
uniform float uOpen; // how wide the mouth is
uniform float uSmile;
uniform vec2 uCheeks; // how full they are
uniform float uSway; // of the stalks and the horn
uniform vec3 uHands[2];
uniform vec3 uFeet[2];

const float SKIN = 0.0;
const float MOUTH = 1.0;
const float TOOTH = 2.0;
const float TONGUE = 3.0;
const float EYE = 4.0;
const float BALL = 5.0;
const float LIMB = 6.0;
const float FOOT = 7.0;

const vec3 INK = vec3(0.13, 0.06, 0.2);
const vec3 MIDDLE = vec3(0.0, 0.5, 0.25); // of the mouth

vec3 turned(vec3 point) {
    float c = cos(uYaw);
    float s = sin(uYaw);

    return vec3(point.x * c - point.z * s, point.y, point.x * s + point.z * c);
}

/** From the turned space to the one of the body. */
vec3 onBody(vec3 point) {
    float c = cos(uLean);
    float s = sin(uLean);
    vec2 leaned = mat2(c, s, -s, c) * point.xy;

    return vec3(leaned.x * sqrt(uSquash), (leaned.y - uRise) / uSquash, point.z * sqrt(uSquash));
}

vec3 eyeAt(float side) {
    return side < 0.0 ? vec3(-0.15 + uSway * 0.06, 0.94, 0.07) : vec3(0.135 + uSway * 0.08, 0.865, 0.08);
}

float eyeSize(float side) {
    return side < 0.0 ? 0.13 : 0.098;
}

float toEye(vec3 place, float side) {
    return length(place - eyeAt(side)) - eyeSize(side);
}

/** x is the distance, y what lies there. */
vec2 scene(vec3 point) {
    vec3 around = turned(point);
    vec3 place = onBody(around);
    float body = blend(egg(place - vec3(0.0, 0.33, 0.0), vec3(0.33, 0.28, 0.28)), egg(place - vec3(0.0, 0.56, 0.0), vec3(0.26, 0.24, 0.225)), 0.1);

    for (int cheek = 0; cheek < 2; cheek++) {
        float full = uCheeks[cheek];
        float at = cheek == 0 ? -1.0 : 1.0;

        body = blend(body, length(place - vec3(at * (0.16 + full * 0.1), 0.5, 0.12 + full * 0.03)) - 0.07 - full * 0.15, 0.05);
    }

    for (int eye = 0; eye < 2; eye++) {
        float at = eye == 0 ? -1.0 : 1.0;

        body = blend(body, bone(place, vec4(at * 0.09, 0.7, 0.02, 0.06), vec4(eyeAt(at), 0.045)), 0.05);
    }

    vec3 fromMouth = place - MIDDLE;
    fromMouth.y -= uSmile * fromMouth.x * fromMouth.x * 4.0;

    // Full cheeks push the lips to the front.
    float hole = egg(fromMouth, vec3(0.11 + 0.07 * uOpen, 0.012 + 0.13 * uOpen, 0.17 + 0.05 * max(uCheeks.x, uCheeks.y)));
    vec2 result = vec2(max(body, -hole), -hole > body - 0.004 ? MOUTH : SKIN);

    float lip = 0.012 + 0.13 * uOpen;

    result = nearer(result, vec2(egg(fromMouth - vec3(-0.055, lip * 0.86, -0.02), vec3(0.028, 0.04, 0.02) * min(uOpen * 4.0, 1.0) + 0.001), TOOTH));
    result = nearer(result, vec2(egg(fromMouth - vec3(0.03, lip * 0.92, -0.02), vec3(0.022, 0.028, 0.02) * min(uOpen * 4.0, 1.0) + 0.001), TOOTH));
    // One tooth sticks out even when the mouth is shut.
    result = nearer(result, vec2(egg(fromMouth - vec3(0.07, 0.022 - lip * 0.8, -0.012), vec3(0.024, 0.037, 0.02)), TOOTH));

    if (uOpen > 0.2) {
        result = nearer(result, vec2(egg(fromMouth - vec3(-0.01, -lip * 0.85, -0.08), vec3(0.09, 0.05, 0.09)), TONGUE));
    }

    result = nearer(result, vec2(min(toEye(place, -1.0), toEye(place, 1.0)), EYE));

    vec4 horn = vec4(0.015 + uSway * 0.05, 0.9, -0.04, 0.016);

    result = nearer(result, vec2(bone(place, vec4(0.0, 0.75, -0.02, 0.03), horn), SKIN));
    result = nearer(result, vec2(length(place - horn.xyz - vec3(uSway * 0.03, 0.03, 0.0)) - 0.04, BALL));

    for (int limb = 0; limb < 2; limb++) {
        float at = limb == 0 ? -1.0 : 1.0;
        vec3 hand = uHands[limb];
        vec3 shoulder = vec3(at * 0.27, 0.42 + uRise, 0.02);
        vec3 elbow = (shoulder + hand) * 0.5 + vec3(at * 0.09, -0.07, 0.0);
        float arm = blend(bone(around, vec4(shoulder, 0.05), vec4(elbow, 0.04)), bone(around, vec4(elbow, 0.04), vec4(hand, 0.045)), 0.03);
        vec3 palm = around - hand;

        arm = blend(arm, length(palm) - 0.062, 0.03);

        // Fingers matter only close to the hand.
        for (int finger = -1; finger < 2 && length(palm) < 0.22; finger++) {
            float bend = float(finger);

            arm = blend(arm, bone(palm, vec4(bend * 0.03, 0.03, 0.01, 0.028), vec4(bend * 0.062, 0.1 - abs(bend) * 0.015, 0.02, 0.026)), 0.012);
        }

        result = nearer(result, vec2(arm, LIMB));

        vec3 foot = uFeet[limb];
        float leg = bone(around, vec4(at * 0.13, 0.16 + uRise, 0.0, 0.07), vec4(foot + vec3(0.0, 0.06, -0.02), 0.05));

        result = nearer(result, vec2(leg, LIMB));
        result = nearer(result, vec2(egg(around - foot - vec3(0.0, 0.05, 0.06), vec3(0.115, 0.055, 0.15)), FOOT));
    }

    return result;
}

/** Flat colors; `ink` gets how much of a drawn line is there. */
vec3 paint(vec3 point, float part, inout float ink) {
    const vec3 VIOLET = vec3(0.56, 0.38, 0.9);
    const vec3 LILAC = vec3(0.83, 0.74, 0.98);

    if (part == TOOTH) return vec3(1.0, 0.97, 0.86);
    if (part == TONGUE) return vec3(1.0, 0.45, 0.55);
    if (part == BALL) return vec3(1.0, 0.78, 0.2);
    if (part == MOUTH) return vec3(0.36, 0.05, 0.2);

    vec3 around = turned(point);
    vec3 place = onBody(around);
    float side = place.x < 0.0 ? -1.0 : 1.0;

    if (part == EYE) {
        vec3 facing = normalize(place - eyeAt(toEye(place, -1.0) < toEye(place, 1.0) ? -1.0 : 1.0));
        vec3 looking = normalize(vec3(uLook * 0.8, 1.0));
        float angle = acos(clamp(dot(facing, looking), -1.0, 1.0));
        float lid = mix(1.1, -1.1, uLid);

        if (facing.y > lid) {
            ink = smoothstep(0.11, 0.07, facing.y - lid);

            return VIOLET * 0.92;
        }

        float pupil = 0.4 * uPupil;
        vec3 glint = normalize(looking + vec3(-0.16, 0.2, 0.0) * uPupil);

        ink = max(ink, smoothstep(pupil + 0.02, pupil - 0.02, angle));
        ink *= smoothstep(0.1, 0.14, length(facing - glint) / max(uPupil, 0.3));

        return angle < pupil + 0.17 ? vec3(0.35, 0.86, 0.62) : vec3(1.0, 0.99, 0.9);
    }

    if (part == FOOT) {
        for (int limb = 0; limb < 2; limb++) {
            vec3 away = around - uFeet[limb];

            if (length(away) < 0.24 && away.z > 0.08) {
                ink = max(ink, smoothstep(0.0075, 0.005, abs(abs(away.x) - 0.035)) * step(away.y, 0.07));
            }
        }

        return VIOLET * vec3(0.8, 0.72, 0.9);
    }

    if (part == LIMB) {
        return VIOLET * vec3(0.9, 0.85, 0.95);
    }

    float belly = length((place - vec3(0.0, 0.24, 0.25)) * vec3(0.95, 1.1, 0.5)) - 0.19;

    if (belly < 0.0) return LILAC;

    float spots = min(
        min(length(place - vec3(-0.27, 0.42, 0.14)) - 0.05, length(place - vec3(-0.22, 0.62, 0.12)) - 0.035),
        min(length(place - vec3(0.29, 0.3, 0.13)) - 0.055, length(place - vec3(0.13, 0.7, 0.14)) - 0.04)
    );
    vec3 color = spots < 0.0 ? VIOLET * vec3(0.72, 0.6, 0.88) : VIOLET;
    // The skin gets thin and pink on full cheeks.
    float full = side < 0.0 ? uCheeks.x : uCheeks.y;
    float cheek = length(place - vec3(side * (0.18 + full * 0.14), 0.5, 0.2 + full * 0.1));

    return mix(color, vec3(1.0, 0.55, 0.72), smoothstep(0.16, 0.05, cheek) * (0.35 + 0.45 * full));
}

bool isFlat(float part) {
    return part == EYE || part == MOUTH;
}

bool isShiny(float part) {
    return part == BALL;
}
