// What `setAnimal` tells about an animal. Goes before the shader of the animal.
uniform vec4 uBody[2]; // hips and chest; w is the radius
uniform vec3 uHead;
uniform vec3 uSide;
uniform vec3 uTop;
uniform vec3 uFront;
uniform vec3 uPaws[4]; // both front ones, then both hind ones
uniform vec3 uKnees[4];
uniform vec4 uTail[3];
uniform vec2 uLook;
uniform float uPupil;
uniform float uLid; // 0 open, 1 shut
uniform float uEars; // 0 up, 1 flat
uniform float uMouth; // how wide it is

vec3 onHead(vec3 point) {
    vec3 away = point - uHead;

    return vec3(dot(away, uSide), dot(away, uTop), dot(away, uFront));
}

float limb(vec3 point, int index, float thickness) {
    vec4 body = uBody[index < 2 ? 1 : 0];
    vec3 from = mix(body.xyz, uKnees[index], 0.35);

    return blend(
        bone(point, vec4(from, thickness * 1.5), vec4(uKnees[index], thickness * 1.15)),
        bone(point, vec4(uKnees[index], thickness * 1.15), vec4(uPaws[index], thickness)),
        0.03
    );
}

float tail(vec3 point) {
    return blend(bone(point, uTail[0], uTail[1]), bone(point, uTail[1], uTail[2]), 0.07);
}

/** An eye on the front of the head; `slit` below 1 makes the pupil narrow. */
vec3 paintEye(vec2 away, float radius, float slit, vec3 iris, vec3 lid, inout float ink) {
    vec2 pupil = away - uLook * radius * 0.42;
    float size = radius * 0.62 * uPupil;
    float edge = away.y - mix(radius * 1.25, -radius * 1.25, uLid);

    if (edge > 0.0) {
        ink = max(ink, smoothstep(0.012, 0.008, edge));

        return lid;
    }

    ink = max(ink, smoothstep(size, size - 0.005, length(pupil / vec2(slit, 1.0)) ));
    ink *= smoothstep(radius * 0.16, radius * 0.24, length(pupil - vec2(-radius * 0.2 * slit, radius * 0.25) * uPupil));

    return iris;
}
