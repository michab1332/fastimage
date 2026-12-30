#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uConverted; // 1 once it is the new photo
uniform float uLoose; // 0 for a flat photo, 1 for a sheet that catches light

in vec3 vNormal;
in vec2 vUv;

out vec4 outColor;

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;

    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);
    vec3 normal = normalize(vNormal);

    // Something has to be there to bite into.
    color += vec4(0.97, 0.96, 0.93, 1.0) * (1.0 - color.a) * uLoose;

    float light = dot(normal, normalize(vec3(-0.35, -0.5, 0.8))) - 0.8 * abs(normal.z);

    color.rgb *= 1.0 - vec3(0.6, 0.62, 0.52) * clamp(-light * 1.3, 0.0, 1.0) * uLoose;
    color.rgb = mix(color.rgb, vec3(color.a), clamp(light * 1.2, 0.0, 0.45) * uLoose);

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
