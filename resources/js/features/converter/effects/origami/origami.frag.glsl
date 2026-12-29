#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform float uMix; // from the original to the converted photo
uniform float uPaper; // 0 for a plain photo, 1 for a photo printed on paper

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // distance to the edge of the facet

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.35, -0.7, 0.75));
const vec3 PAPER = vec3(0.985, 0.975, 0.95);

void main() {
    vec3 normal = normalize(vNormal);
    bool isBack = normal.z < 0.0;
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uMix);

    color += vec4(PAPER, 1.0) * (1.0 - color.a) * uPaper;

    if (isBack) {
        color = vec4(PAPER, 1.0);
    }

    // Paper lying flat is lit exactly like the untouched photo.
    float light = 1.0 + (dot(isBack ? -normal : normal, LIGHT) - LIGHT.z) * 0.75;
    color.rgb *= clamp(light, isBack ? 0.72 : 0.5, 1.2);

    // Worn creases are a little lighter, with a soft shade next to them.
    float crease = (1.0 - smoothstep(0.3, 1.3, vExtra)) * 0.4 * uPaper;
    float shade = (1.0 - smoothstep(0.0, 9.0, vExtra)) * 0.14 * uPaper;
    color.rgb = mix(color.rgb * (1.0 - shade), PAPER * color.a, crease);

    outColor = color;
}
