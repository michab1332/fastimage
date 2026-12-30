#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uCamera;
uniform float uBroken; // 0 for an untouched photo, 1 for a broken wall
uniform float uConverted; // 1 once the front shows the new photo
uniform float uSeams; // how much the joints glow

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // 0 on the front, 1 plus the seed of the block on stone
in vec3 vPosition;

out vec4 outColor;

const vec3 AIR = vec3(0.6, 0.83, 1.0);
const vec3 LIGHT = normalize(vec3(-0.45, -0.7, 0.75));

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

vec3 stone(vec2 point, float seed, vec3 normal) {
    vec2 place = point + seed * 17.0;
    float rough = noise(place * 0.12) * 0.5 + noise(place * 0.35) * 0.3 + noise(place * 1.1) * 0.2;
    float chisel = noise(vec2(place.x * 0.5 + place.y * 0.4, place.y * 0.05));
    vec3 color = mix(vec3(0.24, 0.25, 0.28), vec3(0.56, 0.55, 0.53), rough * 0.75 + chisel * 0.25);

    color *= 0.85 + fract(seed) * 0.3;

    return color * (0.42 + max(dot(normal, LIGHT), 0.0) * 0.85);
}

vec4 front(vec3 normal) {
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);

    // A transparent picture is painted on bare stone.
    color += vec4(stone(vUv * 300.0, 0.5, normal), 1.0) * (1.0 - color.a) * uBroken;

    // Facing the viewer it is lit exactly like the untouched photo.
    float light = 1.0 + (dot(normal, vec3(-0.35, -0.45, 0.82)) - 0.82) * 1.1;
    color.rgb *= clamp(light, 0.25, 1.3);

    return color;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec3 normal = normalize(vNormal);
    vec4 color = vExtra < 0.5 ? front(normal) : vec4(stone(vUv, vExtra - 1.0, normal), 1.0);

    // Far blocks fade into the dust.
    float far = clamp(-vPosition.z / uCamera, 0.0, 1.0);
    color.rgb = mix(color.rgb, vec3(0.13, 0.16, 0.2) * color.a, far * 0.72);
    color.rgb += AIR * uSeams * color.a * (vExtra < 0.5 ? 0.18 : 1.0);

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
