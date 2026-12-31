#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uConverted; // 1 once it is the new photo
uniform float uLoose; // 0 for a flat photo, 1 for a sheet that catches light
uniform vec2 uSheet; // size of the sheet, in the units of the bites
uniform vec3 uBites[16]; // place and radius
uniform float uBiteCount;

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // 1 for cardboard

out vec4 outColor;

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;

    // How far the nearest bite is.
    float left = 1e5;

    for (int bite = 0; bite < int(uBiteCount); bite++) {
        vec2 away = vUv * uSheet - uBites[bite].xy;
        float angle = atan(away.y, away.x);
        float seed = float(bite) * 1.7;
        // Teeth of different sizes around a hole that is not quite round.
        float teeth = 0.86 + 0.1 * abs(sin(angle * 4.5 + sin(angle + seed) * 1.6 + seed)) + 0.1 * sin(angle * 2.0 + seed * 3.0) + 0.05 * sin(angle * 3.0 - seed);

        left = min(left, length(away) - uBites[bite].z * teeth);
    }

    if (left < 0.0) {
        discard;
    }

    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);
    vec3 normal = normalize(vNormal);

    // Something has to be there to bite into.
    color += vec4(0.97, 0.96, 0.93, 1.0) * (1.0 - color.a) * uLoose;
    // The torn edge of the paper.
    color.rgb = mix(color.rgb, vec3(0.99, 0.97, 0.92), smoothstep(3.6, 2.4, left));

    float light = dot(normal, normalize(vec3(-0.35, -0.5, 0.8))) - 0.8 * abs(normal.z);

    color.rgb *= 1.0 - vec3(0.6, 0.62, 0.52) * clamp(-light * 1.3, 0.0, 1.0) * uLoose;
    color.rgb = mix(color.rgb, vec3(color.a), clamp(light * 1.2, 0.0, 0.45) * uLoose);

    if (vExtra > 0.5) {
        // Light comes through the glued ribs as faint stripes.
        float ribs = 0.97 + 0.03 * sin(vUv.x * 90.0);

        color = vec4(vec3(0.8, 0.6, 0.38) * ribs * (0.62 + 0.45 * abs(dot(normal, normalize(vec3(-0.3, 0.55, 0.8))))), 1.0);
    }

    if (color.a < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
