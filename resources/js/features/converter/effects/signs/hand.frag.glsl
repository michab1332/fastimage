#version 300 es
precision highp float;

uniform vec2 uStage; // size of the canvas in CSS pixels
uniform float uPixelRatio;
uniform vec4 uJoints[20]; // four per finger, from the knuckle to the tip; w is the radius
uniform vec3 uGlow; // color of the sign the hand holds
uniform float uPower; // how brightly it shines

out vec4 outColor;

const vec3 EYE = vec3(0.0, -0.05, 3.2);
const vec3 WRIST = vec3(0.0, -0.36, 0.0);
const vec3 MOON = normalize(vec3(-0.62, 0.55, 0.62));

const float SKIN = 0.0;
const float GLOVE = 1.0;
const float STEEL = 2.0;
const float CUFF = 3.0;
const float STRAP = 4.0;

float hash(vec3 point) {
    point = fract(point * 0.3183099 + 0.1);
    point *= 17.0;

    return fract(point.x * point.y * point.z * (point.x + point.y + point.z));
}

float noise(vec3 point) {
    vec3 cell = floor(point);
    vec3 within = fract(point);
    within = within * within * (3.0 - 2.0 * within);

    return mix(
        mix(
            mix(hash(cell), hash(cell + vec3(1, 0, 0)), within.x),
            mix(hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)), within.x),
            within.y
        ),
        mix(
            mix(hash(cell + vec3(0, 0, 1)), hash(cell + vec3(1, 0, 1)), within.x),
            mix(hash(cell + vec3(0, 1, 1)), hash(cell + vec3(1, 1, 1)), within.x),
            within.y
        ),
        within.z
    );
}

float blend(float a, float b, float softness) {
    float mixed = clamp(0.5 + 0.5 * (b - a) / softness, 0.0, 1.0);

    return mix(b, a, mixed) - softness * mixed * (1.0 - mixed);
}

/** Distance to a round bone that is a little thinner in the middle. */
float bone(vec3 point, vec4 from, vec4 to, float waist) {
    vec3 along = to.xyz - from.xyz;
    float t = clamp(dot(point - from.xyz, along) / dot(along, along), 0.0, 1.0);
    float radius = mix(from.w, to.w, t) * (1.0 - waist * sin(t * 3.14159));

    return length(point - from.xyz - along * t) - radius;
}

/** Where the leather of a finger ends, as a part of its first bone. */
float cutOf(int finger) {
    return finger == 0 ? 0.42 : 0.6;
}

/** Leather patch on the back of the hand; negative inside. */
float patchAt(vec2 point) {
    float t = clamp((point.y + 0.27) / 0.29, 0.0, 1.0);
    float side = abs(point.x - 0.006) - mix(0.092, 0.17, t);
    float end = abs(point.y + 0.125) - 0.145;

    return max(side, end) + 0.02 * smoothstep(0.03, 0.0, abs(side - end)) * step(-0.03, max(side, end));
}

float buckleAt(vec3 point) {
    vec2 place = abs(point.xy - vec2(0.035, -0.335));
    float frame = abs(max(place.x - 0.03, place.y - 0.03)) - 0.0055;
    float pin = max(abs(point.y + 0.335) - 0.004, abs(point.x - 0.045) - 0.026);

    return max(min(frame, pin), abs(point.z - 0.103) - 0.008);
}

/** x is the distance, y the material. */
vec2 scene(vec3 point) {
    float glove = blend(
        bone(point, vec4(-0.062, -0.4, 0.0, 0.08), vec4(-0.075, -0.2, 0.0, 0.074), 0.0),
        bone(point, vec4(0.062, -0.4, 0.0, 0.08), vec4(0.078, -0.2, 0.0, 0.078), 0.0),
        0.05
    );
    float skin = 10.0;
    float steel = 10.0;
    float sleeves = 10.0;

    for (int finger = 0; finger < 5; finger++) {
        vec4 a = uJoints[finger * 4];
        vec4 b = uJoints[finger * 4 + 1];
        vec4 c = uJoints[finger * 4 + 2];
        vec4 d = uJoints[finger * 4 + 3];
        float first = bone(point, a, b, 0.05);
        float shape = blend(first, bone(point, b, c, 0.08), 0.01);

        shape = blend(shape, bone(point, c, d, 0.02), 0.008);
        skin = min(skin, shape);

        // The leather sleeve ends with a thick hem.
        vec3 along = normalize(b.xyz - a.xyz);
        float past = dot(point - mix(a.xyz, b.xyz, cutOf(finger)), along);
        float hem = 0.0035 * smoothstep(0.014, 0.008, abs(past + 0.009));

        sleeves = min(sleeves, max(first - 0.0075 - hem, past));

        vec4 root = finger == 0 ? vec4(0.075, -0.29, -0.006, 0.082) : vec4(a.x * 0.5, -0.27, 0.0, 0.068);
        vec4 end = vec4(a.xyz, a.w * (finger == 0 ? 1.12 : 1.2));

        glove = blend(glove, bone(point, root, end, 0.0), 0.045);

        if (finger > 0 && point.z > 0.0) {
            vec3 cap = (point - a.xyz - vec3(0.0, 0.006, a.w * 1.02)) / vec3(a.w * 0.8, a.w * 0.9, 0.016);

            steel = min(steel, (length(cap) - 1.0) * 0.016);
        }

        if (finger > 0) {
            if (finger < 4) {
                vec4 next = uJoints[finger * 4 + 4];
                vec4 nextEnd = uJoints[finger * 4 + 5];

                // Skin between the fingers.
                glove = blend(glove, bone(
                    point,
                    vec4(mix(a.xyz, b.xyz, 0.12) - vec3(0.0, 0.0, 0.012), 0.024),
                    vec4(mix(next.xyz, nextEnd.xyz, 0.12) - vec3(0.0, 0.0, 0.012), 0.024),
                    0.0
                ), 0.035);
            }
        } else {
            // The fold between the thumb and the palm.
            glove = blend(glove, bone(point, vec4(mix(a.xyz, b.xyz, 0.1), 0.026), vec4(0.15, -0.02, -0.012, 0.036), 0.0), 0.06);
        }
    }

    glove = blend(glove, sleeves, 0.014);

    if (point.z > 0.0) {
        glove -= 0.007 * smoothstep(0.003, -0.003, patchAt(point.xy));
    }

    float strap = max(glove - 0.011, abs(point.y + 0.335) - 0.024);
    float down = -point.y - 0.385;
    vec3 fromArm = point - vec3(-0.22 * max(down, 0.0), 0.0, 0.1 * max(down, 0.0));
    float arm = length(fromArm.xz * vec2(1.0, 1.3)) - 0.172 - max(down, 0.0) * 0.2;
    float cuff = max(abs(arm) - 0.008 - 0.007 * smoothstep(0.02, 0.012, abs(down - 0.014)), -down) * 0.75;

    vec2 nearest = vec2(skin, SKIN);

    if (glove < nearest.x) nearest = vec2(glove, GLOVE);
    if (strap < nearest.x) nearest = vec2(strap, STRAP);
    if (cuff < nearest.x) nearest = vec2(cuff, CUFF);

    steel = min(steel, buckleAt(point));

    if (steel < nearest.x) nearest = vec2(steel, STEEL);

    return nearest;
}

struct Surface {
    vec3 color;
    float roughness;
    float height; // of the relief, in the units of the scene
};

/** Dashes of a thread along a line. */
float stitches(float across, float along) {
    float dash = smoothstep(0.5, 0.38, abs(fract(along * 52.0) - 0.5) * 1.35);

    return smoothstep(0.0032, 0.0014, abs(across)) * dash;
}

Surface leather(vec3 point, vec3 tint) {
    // Bent and turned, or the creases would follow the grid of the noise.
    vec3 bent = point + (vec3(noise(point * 31.0), noise(point * 31.0 + 7.0), noise(point * 31.0 + 13.0)) - 0.5) * 0.035;

    bent = vec3(bent.x * 0.8 + bent.y * 0.6, bent.y * 0.8 - bent.x * 0.6, bent.z);

    float cells = abs(noise(bent * 105.0) * 2.0 - 1.0);
    float grain = noise(point * 210.0);
    float folds = abs(noise(bent * vec3(17.0, 26.0, 17.0)) * 2.0 - 1.0);
    float worn = smoothstep(0.55, 0.85, noise(point * 13.0 + 3.0) * 0.7 + noise(point * 60.0) * 0.3);
    vec3 color = tint * (0.65 + 0.5 * noise(point * 24.0)) * (0.7 + 0.3 * smoothstep(0.0, 0.3, cells));

    color = mix(color, tint * 2.6 + 0.012, worn * 0.55);

    return Surface(
        color,
        mix(0.42, 0.66, worn) + grain * 0.1,
        smoothstep(0.0, 0.35, cells) * 0.0011 + grain * 0.0004 + smoothstep(0.0, 0.25, folds) * 0.0014
    );
}

Surface glove(vec3 point) {
    float patchEdge = patchAt(point.xy);
    bool isPatch = patchEdge < 0.0 && point.z > 0.0;
    Surface surface = leather(point, isPatch ? vec3(0.062, 0.03, 0.016) : vec3(0.03, 0.019, 0.014));

    if (point.z > 0.0) {
        float thread = stitches(patchEdge + 0.011, point.y + point.x * 0.9);

        // The patch presses on the leather under it.
        surface.color *= 1.0 - 0.6 * smoothstep(0.012, 0.0, patchEdge) * step(0.0, patchEdge);
        surface.color = mix(surface.color, vec3(0.2, 0.13, 0.07), thread);
        surface.height += thread * 0.002 - 0.0016 * smoothstep(0.005, 0.0, abs(patchEdge + 0.011));

        // Three seams run to the gaps between the fingers.
        for (int seam = 1; seam < 4; seam++) {
            float x = (uJoints[seam * 4].x + uJoints[seam * 4 + 4].x) * 0.5;
            float across = point.x - x * mix(0.62, 1.0, clamp((point.y + 0.27) / 0.33, 0.0, 1.0));
            float inside = isPatch ? smoothstep(-0.018, -0.026, patchEdge) : 0.0;

            surface.height -= 0.0024 * smoothstep(0.006, 0.0, abs(across)) * inside;
            surface.color *= 1.0 - 0.55 * smoothstep(0.004, 0.0, abs(across)) * inside;
        }
    }

    for (int finger = 0; finger < 5; finger++) {
        vec4 a = uJoints[finger * 4];
        vec4 b = uJoints[finger * 4 + 1];
        vec3 along = normalize(b.xyz - a.xyz);
        vec3 cut = mix(a.xyz, b.xyz, cutOf(finger));
        vec3 away = point - cut;
        float past = dot(away, along);

        if (length(away) < 0.075 && past > -0.05) {
            float around = atan(dot(away, vec3(along.y, -along.x, 0.0)), away.z);
            float thread = stitches(past + 0.021, around * 0.055);

            surface.color = mix(surface.color, vec3(0.2, 0.13, 0.07), thread);
            surface.height += thread * 0.0018;
        }
    }

    return surface;
}

Surface skin(vec3 point) {
    vec3 color = vec3(0.35, 0.165, 0.1);
    float pores = noise(point * 230.0);
    float lines = abs(noise(point * vec3(95.0, 62.0, 95.0)) * 2.0 - 1.0);
    float height = pores * 0.00035 + smoothstep(0.0, 0.4, lines) * 0.0006;
    float roughness = 0.5 + pores * 0.12;
    float best = 10.0;
    int finger = 0;

    for (int index = 0; index < 5; index++) {
        float distance = min(
            bone(point, uJoints[index * 4], uJoints[index * 4 + 1], 0.0),
            min(
                bone(point, uJoints[index * 4 + 1], uJoints[index * 4 + 2], 0.0),
                bone(point, uJoints[index * 4 + 2], uJoints[index * 4 + 3], 0.0)
            )
        );

        if (distance < best) {
            best = distance;
            finger = index;
        }
    }

    vec4 a = uJoints[finger * 4];
    vec4 b = uJoints[finger * 4 + 1];
    vec4 c = uJoints[finger * 4 + 2];
    vec4 d = uJoints[finger * 4 + 3];
    vec2 lean = normalize(b.xy - a.xy + vec2(0.0, 0.001));
    vec3 side = vec3(lean.y, -lean.x, 0.0);

    // Creases on the back of both joints.
    for (int joint = 0; joint < 2; joint++) {
        vec4 middle = joint == 0 ? b : c;
        vec3 along = normalize(joint == 0 ? normalize(b.xyz - a.xyz) + normalize(c.xyz - b.xyz) : normalize(c.xyz - b.xyz) + normalize(d.xyz - c.xyz));
        vec3 back = cross(side, along);
        vec3 place = vec3(dot(point - middle.xyz, side), dot(point - middle.xyz, along), dot(point - middle.xyz, back)) / middle.w;
        float wobble = (noise(point * 42.0) - 0.5) * 0.35;
        float bow = place.y * (1.0 + 0.35 * place.x * place.x) + wobble;
        float spacing = joint == 0 ? 0.27 : 0.23;
        float crease = abs(fract(bow / spacing) - 0.5) * 2.0;
        float reach = exp(-place.y * place.y * (joint == 0 ? 2.6 : 6.5)) * smoothstep(0.1, 0.65, place.z);
        float fold = smoothstep(0.62, 1.0, crease) * reach;

        height -= fold * 0.0032;
        height += exp(-place.y * place.y * 2.0) * smoothstep(0.3, 0.9, place.z) * 0.002;
        color = mix(color, vec3(0.17, 0.062, 0.038), fold * 0.75);
        color = mix(color, vec3(0.47, 0.17, 0.105), reach * 0.45);
    }

    // The nail lies on the back of the last bone.
    vec3 along = normalize(d.xyz - c.xyz);
    vec3 back = cross(side, along);

    if (finger == 0) {
        back = normalize(back * 0.86 + side * 0.5);
        side = normalize(cross(along, back));
    }

    vec3 place = vec3(dot(point - d.xyz, side), dot(point - d.xyz, along), dot(point - d.xyz, back)) / d.w;
    vec2 onNail = (place.xy - vec2(0.0, 0.02)) / vec2(0.7, 0.92);
    float nail = pow(pow(abs(onNail.x), 3.2) + pow(abs(onNail.y), 3.2), 1.0 / 3.2);
    float isBack = smoothstep(0.1, 0.3, place.z);
    float isNail = smoothstep(1.02, 0.95, nail) * isBack;
    float groove = smoothstep(0.13, 0.0, abs(nail - 1.03)) * isBack;

    if (isBack > 0.0) {
        vec3 plate = mix(vec3(0.5, 0.25, 0.18), vec3(0.62, 0.42, 0.33), smoothstep(0.3, 0.0, length((onNail + vec2(0.0, 0.95)) * vec2(0.75, 1.0)) - 0.3));

        plate = mix(plate, vec3(0.3, 0.22, 0.15), smoothstep(0.72, 0.9, onNail.y));
        plate *= 0.92 + 0.08 * noise(point * vec3(260.0, 30.0, 260.0));
        color = mix(color, plate, isNail);
        color = mix(color, vec3(0.13, 0.05, 0.035), groove * 0.8);
        height = mix(height, 0.0012, isNail) - groove * 0.0028;
        roughness = mix(roughness, 0.28, isNail);
    }

    // Blood under the skin, dirt on top of it.
    color = mix(color, vec3(0.5, 0.16, 0.1), smoothstep(-1.2, 1.0, place.y) * 0.3 * (1.0 - isNail) * step(place.y, 1.5));
    color *= 0.8 + 0.3 * noise(point * 21.0);
    color *= 1.0 - 0.5 * smoothstep(0.5, 0.8, noise(point * 33.0 + 9.0) * 0.7 + noise(point * 90.0) * 0.3) * (1.0 - isNail);

    return Surface(color, roughness, height);
}

Surface surfaceAt(vec3 point, float material) {
    if (material == SKIN) {
        return skin(point);
    }

    if (material == GLOVE) {
        return glove(point);
    }

    if (material == STRAP) {
        Surface strap = leather(point + 5.0, vec3(0.085, 0.04, 0.019));
        float edge = abs(abs(point.y + 0.335) - 0.017);

        strap.color = mix(strap.color, vec3(0.23, 0.15, 0.08), stitches(edge, point.x));
        strap.height -= 0.0014 * smoothstep(0.005, 0.0, edge);

        return strap;
    }

    if (material == CUFF) {
        Surface cuff = leather(point * 0.8 + 2.0, vec3(0.075, 0.034, 0.017));
        float edge = abs(-point.y - 0.385 - 0.034);

        cuff.color = mix(cuff.color, vec3(0.23, 0.15, 0.08), stitches(edge, point.x));

        return cuff;
    }

    float scratches = noise(point * vec3(420.0, 36.0, 60.0)) * noise(point * vec3(50.0, 300.0, 60.0) + 4.0);
    float rust = smoothstep(0.55, 0.8, noise(point * 34.0));

    return Surface(
        mix(vec3(0.4, 0.4, 0.42), vec3(0.17, 0.11, 0.075), rust * 0.65),
        0.3 + rust * 0.3,
        noise(point * 48.0) * 0.0022 - smoothstep(0.35, 0.6, scratches) * 0.0008
    );
}

vec3 normalAt(vec3 point) {
    vec2 step = vec2(0.0012, -0.0012);

    return normalize(
        step.xyy * scene(point + step.xyy).x + step.yyx * scene(point + step.yyx).x +
        step.yxy * scene(point + step.yxy).x + step.xxx * scene(point + step.xxx).x
    );
}

/** Tilts the normal the way the relief rises. */
vec3 roughen(vec3 normal, vec3 point, float material, float height) {
    const float STEP = 0.0016;
    vec3 across = normalize(cross(normal, vec3(0.13, 0.98, 0.21)));
    vec3 up = cross(across, normal);
    float right = surfaceAt(point + across * STEP, material).height - height;
    float above = surfaceAt(point + up * STEP, material).height - height;

    return normalize(normal - (across * right + up * above) / STEP * 0.8);
}

/** Corners and gaps get less light from around. */
float opennessAt(vec3 point, vec3 normal) {
    float hidden = 0.0;
    float weight = 1.0;

    for (int step = 1; step < 5; step++) {
        float reach = 0.016 * float(step * step) * 0.6 + 0.006;

        hidden += max(reach - scene(point + normal * reach).x, 0.0) * weight / reach;
        weight *= 0.62;
    }

    return clamp(1.0 - hidden * 0.62, 0.0, 1.0);
}

float shadowAt(vec3 point, vec3 light) {
    float lit = 1.0;
    float travelled = 0.012;

    for (int step = 0; step < 14; step++) {
        float distance = scene(point + light * travelled).x;

        lit = min(lit, 12.0 * distance / travelled);
        travelled += clamp(distance, 0.012, 0.07);

        if (lit < 0.02 || travelled > 0.5) {
            break;
        }
    }

    return clamp(lit, 0.0, 1.0);
}

float highlight(vec3 normal, vec3 view, vec3 light, float roughness) {
    vec3 between = normalize(view + light);
    float a = roughness * roughness;
    float facing = max(dot(normal, between), 0.0);
    float spread = facing * facing * (a * a - 1.0) + 1.0;

    return a * a / (3.14159 * spread * spread) * max(dot(normal, light), 0.0) * 0.25;
}

vec3 shade(vec3 point, vec3 ray, float material) {
    vec3 smoothNormal = normalAt(point);
    Surface surface = surfaceAt(point, material);
    vec3 normal = roughen(smoothNormal, point, material, surface.height);
    vec3 view = -ray;
    float open = opennessAt(point, smoothNormal);
    float moonlight = shadowAt(point + smoothNormal * 0.004, MOON);
    float facing = dot(normal, MOON);
    bool isSkin = material == SKIN;
    bool isSteel = material == STEEL;
    vec3 moon = vec3(2.5, 2.45, 2.5);
    vec3 diffuse = vec3(max(facing, 0.0) * moonlight);

    if (isSkin) {
        // Light spreads under the skin, so the edge of a shadow is red.
        vec3 soft = clamp((vec3(facing) + vec3(0.42, 0.16, 0.1)) / vec3(1.42, 1.16, 1.1), 0.0, 1.0);

        diffuse = soft * mix(vec3(moonlight), vec3(1.0), vec3(0.2, 0.05, 0.03));
    }

    vec3 reflectivity = isSteel ? surface.color : vec3(isSkin ? 0.032 : 0.045);
    vec3 body = isSteel ? surface.color * 0.12 : surface.color;
    vec3 color = body * diffuse * moon;

    color += body * mix(vec3(0.16, 0.13, 0.12), vec3(0.3, 0.33, 0.4), normal.y * 0.5 + 0.5) * open;
    color += reflectivity * highlight(normal, view, MOON, surface.roughness) * moon * 3.2 * moonlight;

    if (isSteel) {
        vec3 mirrored = reflect(ray, normal);

        color += surface.color * (0.06 + 0.7 * smoothstep(0.1, 0.9, mirrored.y) + 0.35 * smoothstep(0.55, 0.95, -mirrored.x)) * open;
    }

    // The sign burns on the other side of the hand.
    vec3 toSign = vec3(0.03, 0.34, -0.42) - point;
    float distance = length(toSign);
    vec3 light = toSign / distance;
    float falloff = uPower / (0.12 + distance * distance);
    float edge = pow(1.0 - max(dot(smoothNormal, view), 0.0), 3.0);

    color += body * uGlow * max(dot(normal, light) + 0.15, 0.0) * falloff * 1.3;
    color += uGlow * edge * falloff * (isSkin ? 0.32 : 0.16) * (0.35 + 0.65 * open);
    color += reflectivity * uGlow * highlight(normal, view, light, surface.roughness) * falloff * 2.0;

    if (isSkin) {
        // Thin fingers let some of it through.
        color += vec3(0.75, 0.12, 0.05) * edge * falloff * 0.12;
    }

    return color;
}

void main() {
    vec2 screen = (gl_FragCoord.xy / uPixelRatio - uStage * 0.5) / uStage.y * 2.0;

    // Nothing of the hand ever gets this far.
    if (abs(screen.x) > 0.62 || screen.y > 0.66) {
        outColor = vec4(0.0);
        return;
    }

    vec3 ray = normalize(vec3(screen, 0.0) - EYE);
    float pixel = 2.0 / (uStage.y * uPixelRatio);
    float travelled = 2.9;
    float nearest = 1.0;
    float nearestAt = travelled;
    vec2 hit = vec2(1.0);

    for (int step = 0; step < 64; step++) {
        hit = scene(EYE + ray * travelled);

        if (hit.x < nearest) {
            nearest = hit.x;
            nearestAt = travelled;
        }

        if (hit.x < 0.0006 || travelled > 3.7) {
            break;
        }

        travelled += hit.x * 0.9;
    }

    // Rays that only just miss smooth the outline.
    float cover = 1.0 - smoothstep(pixel * 0.2, pixel * 1.3, nearest);

    if (cover <= 0.0) {
        outColor = vec4(0.0);
        return;
    }

    vec3 point = EYE + ray * nearestAt;
    vec3 color = shade(point, ray, scene(point).y);

    color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
    color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));

    float fade = smoothstep(-0.98, -0.6, screen.y);

    outColor = vec4(color, 1.0) * cover * fade;
}
