#version 300 es
precision highp float;

uniform vec2 uStage; // size of the canvas in CSS pixels
uniform float uPixelRatio;
uniform vec4 uJoints[20]; // four per finger, from the palm to the tip; w is the radius
uniform vec3 uGlow; // color of the sign the hand holds
uniform float uPower; // how brightly it shines

out vec4 outColor;

const vec3 EYE = vec3(0.0, -0.05, 3.2);
const vec3 WRIST = vec3(0.0, -0.36, 0.0);
const vec3 ELBOW = vec3(-0.34, -1.5, 0.75);
const float SKIN = 0.0;
const float BRACER = 1.0;
const float METAL = 2.0;
const float SEAM = 3.0;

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

/** Distance to a round bone; x is the distance, y how far along the bone. */
vec2 bone(vec3 point, vec3 from, vec3 to, float startRadius, float endRadius) {
    vec3 along = to - from;
    float t = clamp(dot(point - from, along) / dot(along, along), 0.0, 1.0);

    return vec2(length(point - from - along * t) - mix(startRadius, endRadius, t), t);
}

/** x is the distance, y the material. */
vec2 scene(vec3 point) {
    float glove = bone(point, WRIST, vec3(0.0, -0.2, 0.0), 0.095, 0.11).x;
    float fingers = 10.0;

    for (int finger = 0; finger < 5; finger++) {
        vec4 knuckle = uJoints[finger * 4];
        float shape = 10.0;

        for (int part = 0; part < 3; part++) {
            vec4 from = uJoints[finger * 4 + part];
            vec4 to = uJoints[finger * 4 + part + 1];

            shape = blend(shape, bone(point, from.xyz, to.xyz, from.w, to.w).x, 0.012);
        }

        fingers = min(fingers, shape);

        // The bones of the palm run from the wrist to each knuckle.
        vec3 root = finger == 0 ? vec3(0.03, -0.3, -0.03) : vec3(knuckle.x * 0.45, -0.27, 0.0);
        float palm = bone(point, root, knuckle.xyz, 0.075, knuckle.w * 1.18).x;

        glove = blend(glove, palm, 0.05);
    }

    glove = blend(glove, fingers, 0.02);

    // Creases where the fingers bend, seams between the bones, studs on the knuckles.
    float seam = 1.0;
    float studs = 1.0;

    for (int finger = 0; finger < 5; finger++) {
        for (int part = 1; part < 3; part++) {
            vec4 joint = uJoints[finger * 4 + part];
            vec3 along = normalize(uJoints[finger * 4 + part + 1].xyz - uJoints[finger * 4 + part - 1].xyz);
            vec3 away = point - joint.xyz;

            if (length(away) < joint.w * 1.4) {
                float crease = abs(abs(dot(away, along)) - 0.012);

                glove += 0.0035 * smoothstep(0.007, 0.0, crease);
            }
        }

        if (finger > 0) {
            vec4 knuckle = uJoints[finger * 4];

            studs = min(studs, length(point - knuckle.xyz - vec3(0.0, -0.012, knuckle.w * 1.02)) - 0.021);
        }

        if (finger > 0 && finger < 4) {
            vec3 middle = (uJoints[finger * 4].xyz + uJoints[finger * 4 + 4].xyz) * 0.5;

            seam = min(seam, bone(vec3(point.xy, 0.0), vec3(middle.x * 0.5, -0.25, 0.0), vec3(middle.xy - vec2(0.0, 0.05), 0.0), 0.0, 0.0).x);
        }
    }

    bool isSeam = seam < 0.0065 && point.z > 0.0;

    glove += 0.005 * smoothstep(0.012, 0.0, seam) * step(0.0, point.z);

    if (studs < glove) {
        return vec2(studs, METAL);
    }

    vec2 arm = bone(point, WRIST + vec3(-0.012, -0.05, 0.01), ELBOW, 0.125, 0.25);
    float edge = arm.y * 1.35;
    // A thick hem and two straps around the bracer.
    float straps = smoothstep(0.022, 0.014, min(abs(edge - 0.012), min(abs(edge - 0.2), abs(edge - 0.4))));
    float bracer = max(arm.x - straps * 0.012, dot(point - WRIST, vec3(0.0, 1.0, 0.0)) + 0.035);

    if (bracer < glove) {
        return vec2(bracer, straps > 0.5 && edge > 0.05 ? METAL : BRACER);
    }

    return vec2(glove, isSeam ? SEAM : SKIN);
}

vec3 normalAt(vec3 point) {
    vec2 step = vec2(0.0015, -0.0015);

    return normalize(
        step.xyy * scene(point + step.xyy).x + step.yyx * scene(point + step.yyx).x +
        step.yxy * scene(point + step.yxy).x + step.xxx * scene(point + step.xxx).x
    );
}

void main() {
    vec2 screen = (gl_FragCoord.xy / uPixelRatio - uStage * 0.5) / uStage.y * 2.0;
    vec3 ray = normalize(vec3(screen, 0.0) - EYE);
    float travelled = 2.0;
    float nearest = 1.0;
    vec2 hit = vec2(1.0);

    for (int step = 0; step < 48; step++) {
        hit = scene(EYE + ray * travelled);
        nearest = min(nearest, hit.x);

        if (hit.x < 0.002 || travelled > 4.4) {
            break;
        }

        travelled += hit.x * 0.92;
    }

    if (hit.x > 0.01) {
        // Smooths the outline.
        float halo = smoothstep(0.012, 0.0, nearest) * 0.5;

        outColor = vec4(uGlow * 0.3 * uPower * halo, halo);
        return;
    }

    vec3 point = EYE + ray * travelled;
    vec3 normal = normalAt(point);
    float grain = noise(point.xy * 95.0) * 0.6 + noise(point.xy * 38.0 + 7.0) * 0.4;
    float worn = noise(point.xy * 9.0 + 3.0);

    normal = normalize(normal + (vec3(grain, noise(point.yx * 95.0), 0.5) - 0.5) * 0.4);

    vec3 color = hit.y == BRACER ? vec3(0.16, 0.085, 0.045) : vec3(0.1, 0.066, 0.046);
    float gloss = hit.y == METAL ? 0.55 : 0.09;

    if (hit.y == METAL) {
        color = vec3(0.2, 0.2, 0.22);
    } else if (hit.y == SEAM) {
        color = mix(vec3(0.03), vec3(0.3, 0.22, 0.14), step(0.5, fract(point.y * 38.0)));
    }

    color *= 0.75 + worn * 0.5;

    vec3 toSign = vec3(0.04, 0.3, -0.62) - point;
    float distance = length(toSign);
    vec3 light = toSign / distance;
    float lit = max(dot(normal, light) + 0.32, 0.0) / (0.35 + distance * distance);
    float rim = pow(1.0 - max(dot(normal, -ray), 0.0), 2.4) * smoothstep(-0.9, 0.25, point.y);
    vec3 moon = normalize(vec3(-0.55, 0.6, 0.6));
    float fill = max(dot(normal, moon), 0.0);
    float shine = pow(max(dot(reflect(ray, normal), moon), 0.0), 18.0) * gloss;

    color *= 0.4 + fill * 1.5;
    color += shine * vec3(0.75, 0.8, 0.9);
    color += uGlow * (lit * 0.3 + rim * 0.95) * uPower;

    // The arm gets lost in the dark.
    float fade = smoothstep(-0.98, -0.6, screen.y);

    outColor = vec4(color * fade, fade);
}
