#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform sampler2D uCircle;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform float uPixelRatio;
uniform float uConverted; // 1 once the strips belong to the new photo
uniform float uTrapped; // 0 for an untouched photo, 1 inside the circle
uniform float uDrawn; // how much of the circle has been drawn
uniform float uPower; // how brightly the circle shines
uniform float uSpin; // how far the circle has turned, in radians
uniform float uTime;

in vec3 vNormal;
in vec2 vUv;
in float vExtra; // up to 1 the height above the floor, then one of `surfaces` in TrapEffect.ts

out vec4 outColor;

const vec3 VIOLET = vec3(0.62, 0.3, 1.0);
const float TURN = 6.2831853;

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

vec4 photo(vec3 normal) {
    vec4 color = mix(texture(uPhoto, vUv), texture(uResult, vUv), uConverted);
    float low = exp(-vExtra * 5.0);

    color.rgb *= mix(1.0, 0.45 + 0.55 * abs(normal.z), uTrapped);
    color.rgb = mix(color.rgb, VIOLET * color.a * 1.25, low * 0.75 * uTrapped);

    return color;
}

vec4 circle() {
    vec2 point = vUv * 2.0 - 1.0;
    float radius = length(point);
    float turn = radius > 0.64 ? uSpin : -uSpin * 0.6;
    vec2 turned = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * point;
    float lines = texture(uCircle, turned * 0.5 + 0.5).a;
    float sweep = fract(atan(point.x, -point.y) / TURN + 1.0);
    float isDrawn = smoothstep(0.0, 0.04, uDrawn * 1.05 - sweep);
    float tip = exp(-abs(uDrawn - sweep) * 40.0) * step(uDrawn, 0.999) * smoothstep(0.08, 0.0, abs(radius - 0.95));
    float inside = smoothstep(1.0, 0.94, radius);
    float smoke = noise(turned * 3.0 + uTime * 0.25) * noise(turned * 6.0 - uTime * 0.4);
    float pulse = 0.85 + 0.15 * sin(uTime * 5.0 - radius * 9.0);
    float glow = lines * pulse * uPower;

    vec3 color = VIOLET * (glow * 1.5 + smoke * 0.55 * uPower) + vec3(1.0, 0.9, 1.0) * lines * lines * 0.45 * uPower;
    float dark = inside * 0.82;

    return vec4(color * inside, dark) * isDrawn + vec4(vec3(1.0, 0.85, 1.0) * tip, tip);
}

/** Light that rises from the edge of the circle. */
vec4 curtain() {
    float height = vUv.y;
    float streaks = noise(vec2(vUv.x * 70.0 + uTime * 0.6, height * 1.4 - uTime * 1.3));
    float rays = noise(vec2(vUv.x * 26.0 - uTime * 0.5, 3.0));
    float glow = pow(1.0 - height, 2.2) * (0.2 + streaks * streaks * 0.75) * (0.4 + rays);
    float isDrawn = smoothstep(0.0, 0.04, uDrawn * 1.05 - vUv.x);

    return vec4(mix(VIOLET, vec3(1.0, 0.8, 1.0), streaks * 0.3), 0.15) * glow * 0.8 * uPower * isDrawn;
}

/** Links that are seen from the front and from the side in turns. */
vec4 chain() {
    vec2 place = vec2(fract(vUv.x) - 0.5, vUv.y - 0.5);
    float isFront = step(1.0, mod(vUv.x, 2.0));
    vec2 size = isFront > 0.5 ? vec2(0.4, 0.2) : vec2(0.52, 0.0);
    vec2 inner = abs(place) - vec2(size.x - size.y, 0.0);
    float link = abs(length(max(inner, 0.0)) - size.y);
    float body = smoothstep(0.11, 0.05, link);
    float glow = exp(-link * 9.0) * 0.45 * smoothstep(0.5, 0.25, abs(place.y));
    vec3 color = mix(VIOLET, vec3(1.0, 0.92, 1.0), smoothstep(0.07, 0.0, link) * 0.8);

    return vec4(color, 0.8) * max(body, glow);
}

vec4 mote() {
    float glow = smoothstep(0.5, 0.0, length(vUv - 0.5));

    return vec4(mix(VIOLET, vec3(1.0), glow * 0.5), 0.3) * glow * glow * uPower;
}

void main() {
    vec2 point = gl_FragCoord.xy / uPixelRatio;
    point.y = uStage.y - point.y;
    vec4 color;

    if (vExtra <= 1.0) {
        color = photo(normalize(vNormal));
    } else if (vExtra < 2.5) {
        color = circle();
    } else if (vExtra < 3.5) {
        color = curtain();
    } else if (vExtra < 4.5) {
        color = chain();
    } else {
        color = mote();
    }

    if (color.a < 0.002 && max(color.r, color.b) < 0.004) {
        discard;
    }

    vec2 inset = min(point, uStage - point);

    outColor = color * smoothstep(0.0, 14.0, min(inset.x, inset.y));
}
