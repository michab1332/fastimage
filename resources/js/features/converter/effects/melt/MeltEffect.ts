import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOut, random } from '../easing';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import { castAt, SignCaster } from '../signs/SignCaster';
import type { ConversionEffect, Scene } from '../types';
import fragment from './melt.frag.glsl?raw';

/** Moments of the first phase, in seconds. */
const blastLasts = 0.75;
const liquidAt = 2.25;
const meltsFrom = 1.8;
const pooledAt = 3.2;
/** Parts of the last phase. */
const filledAt = 0.44;
const coldAt = 0.9;

const color = '255 128 36';
const emberCount = 46;
const sparkCount = 70;
const puffCount = 14;

/** What the metal looks like at the moment. */
type Metal = {
    heat: number;
    melted: number;
    waves: number;
    fire: number;
    /** Height of the pool. */
    pool: number;
};

/**
 * A blast of fire heats the photo until it melts into a boiling pool. The
 * metal rises again and cools down as the converted photo.
 */
export class MeltEffect implements ConversionEffect {
    readonly durations = { destroy: 3.4, hold: 1, rebuild: 3.1 };

    private readonly program = new PhotoProgram({
        vertex: fullscreenVertex,
        fragment,
    });
    private readonly caster = new SignCaster({
        glyph: 'melt',
        color,
        bends: [0.15, 0.1, 0.2, 0.45, 0.75],
    });
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, elapsed, progress } =
            scene;
        const { program } = this;
        const metal = this.metal(scene);
        const isRebuilding = phase === 'rebuild';

        drawDarkness(
            scene,
            isRebuilding
                ? 1 - ease(between(progress, 0.6, 1))
                : ease(between(this.clock, 0, 0.6)),
            '24 9 4',
        );
        drawGlow(scene, metal, this.clock);
        drawBar(context, rect);

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uConverted', isRebuilding ? 1 : 0);
        program.setUniform('uHeat', metal.heat);
        program.setUniform('uMelt', metal.melted);
        // It melts in lumps, but rises evenly like water.
        program.setUniform('uUneven', isRebuilding ? 0 : 0.45);
        program.setUniform('uPool', metal.pool);
        program.setUniform('uWaves', metal.waves);
        program.setUniform('uFire', metal.fire);
        program.setUniform(
            'uBlast',
            isRebuilding ? 0 : between(this.clock, castAt, castAt + blastLasts),
        );
        program.setUniform('uTime', this.clock);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawEmbers(scene, metal, this.clock);

        if (phase === 'destroy') {
            drawSparks(scene, this.clock - castAt);
            this.caster.draw(scene, elapsed);
        }

        if (isRebuilding) {
            drawSteam(scene, between(progress, filledAt + 0.06, 1));
        }
    }

    dispose() {
        this.program.dispose();
        this.caster.dispose();
    }

    private metal({ rect, height, phase, progress }: Scene): Metal {
        const pool = Math.min(rect.height * 0.3, height * 0.13);
        const flames = height * 0.3;

        if (phase === 'rebuild') {
            const risen = between(progress, 0.03, filledAt);

            return {
                heat: 1 - between(progress, filledAt - 0.12, coldAt),
                melted: 1 - ease(risen),
                waves:
                    4 +
                    (Math.sin(risen * Math.PI) * rect.height * 0.03 -
                        4 * ease(between(risen, 0.75, 1))),
                fire: flames * 0.5 * (1 - between(progress, 0, 0.3)),
                pool,
            };
        }

        const melted = between(this.clock, meltsFrom, pooledAt) ** 1.4;

        return {
            heat: between(this.clock, castAt + 0.08, liquidAt),
            melted,
            waves: 4 * between(melted, 0.6, 1),
            fire:
                flames *
                between(this.clock, castAt + 0.1, castAt + 0.6) *
                (1 - melted * 0.5),
            pool,
        };
    }
}

/** Hot metal lights up everything around it. */
function drawGlow({ context, rect }: Scene, metal: Metal, clock: number) {
    const strength =
        between(metal.heat, 0.1, 0.8) * (0.4 + Math.sin(clock * 9) * 0.03);

    if (strength <= 0) {
        return;
    }

    const height =
        rect.height - (rect.height - metal.pool) * ease(metal.melted);

    context.save();
    context.translate(
        rect.x + rect.width / 2,
        rect.y + rect.height - height / 2,
    );
    context.scale(rect.width * 0.5 + 34, height * 0.5 + 70);

    const glow = context.createRadialGradient(0, 0, 0, 0, 0, 1);

    glow.addColorStop(0, `rgb(${color} / ${strength})`);
    glow.addColorStop(1, `rgb(${color} / 0)`);
    context.fillStyle = glow;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
}

function drawEmbers(
    { context, rect, height }: Scene,
    { heat, melted, pool, fire }: Metal,
    clock: number,
) {
    const strength = between(heat, 0.3, 0.9) * between(fire, 0, 20);

    if (strength <= 0) {
        return;
    }

    const surface =
        rect.y + (rect.height - pool) * ease(Math.min(melted * 1.1, 1));

    context.save();
    context.globalCompositeOperation = 'lighter';

    for (let ember = 0; ember < emberCount; ember++) {
        const time = clock * (0.35 + random(ember) * 0.5) + random(ember + 0.2);
        const life = time % 1;
        const seed = ember + Math.floor(time) * 0.37;
        const x =
            rect.x +
            random(seed + 0.4) * rect.width +
            Math.sin(life * 7 + ember) * 12;
        const y =
            surface + 6 - life * height * (0.25 + random(seed + 0.6) * 0.45);
        const size = (1 + random(seed + 0.8) * 2) * (1 - life * 0.6);

        context.fillStyle = `rgb(255 ${Math.round(190 - life * 110)} 60 / ${(1 - life) * strength})`;
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
}

/** A sheaf of sparks sprays from the sign towards the viewer. */
function drawSparks({ context, width, height }: Scene, since: number) {
    const lasts = 0.95;

    if (since <= 0 || since >= lasts) {
        return;
    }

    const reach = Math.min(width, height);

    context.save();
    context.translate(width / 2, height * 0.44);
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';

    for (let spark = 0; spark < sparkCount; spark++) {
        const life = since / (lasts * (0.45 + random(spark) * 0.55));

        if (life >= 1) {
            continue;
        }

        const angle = random(spark + 0.3) * Math.PI * 2;
        const speed = reach * (0.5 + random(spark + 0.6) * 1.1);
        const at = (time: number) => {
            const nearer = 1 + time * (0.4 + random(spark + 0.9));

            return {
                x: Math.cos(angle) * speed * easeOut(time) * 0.6 * nearer,
                y:
                    (Math.sin(angle) * speed * easeOut(time) * 0.5 +
                        time ** 2 * reach * 0.45) *
                    nearer,
            };
        };
        const from = at(Math.max(since - 0.035, 0));
        const to = at(since);

        context.strokeStyle = `rgb(255 ${Math.round(225 - life * 130)} ${Math.round(150 - life * 130)} / ${1 - life})`;
        context.lineWidth = 1 + random(spark + 0.5) * 2.4;
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
    }

    context.restore();
}

function drawSteam({ context, rect, width }: Scene, progress: number) {
    if (progress <= 0 || progress >= 1) {
        return;
    }

    context.save();

    for (let puff = 0; puff < puffCount; puff++) {
        const from = random(puff) * 0.45;
        const life = between(progress, from, from + 0.55);
        const radius =
            Math.min(width * 0.09, 46) *
            (0.5 + life) *
            (0.7 + random(puff + 0.3) * 0.5);
        const x =
            rect.x +
            random(puff + 0.6) * rect.width +
            Math.sin(life * 4 + puff) * 10;
        const y =
            rect.y +
            rect.height * random(puff + 0.8) * 0.8 -
            life * rect.height * 0.3;
        const alpha = Math.sin(life * Math.PI) * 0.34;
        const shade = context.createRadialGradient(x, y, 0, x, y, radius);

        shade.addColorStop(0, `rgb(235 232 228 / ${alpha})`);
        shade.addColorStop(1, 'rgb(235 232 228 / 0)');
        context.fillStyle = shade;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    context.restore();
}
