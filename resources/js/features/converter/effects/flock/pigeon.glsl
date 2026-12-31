uniform float uTint; // 0 grey, 1 brown, 2 white

const float PLUMAGE = 0.0;
const float HEAD = 1.0;
const float WING = 2.0;
const float EYE = 3.0;
const float BEAK = 4.0;
const float CERE = 5.0;
const float LEG = 6.0;
const float TAIL = 7.0;

const vec3 INK = vec3(0.11, 0.1, 0.16);

vec3 eyeAt(float side) {
    return vec3(side * 0.07, 0.03, 0.045);
}

/** The front paws of the animal are the tips of the wings, the hind ones the feet. */
vec2 scene(vec3 point) {
    float body = bone(point, uBody[0], uBody[1]);

    body = blend(body, bone(point, vec4(uBody[1].xyz, 0.13), vec4(uHead, 0.085)), 0.06);

    vec2 result = vec2(body, PLUMAGE);

    result = nearer(result, vec2(tail(point), TAIL));

    for (int wing = 0; wing < 2; wing++) {
        vec3 shoulder = mix(uBody[1].xyz, uKnees[wing], 0.5);
        float feathers = blend(
            bone(point, vec4(shoulder, 0.09), vec4(uKnees[wing], 0.105)),
            bone(point, vec4(uKnees[wing], 0.105), vec4(uPaws[wing], 0.035)),
            0.03
        );

        result = nearer(result, vec2(feathers, WING));

        vec3 foot = uPaws[wing + 2];
        vec3 hip = mix(uBody[0].xyz, uBody[1].xyz, 0.45);

        result = nearer(result, vec2(bone(point, vec4(hip.x + (foot.x - hip.x) * 0.4, hip.y - 0.1, foot.z, 0.024), vec4(foot + vec3(0.0, 0.02, 0.0), 0.017)), LEG));
        result = nearer(result, vec2(egg(point - foot - vec3(-0.03, 0.01, 0.01), vec3(0.07, 0.018, 0.045)), LEG));
    }

    vec3 place = onHead(point);

    result = nearer(result, vec2(egg(place, vec3(0.1, 0.105, 0.112)), HEAD));
    result = nearer(result, vec2(bone(place, vec4(0.0, -0.02, 0.1, 0.028), vec4(0.0, -0.045, 0.205, 0.009)), BEAK));
    result = nearer(result, vec2(egg(place - vec3(0.0, 0.004, 0.118), vec3(0.03, 0.02, 0.026)), CERE));
    result = nearer(result, vec2(min(length(place - eyeAt(-1.0)), length(place - eyeAt(1.0))) - 0.05, EYE));

    return result;
}

/** Flat colors; `ink` gets how much of a drawn line is there. */
vec3 paint(vec3 point, float part, inout float ink) {
    vec3 coat = uTint < 0.5 ? vec3(0.62, 0.67, 0.78) : uTint < 1.5 ? vec3(0.76, 0.58, 0.47) : vec3(0.95, 0.94, 0.95);
    vec3 dark = uTint < 1.5 ? coat * vec3(0.56, 0.56, 0.62) : vec3(0.62, 0.62, 0.72);

    if (part == LEG) return vec3(1.0, 0.45, 0.42);
    if (part == BEAK) return vec3(0.36, 0.33, 0.4);
    if (part == CERE) return vec3(0.98, 0.96, 0.94);

    if (part == EYE) {
        vec3 place = onHead(point);
        float side = place.x < 0.0 ? -1.0 : 1.0;
        vec3 facing = normalize(place - eyeAt(side));
        // Pigeons look to the sides, unless something really surprises them.
        vec3 looking = normalize(mix(vec3(side, 0.05, 0.35), vec3(side * 0.18, 0.05, 1.0), uLook.x));
        float angle = acos(clamp(dot(facing, looking), -1.0, 1.0));

        if (facing.y > mix(1.1, -1.1, uLid)) return dark;

        ink = max(ink, smoothstep(0.34 * uPupil, 0.34 * uPupil - 0.05, angle));

        return angle < 0.85 ? vec3(1.0, 0.56, 0.16) : vec3(1.0, 0.95, 0.88);
    }

    if (part == WING) {
        int wing = length(point - uKnees[0]) < length(point - uKnees[1]) ? 0 : 1;
        float along = dot(point - uKnees[wing], normalize(uPaws[wing] - uKnees[wing]));

        // Two bars across the wing and a dark tip.
        return (along > 0.0 && along < 0.035) || (along > 0.075 && along < 0.11) || along > 0.2 ? dark : coat * 1.06;
    }

    if (part == TAIL) {
        return length(point - uTail[2].xyz) < 0.09 ? dark : coat;
    }

    if (part == HEAD) return dark * 1.05;

    vec3 spine = uHead - uBody[1].xyz;
    float neck = dot(point - uBody[1].xyz, spine) / dot(spine, spine);

    if (neck > 0.38 + 0.05 * sin(point.x * 40.0)) {
        // It shimmers from green to purple.
        return neck > 0.68 ? vec3(0.22, 0.66, 0.52) : vec3(0.62, 0.36, 0.7);
    }

    return coat;
}

bool isFlat(float part) {
    return part == EYE;
}

bool isShiny(float part) {
    return false;
}
