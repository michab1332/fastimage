uniform float uFoam; // 0 for an empty tub, 1 for one full of foam

const float WALL = 0.0;
const float RIM = 1.0;
const float FOAM = 2.0;

const vec3 INK = vec3(0.06, 0.16, 0.22);

/** x is the distance, y what lies there. */
vec2 scene(vec3 point) {
    vec3 oval = point * vec3(1.0, 1.0, 1.5);
    float around = length(oval.xz);
    float wall = max(around - mix(0.33, 0.4, point.y / 0.3), max(-point.y, point.y - 0.3)) * 0.7;
    vec2 result = vec2(wall - 0.012, WALL);

    result = nearer(result, vec2((length(vec2(around - 0.405, point.y - 0.3)) - 0.024) * 0.7, RIM));
    result = nearer(result, vec2((length(vec2(length(vec2(abs(point.x) - 0.42, point.y - 0.2)) - 0.05, point.z)) - 0.017), RIM));

    if (uFoam > 0.0) {
        float foam = 10.0;

        for (int index = 0; index < 9; index++) {
            float t = float(index) / 8.0 - 0.5;
            float size = (0.06 + 0.04 * hash(vec2(float(index), 3.0))) * uFoam;

            foam = blend(foam, length(point - vec3(t * 0.72, 0.31 + (0.05 - t * t * 0.2) * uFoam * (0.6 + hash(vec2(float(index), 7.0))), 0.1 * (hash(vec2(float(index), 1.0)) - 0.2))) - size, 0.02);
        }

        // Some of it has run over the edge.
        foam = blend(foam, bone(point, vec4(-0.2, 0.31, 0.27, 0.05 * uFoam), vec4(-0.21, 0.31 - 0.14 * uFoam, 0.265, 0.035 * uFoam)), 0.03);
        foam = blend(foam, bone(point, vec4(0.13, 0.31, 0.28, 0.045 * uFoam), vec4(0.13, 0.31 - 0.08 * uFoam, 0.275, 0.032 * uFoam)), 0.03);
        result = nearer(result, vec2(foam, FOAM));
    }

    return result;
}

vec3 paint(vec3 point, float part, inout float ink) {
    if (part == FOAM) return vec3(0.98, 0.99, 1.0);
    if (part == RIM) return vec3(0.35, 0.8, 0.84);

    return abs(point.y - 0.1) < 0.016 ? vec3(0.16, 0.5, 0.6) : vec3(0.25, 0.68, 0.76);
}

bool isFlat(float part) {
    return false;
}

bool isShiny(float part) {
    return false;
}
