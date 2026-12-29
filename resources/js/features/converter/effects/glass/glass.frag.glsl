#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform vec2 uSize; // size of the photo
uniform vec2 uImpact; // where the photo was hit, in the same pixels
uniform float uCracked; // how far from there the cracks have run
uniform float uCrackStrength; // 1 when broken, 0 once healed
uniform float uLoose; // 0 while the shards lie in place, 1 in the air
uniform float uMix; // from the original to the converted photo
uniform float uGleam; // position of the light sweeping over the healed glass

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // distance to the edge of the shard

out vec4 outColor;

const vec3 LIGHT = normalize(vec3(-0.45, -0.6, 0.75));
const vec3 HALFWAY = normalize(vec3(-0.25, -0.35, 1.0));

void main() {
    vec3 normal = normalize(vNormal);
    bool isBack = normal.z < 0.0;
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uMix);

    // Glass stays faintly visible even where the photo is transparent.
    float glass = 0.22 * uLoose;
    color = color + vec4(0.85, 0.95, 1.0, 1.0) * glass * (1.0 - color.a);

    // A shard lying flat is lit exactly like the untouched photo.
    float light = 1.0 + (abs(dot(normal, LIGHT)) - LIGHT.z) * 0.9;
    color.rgb *= isBack ? light * 0.6 : light;

    float glint = pow(max(dot(isBack ? -normal : normal, HALFWAY), 0.0), 90.0) * uLoose;

    float reached = 1.0 - smoothstep(uCracked - 40.0, uCracked, distance(vUv * uSize, uImpact));
    float edge = (1.0 - smoothstep(0.4, 1.4, vExtra)) * 0.85;
    float bevel = (1.0 - smoothstep(0.0, 7.0, vExtra)) * 0.22;
    float crack = max(edge, bevel) * reached * uCrackStrength;

    float sweep = (vUv.x + vUv.y * 0.45 - uGleam) / 0.1;
    float gleam = exp(-sweep * sweep) * 0.55;

    // Highlights are white and add their own opacity where there is no photo.
    float shine = clamp(max(crack, glint * 0.8) + gleam * color.a, 0.0, 1.0);
    // A shard that still reaches the edge of the stage fades instead of being cut.
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 inset = min(point, uStage - point);
    float visible = smoothstep(0.0, 18.0, min(inset.x, inset.y));

    outColor = (color * (1.0 - shine) + vec4(shine)) * visible;
}
