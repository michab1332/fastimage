vec3 normalAt(vec3 point) {
    vec2 step = vec2(0.002, -0.002);

    return normalize(
        step.xyy * scene(point + step.xyy).x + step.yyx * scene(point + step.yyx).x +
        step.yxy * scene(point + step.yxy).x + step.xxx * scene(point + step.xxx).x
    );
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

    if (abs(point.x) > 0.95 || point.y < -0.08 || point.y > 1.4) {
        outColor = vec4(0.0);
        return;
    }

    float depth = 0.7;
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

        if (hit.x < 0.0015 || depth < -0.7 || ink > 0.99) {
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

    if (!isFlat(hit.y)) {
        color = shade(color, normal, open);
    }

    if (isShiny(hit.y)) {
        color += 0.75 * smoothstep(0.95, 0.975, dot(normal, normalize(LIGHT + vec3(0.0, 0.0, 1.0))));
    }

    outColor = vec4(mix(color, INK, max(max(drawn, ink), crease)), 1.0);
}
