#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uConverted; // 1 once the new photo is inside
uniform float uShine; // how much the photo glows
uniform float uRadius; // of the shell in CSS pixels
uniform float uTime;

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // energy of a plate from 0 up, or one of `surfaces` in ShieldEffect.ts
in vec3 vPosition;

out vec4 outColor;

const vec3 GOLD = vec3(1.0, 0.7, 0.2);
const vec3 LIGHT = normalize(vec3(-0.5, -0.65, 0.6));

vec4 photo(vec3 normal) {
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);

    color.rgb *= 0.55 + 0.45 * abs(normal.z);
    color.rgb = mix(color.rgb, vec3(1.0, 0.95, 0.8) * color.a, uShine);

    return color;
}

vec4 plate(vec3 normal) {
    float edge = smoothstep(0.84, 0.97, vUv.x);
    float inner = smoothstep(0.35, 1.0, vUv.x);
    float slope = 1.0 - abs(normal.z);
    float shimmer = 0.5 + 0.5 * sin(vPosition.x / uRadius * 7.0 + vPosition.y / uRadius * 11.0 - uTime * 2.6);
    float gleam = pow(max(dot(normal, LIGHT), 0.0), 26.0);
    float body = 0.05 + inner * 0.08 + slope * slope * 0.3 + shimmer * 0.05;
    float glow = body + edge * (0.42 + slope * 0.35) + vExtra * (0.35 + inner * 0.4 + edge * 0.5);
    vec3 color = GOLD * glow;

    color += vec3(1.0, 0.95, 0.8) * (gleam * 0.5 + vExtra * vExtra * 0.45 + edge * vExtra * 0.4);

    // The back of the shell is seen through its front.
    float strength = vUv.y * mix(0.4, 1.0, step(0.0, normal.z));

    return vec4(color, min(glow * 0.5, 0.85)) * strength;
}

vec3 arrow(vec3 normal) {
    float light = 0.35 + max(dot(normal, LIGHT), 0.0) * 0.8;
    vec3 color = vec3(0.3, 0.19, 0.11);

    if (vExtra < -2.5) {
        color = vec3(0.62, 0.12, 0.09);
    } else if (vExtra < -1.5) {
        color = vec3(0.6, 0.63, 0.68);
    }

    return color * light + GOLD * 0.12;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec3 normal = normalize(vNormal);
    vec4 color;

    if (vExtra >= 0.0) {
        color = plate(normal);
    } else if (vExtra < -3.5) {
        color = photo(normal);
    } else {
        color = vec4(arrow(normal), 1.0) * vUv.y;
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
