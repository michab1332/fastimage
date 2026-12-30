#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uCharmed; // 0 for an untouched photo, 1 under the spell
uniform float uTime;

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // how far across its frame, plus one of `surfaces` in CharmEffect.ts

out vec4 outColor;

const vec3 GREEN = vec3(0.45, 1.0, 0.62);

/** Two arms that keep winding inwards. */
vec4 spiral() {
    vec2 point = vUv * 2.0 - 1.0;
    float radius = length(point);
    float turn = atan(point.y, point.x) * 3.0 + sqrt(radius) * 26.0 + uTime * 6.0;
    float smoothing = clamp(fwidth(turn), 0.0, 1.0);
    float arm = smoothstep(-smoothing, smoothing, sin(turn));
    float fade = smoothstep(1.0, 0.55, radius);
    vec3 color = mix(vec3(0.015, 0.08, 0.05), vec3(0.42, 0.86, 0.58), arm);

    color += GREEN * 0.35 * exp(-radius * 5.0);

    return vec4(color, 1.0) * fade * 0.92 * uCharmed;
}

vec4 frame(float across, float isBack) {
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vec2(1.0 - vUv.x, vUv.y)), isBack);
    vec3 normal = normalize(vNormal);
    float facing = abs(normal.z);
    float edge = smoothstep(0.14, 0.0, min(across, 1.0 - across));

    color.rgb *= mix(1.0, 0.35 + 0.65 * facing, uCharmed);
    // A light slides over frames that turn.
    color.rgb += vec3(0.9, 1.0, 0.92) * pow(clamp(1.0 - abs(facing - 0.86) * 9.0, 0.0, 1.0), 2.0) * 0.16 * uCharmed * color.a;
    color.rgb += GREEN * edge * (0.25 + (1.0 - facing) * 0.6) * uCharmed * max(color.a, 0.35);
    color.a = max(color.a, edge * 0.3 * uCharmed);

    return color;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec4 color = vExtra > 3.5 ? spiral() : frame(vExtra > 1.5 ? vExtra - 2.0 : vExtra, step(1.5, vExtra));

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
