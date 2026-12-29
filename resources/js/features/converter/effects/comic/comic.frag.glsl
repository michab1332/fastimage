#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uResult;
uniform vec2 uStage; // size of the stage in CSS pixels
uniform vec4 uRect; // x, y, width and height of the photo
uniform float uPixelRatio;
uniform float uTime;
uniform float uPrint; // how much of the photo has turned into print, 0 to 1
uniform float uSplit; // how far apart the panels are, 0 to 1
uniform float uWild; // 1 while every panel keeps changing its style
uniform float uReturn; // panels switching to the new photo one by one, 0 to 1

out vec4 outColor;

const vec3 INK = vec3(0.07, 0.05, 0.1);
const vec3 PAPER = vec3(1.0, 0.985, 0.94);
const vec3 CYAN = vec3(0.0, 0.74, 0.95);
const vec3 MAGENTA = vec3(0.96, 0.1, 0.52);
const vec3 YELLOW = vec3(1.0, 0.87, 0.05);
const float DOT = 5.5; // distance between the dots of the print

float hash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1137, 0.1367));
    p += dot(p, p.yzx + 31.7);

    return fract((p.x + p.y) * p.z);
}

vec2 rotate(vec2 v, float angle) {
    float s = sin(angle);
    float c = cos(angle);

    return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}

vec4 over(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
}

// The photo at `p`, in pixels from its corner, on white paper.
vec3 photoAt(vec2 p, bool isNew) {
    vec2 uv = p / uRect.zw;
    vec4 color = isNew ? texture(uResult, uv) : texture(uPhoto, uv);

    return color.rgb + PAPER * (1.0 - color.a);
}

float lightAt(vec2 p, bool isNew) {
    return dot(photoAt(p, isNew), vec3(0.3, 0.59, 0.11));
}

// Coverage of a dot whose area stands for `amount` of ink.
float dotOf(vec2 offset, float amount, float size) {
    float radius = sqrt(clamp(amount, 0.0, 1.0)) * size * 0.72;

    return 1.0 - smoothstep(radius - 0.6, radius + 0.6, length(offset));
}

// One colour of ink printed as a slanted grid of dots.
float screen(vec2 p, float angle, int channel, bool isNew) {
    vec2 grid = rotate(p, angle) / DOT;
    vec2 middle = floor(grid) + 0.5;
    float ink = 1.0 - photoAt(rotate(middle * DOT, -angle), isNew)[channel];

    return dotOf((grid - middle) * DOT, ink * ink * 0.55 + ink * 0.42 - 0.02, DOT);
}

// Dark lines wherever the brightness changes quickly.
float outline(vec2 p, bool isNew) {
    float e = 1.6;
    float dx = lightAt(p + vec2(e, 0.0), isNew) - lightAt(p - vec2(e, 0.0), isNew);
    float dy = lightAt(p + vec2(0.0, e), isNew) - lightAt(p - vec2(0.0, e), isNew);

    return smoothstep(0.09, 0.2, length(vec2(dx, dy)));
}

vec3 colourPrint(vec2 p, vec2 slip, bool isNew) {
    vec3 color = PAPER;
    color *= mix(vec3(1.0), YELLOW, screen(p, 0.0, 2, isNew));
    color *= mix(vec3(1.0), MAGENTA, screen(p + slip, 1.31, 1, isNew));
    color *= mix(vec3(1.0), CYAN, screen(p - slip, 0.26, 0, isNew));

    return color;
}

// Two inks: flat shadows, dotted midtones.
vec3 popArt(vec2 p, vec3 shadow, vec3 middle, vec3 light, bool isNew) {
    vec2 grid = rotate(p, 0.785) / (DOT * 1.5);
    vec2 center = floor(grid) + 0.5;
    float tone = lightAt(rotate(center * DOT * 1.5, -0.785), isNew);
    float dots = dotOf((grid - center) * DOT * 1.5, (0.85 - tone) * 1.7, DOT * 1.5);
    vec3 color = mix(light, middle, dots);

    return mix(shadow, color, smoothstep(0.24, 0.28, lightAt(p, isNew)));
}

// Ink only: the darker the place, the more layers of strokes.
vec3 hatched(vec2 p, vec3 paper, vec3 ink, bool isNew) {
    float tone = lightAt(p, isNew);
    float wobble = sin(p.x * 0.09) * 0.8 + sin(p.y * 0.07) * 0.8;
    float first = abs(fract((p.x + p.y + wobble) / 7.0) - 0.5) * 7.0;
    float second = abs(fract((p.x - p.y + wobble) / 7.0) - 0.5) * 7.0;
    float strokes = max(
        1.0 - smoothstep(0.0, 0.8, first - (0.75 - tone) * 3.4),
        1.0 - smoothstep(0.0, 0.8, second - (0.45 - tone) * 5.0)
    );

    return mix(paper, ink, clamp(strokes, 0.0, 1.0));
}

vec3 inStyle(float style, vec2 p, vec2 slip, bool isNew) {
    float line = outline(p, isNew);

    if (style < 0.5) {
        return mix(colourPrint(p, slip, isNew), INK, line * 0.85);
    }

    if (style < 1.5) {
        return mix(popArt(p, vec3(0.16, 0.05, 0.4), MAGENTA, vec3(1.0, 0.9, 0.35), isNew), INK, line);
    }

    if (style < 2.5) {
        return mix(hatched(p, PAPER, INK, isNew), INK, line);
    }

    // A negative: light strokes on black paper.
    return mix(popArt(p, vec3(0.05, 0.04, 0.12), vec3(0.1, 0.25, 0.75), CYAN, isNew), vec3(1.0, 0.95, 0.6), line);
}

// Distance from the nearest edge of a panel, positive inside of it.
float panelEdge(float panel, vec2 p) {
    vec2 size = uRect.zw;
    float across = dot(p - size * vec2(0.5, 0.46), normalize(vec2(0.13, 1.0)));
    float upper = dot(p - size * vec2(0.6, 0.23), normalize(vec2(1.0, 0.2)));
    float lower = dot(p - size * vec2(0.37, 0.73), normalize(vec2(1.0, -0.24)));

    float row = panel < 2.0 ? -across : across;
    float column = panel < 2.0 ? upper : lower;
    column *= mod(panel, 2.0) < 0.5 ? -1.0 : 1.0;

    vec2 border = min(p, size - p);

    return min(min(row, column), min(border.x, border.y));
}

vec2 panelMiddle(float panel) {
    vec2 place = panel < 2.0
        ? vec2(panel < 0.5 ? 0.3 : 0.8, 0.22)
        : vec2(panel < 2.5 ? 0.18 : 0.69, 0.74);

    return place * uRect.zw;
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uStage.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
    vec2 local = point - uRect.xy;
    float unit = min(1.0, min(uRect.z, uRect.w) / 220.0);
    float frame = floor(uTime * 6.0);
    vec4 color = vec4(0.0);

    for (float panel = 0.0; panel < 4.0; panel++) {
        vec2 middle = panelMiddle(panel);
        float beat = floor(uTime * 1.9 + panel * 0.31);
        bool isNew = uReturn > 0.06 + panel * 0.22;
        float isWild = isNew ? 0.0 : uWild;

        // Panels jump apart and tilt a little; a changed one lands from above.
        float landed = clamp((uReturn - 0.06 - panel * 0.22) / 0.14, 0.0, 1.0);
        float lift = isNew ? (1.0 - landed) * 0.16 : 0.0;
        vec2 away = normalize(middle - uRect.zw * 0.5) * 13.0 * unit;
        away += (vec2(hash(vec2(beat, panel)), hash(vec2(beat, panel + 9.0))) - 0.5) * 7.0 * unit * isWild;
        float tilt = (hash(vec2(beat, panel + 5.0)) - 0.5) * 0.055 * uSplit * isWild;
        vec2 p = rotate(local - middle - away * uSplit, tilt) / (1.0 + lift) + middle;

        float edge = panelEdge(panel, p);
        float gutter = 2.0 * unit * uSplit;
        float cover = uSplit > 0.0 ? smoothstep(gutter - 0.6, gutter + 0.6, edge) : step(0.0, edge);

        // The colours of a badly aligned print stick out from behind the panel.
        vec2 slip = vec2(5.0, 4.0) * unit * uSplit;
        float ghostCyan = smoothstep(gutter - 0.6, gutter + 0.6, panelEdge(panel, p + slip)) * uSplit;
        float ghostMagenta = smoothstep(gutter - 0.6, gutter + 0.6, panelEdge(panel, p - slip)) * uSplit;
        color = over(vec4(CYAN, 1.0) * ghostCyan, color);
        color = over(vec4(MAGENTA, 1.0) * ghostMagenta, color);

        if (cover <= 0.0) {
            continue;
        }

        // While wild, every style also has its own close-up.
        float zoom = 1.0 + 0.5 * hash(vec2(beat, panel + 2.0)) * isWild;
        vec2 source = middle + (p - middle) / zoom;
        vec4 original = isNew
            ? texture(uResult, source / uRect.zw)
            : texture(uPhoto, source / uRect.zw);

        // The print spreads from a corner as growing dots.
        vec2 grid = rotate(p, 0.6) / 13.0;
        float place = dot(p / uRect.zw, vec2(0.5));
        float grown = clamp(uPrint * 1.7 - place, 0.0, 0.7) / 0.7;
        float printed = uPrint >= 1.0 ? 1.0 : dotOf((fract(grid) - 0.5) * 13.0, grown * grown * 1.35, 13.0);
        printed *= step(0.001, grown);

        vec4 content = original;

        if (printed > 0.0) {
            float style = mod(beat + panel, 4.0) * isWild;
            vec2 misprint = vec2(1.5, -1.0) + (vec2(hash(vec2(frame, 1.0)), hash(vec2(frame, 2.0))) - 0.5) * 2.0;
            content = mix(original, vec4(inStyle(style, source, misprint, isNew), 1.0), printed);
        }

        float border = (1.0 - smoothstep(gutter + 2.4 * unit, gutter + 2.4 * unit + 1.0, edge)) * uSplit;
        content = mix(content, vec4(INK, 1.0), border);
        color = over(content * cover, color);
    }

    outColor = color;
}
