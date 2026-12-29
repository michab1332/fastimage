#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec4 uRect;
uniform vec2 uStage;
uniform float uPixelRatio;
uniform float uMix; // from the original to the converted photo
uniform float uFlash; // brightness of the snap

flat in vec2 vHome;
flat in float vSpan;
flat in float vLoose;

out vec4 outColor;

void main() {
    vec2 fromMiddle = gl_PointCoord - 0.5;
    vec2 uv = (vHome + fromMiddle * vSpan) / uRect.zw;

    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
        discard;
    }

    vec4 color = mix(texture(uPhoto, uv), texture(uResult, uv), uMix);
    float round = 1.0 - smoothstep(0.3, 0.5, length(fromMiddle));
    color *= mix(1.0, round, smoothstep(0.05, 0.3, vLoose));
    color.rgb = mix(color.rgb, vec3(color.a), uFlash);

    // Grains blown to the edge of the stage fade instead of being cut.
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 18.0, min(inset.x, inset.y));
}
