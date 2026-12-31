const float FUR = 0.0;
const float HEAD = 1.0;
const float EYE = 2.0;
const float NOSE = 3.0;
const float MOUTH = 4.0;
const float PAW = 5.0;
const float TAIL = 6.0;
const float EAR = 7.0;

const vec3 INK = vec3(0.1, 0.09, 0.17);

/** x is the distance, y what lies there. */
vec2 scene(vec3 point) {
    float body = bone(point, uBody[0], uBody[1]);

    for (int index = 0; index < 4; index++) {
        body = blend(body, limb(point, index, 0.056), 0.05);
    }

    vec2 result = vec2(body, FUR);

    for (int index = 0; index < 4; index++) {
        result = nearer(result, vec2(egg(point - uPaws[index] - vec3(0.0, 0.0, 0.02), vec3(0.078, 0.06, 0.085)), PAW));
    }

    result = nearer(result, vec2(tail(point), TAIL));

    vec3 place = onHead(point);
    vec3 mirrored = vec3(abs(place.x), place.yz);
    float skull = blend(egg(place, vec3(0.225, 0.18, 0.185)), egg(mirrored - vec3(0.12, -0.075, 0.04), vec3(0.115, 0.09, 0.12)), 0.05);
    float muzzle = egg(mirrored - vec3(0.036, -0.075, 0.165), vec3(0.056, 0.044, 0.05));
    vec3 earRoot = vec3(0.125, 0.1, -0.01);
    vec3 earTip = mix(vec3(0.165, 0.285, -0.01), vec3(0.3, 0.13, -0.06), uEars);
    float ears = bone(mirrored * vec3(1.0, 1.0, 1.35), vec4(earRoot, 0.075), vec4(earTip, 0.012));

    result = nearer(result, vec2(blend(blend(skull, ears, 0.025), muzzle, 0.015), HEAD));
    result = nearer(result, vec2(egg(mirrored - vec3(0.092, 0.03, 0.142), vec3(0.066, 0.07, 0.05)), EYE));
    result = nearer(result, vec2(egg(place - vec3(0.0, -0.04, 0.208), vec3(0.026, 0.018, 0.018)), NOSE));

    if (uMouth > 0.02) {
        result = nearer(result, vec2(egg(place - vec3(0.0, -0.112 - uMouth * 0.03, 0.16), vec3(0.05, 0.012 + uMouth * 0.045, 0.05)), MOUTH));
    }

    return result;
}

/** Flat colors; `ink` gets how much of a drawn line is there. */
vec3 paint(vec3 point, float part, inout float ink) {
    const vec3 SMOKE = vec3(0.47, 0.52, 0.68);
    const vec3 WHITE = vec3(0.98, 0.96, 0.95);

    if (part == NOSE) return vec3(1.0, 0.55, 0.62);
    if (part == MOUTH) return vec3(0.6, 0.15, 0.25);

    vec3 dark = SMOKE * vec3(0.62, 0.62, 0.7);

    if (part == PAW) {
        for (int index = 0; index < 4; index++) {
            vec3 away = point - uPaws[index];

            // A paw in the air shows its pads.
            if (length(away) < 0.13 && uPaws[index].y > 0.28 && index > 1) {
                float pads = length((away.xy - vec2(0.0, -0.012)) * vec2(0.8, 1.0)) - 0.02;

                for (int toe = -1; toe < 2; toe++) {
                    pads = min(pads, length(away.xy - vec2(float(toe) * 0.032, 0.026 - abs(float(toe)) * 0.008)) - 0.011);
                }

                return pads < 0.0 ? vec3(1.0, 0.55, 0.64) : WHITE;
            }

            if (length(away) < 0.13 && away.z > 0.03) {
                ink = max(ink, smoothstep(0.0065, 0.004, abs(abs(away.x) - 0.024)) * step(away.y, 0.0));
            }
        }

        return WHITE;
    }

    if (part == TAIL) {
        float along = length(point - uTail[0].xyz);

        return sin(along * 34.0) > 0.35 ? dark : SMOKE;
    }

    if (part == FUR) {
        vec3 spine = uBody[1].xyz - uBody[0].xyz;
        vec3 away = point - uBody[0].xyz;
        float along = dot(away, spine) / max(length(spine), 0.01);
        // The belly is on the side of the viewer or below.
        float back = away.y - away.z * 0.9;
        float stripe = sin(along * 30.0 + noise(point.xy * 9.0) * 1.6);

        if (dot(spine, vec3(0.0, 1.0, 0.0)) > 0.12 && length((point - mix(uBody[0].xyz, uBody[1].xyz, 0.55)).xy * vec2(1.25, 0.9)) < 0.15 && point.z > uBody[1].z) {
            return WHITE;
        }

        return stripe > 0.45 && back > 0.0 ? dark : SMOKE;
    }

    vec3 place = onHead(point);
    float side = place.x < 0.0 ? -1.0 : 1.0;
    vec2 mirrored = vec2(abs(place.x), place.y);

    if (part == EYE) {
        return paintEye(place.xy - vec2(side * 0.092, 0.03), 0.068, 0.6, vec3(1.0, 0.86, 0.3), SMOKE * 0.9, ink);
    }

    if (place.z > 0.0) {
        // Three stripes on the forehead, whiskers and the mouth.
        float stripes = min(lineTo(place.xy, vec2(0.0, 0.1), vec2(0.0, 0.2)), lineTo(mirrored, vec2(0.045, 0.115), vec2(0.055, 0.2)));

        if (stripes < 0.012) return dark;

        ink = max(ink, smoothstep(0.0055, 0.003, min(
            lineTo(mirrored, vec2(0.13, -0.06), vec2(0.23, -0.04)),
            lineTo(mirrored, vec2(0.13, -0.085), vec2(0.225, -0.095))
        )));
        ink = max(ink, smoothstep(0.0065, 0.004, lineTo(place.xy, vec2(0.0, -0.05), vec2(0.0, -0.08))));

        vec3 inEar = vec3(abs(place.x) - 0.147, place.y - 0.18, 0.0);

        if (uEars < 0.5 && abs(inEar.x - inEar.y * 0.2) < 0.032 - inEar.y * 0.35 && inEar.y > -0.02 && inEar.y < 0.07) {
            return vec3(1.0, 0.68, 0.74);
        }
    }

    float white = min(length((mirrored - vec2(0.04, -0.09)) * vec2(1.0, 1.15)) - 0.085, lineTo(place.xy, vec2(0.0, -0.05), vec2(0.0, 0.05)) - 0.018);

    return white < 0.0 && place.z > 0.0 ? WHITE : SMOKE;
}

bool isFlat(float part) {
    return part == EYE || part == MOUTH;
}

bool isShiny(float part) {
    return part == NOSE;
}
