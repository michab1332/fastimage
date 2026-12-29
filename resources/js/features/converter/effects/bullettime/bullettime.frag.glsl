#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform float uMix; // from the original to the converted photo
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uFrozen; // 0 for a plain photo, 1 for a wall in frozen time

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // what is drawn, see `surfaces` in BulletTimeEffect.ts

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.6, 0.8));
const vec3 HALFWAY = normalize(vec3(-0.25, -0.35, 1.0));
const vec3 PLASTER = vec3(0.74, 0.76, 0.72);
const vec3 BRASS = vec3(0.86, 0.6, 0.27);

void main() {
    vec3 normal = normalize(vNormal);
    // Lying flat it is lit exactly like the untouched photo.
    float light = clamp(1.0 + (dot(normal, LIGHT) - LIGHT.z) * 0.8, 0.3, 1.3);
    vec4 color;

    if (vExtra < 0.5) {
        color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uMix);
        color += vec4(PLASTER, 1.0) * (1.0 - color.a) * uFrozen;
        color.rgb *= light;
    } else if (vExtra < 1.5) {
        color = vec4(PLASTER * light, 1.0) * uFrozen;
    } else if (vExtra < 2.5) {
        float shine = pow(max(dot(normal, HALFWAY), 0.0), 24.0);
        float rim = pow(1.0 - abs(normal.z), 3.0);

        color = vec4(BRASS * light + shine * 0.9 + rim * 0.25, 1.0);
    } else {
        // Air ripples carry their opacity in place of the picture.
        color = vec4(0.8, 1.0, 0.88, 1.0) * vUv.x;
    }

    if (color.a < 0.01) {
        discard;
    }

    float brightness = dot(color.rgb, vec3(0.3, 0.59, 0.11));
    vec3 cold = brightness * vec3(0.72, 1.08, 0.82);

    color.rgb = mix(color.rgb, cold, uFrozen * 0.42);
    // A piece that reaches the edge of the stage fades instead of being cut.
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 22.0, min(inset.x, inset.y));
}
