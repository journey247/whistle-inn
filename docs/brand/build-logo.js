// Builds The Whistle Inn logo set as pure-vector SVG (all text converted to paths).
const fs = require('fs');
const path = require('path');
const opentype = require('opentype.js');
const sharp = require('sharp');

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

const C = { green: '#2F4F4F', gold: '#DAA520', cream: '#FBF8F1', ink: '#1F3333', sky: '#C9D7D9', snow: '#FFFFFF' };

const font = f => { const b = fs.readFileSync(path.join(process.cwd(), 'node_modules/@fontsource', f)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const CINZEL = font('cinzel/files/cinzel-latin-900-normal.woff');
const CINZEL7 = font('cinzel/files/cinzel-latin-700-normal.woff');
const PLAYFAIR = font('playfair-display/files/playfair-display-latin-800-italic.woff');


/** Serialize an opentype path ourselves (its toPathData() emits NaN for some coordinates). */
function pd(p) {
    const n = v => { if (!Number.isFinite(v)) throw new Error('bad glyph coordinate'); return +v.toFixed(2); };
    return p.commands.map(c => c.type === 'M' || c.type === 'L' ? `${c.type}${n(c.x)} ${n(c.y)}`
        : c.type === 'Q' ? `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`
        : c.type === 'C' ? `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}` : 'Z').join('');
}

/** Text as an SVG path, laid out from x=0 on baseline y=0. Returns { d, width }. */
function text(f, str, size, tracking = 0) {
    let x = 0; const parts = [];
    const glyphs = [...str].map(ch => f.charToGlyph(ch));
    glyphs.forEach((g, i) => {
        parts.push(pd(g.getPath(x, 0, size)));
        x += (g.advanceWidth / f.unitsPerEm) * size;
        if (i < glyphs.length - 1) {
            x += ((f.getKerningValue(g, glyphs[i + 1]) || 0) / f.unitsPerEm) * size + tracking;
        }
    });
    return { d: parts.join(''), width: x };
}
const centered = (f, str, size, cx, y, fill, tracking = 0, maxW = Infinity) => {
    const t = text(f, str, size, tracking);
    const k = Math.min(1, maxW / t.width);
    return `<path transform="translate(${(cx - (t.width * k) / 2).toFixed(1)} ${y}) scale(${k.toFixed(4)})" fill="${fill}" d="${t.d}"/>`;
};
/** Text bent around a circle (top arc reads left→right, bottom arc reads left→right too). */
function arcText(f, str, size, cx, cy, r, centerDeg, fill, tracking, bottom = false) {
    const glyphs = [...str].map(ch => f.charToGlyph(ch));
    const adv = glyphs.map(g => ((g.advanceWidth || 0) / f.unitsPerEm) * size + tracking);
    const total = adv.reduce((a, b) => a + b, 0) - tracking;
    const totalDeg = (total / r) * (180 / Math.PI);
    let deg = bottom ? centerDeg + totalDeg / 2 : centerDeg - totalDeg / 2;
    let out = '';
    glyphs.forEach((g, i) => {
        const half = (adv[i] - tracking) / 2;
        const midDeg = bottom ? deg - (half / r) * (180 / Math.PI) : deg + (half / r) * (180 / Math.PI);
        const a = ((midDeg - 90) * Math.PI) / 180;
        const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
        const rot = bottom ? midDeg - 180 : midDeg;
        const d = pd(g.getPath(-half, bottom ? size * 0.7 : 0, size));
        out += `<path fill="${fill}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(2)})" d="${d}"/>`;
        deg += ((bottom ? -1 : 1) * adv[i] / r) * (180 / Math.PI);
    });
    return out;
}

/** 4-4-0 steam locomotive and tender, facing right, in a 440×210 box (rails at y=200). */
function loco(fg, bg, { smoke = true } = {}) {
    const wheel = (cx, cy, r) => {
        const spokes = Array.from({ length: 10 }, (_, i) => {
            const a = (i * Math.PI) / 5;
            return `M${cx} ${cy}L${(cx + (r - 5) * Math.cos(a)).toFixed(1)} ${(cy + (r - 5) * Math.sin(a)).toFixed(1)}`;
        }).join('');
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fg}"/>
<circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="${bg}"/>
<path d="${spokes}" stroke="${fg}" stroke-width="${r > 20 ? 3.2 : 2.4}"/>
<circle cx="${cx}" cy="${cy}" r="${r > 20 ? 7 : 4}" fill="${fg}"/>`;
    };
    return `<g>
${smoke ? `<g fill="${fg}">
  <circle cx="376" cy="30" r="13"/><circle cx="356" cy="20" r="15"/><circle cx="333" cy="14" r="14"/>
  <circle cx="311" cy="18" r="11"/><circle cx="293" cy="12" r="8"/><circle cx="279" cy="16" r="5"/>
  <circle cx="365" cy="36" r="9"/><circle cx="343" cy="28" r="10"/>
</g>` : ''}
<!-- tender -->
<path fill="${fg}" d="M40 118h98v62H40z"/>
<path fill="${fg}" d="M44 118c6-14 20-16 28-8 8-12 24-12 32-2 8-10 24-8 30 10z"/>
<rect x="34" y="112" width="110" height="8" rx="2" fill="${fg}"/>
<rect x="52" y="134" width="74" height="4" fill="${bg}"/>
<rect x="44" y="178" width="96" height="6" fill="${fg}"/>
${wheel(66, 188, 13)}${wheel(114, 188, 13)}
<!-- cab -->
<path fill="${fg}" d="M146 74h62v86h-62z"/>
<path fill="${fg}" d="M138 64h78l-4 12h-70z"/>
<rect x="158" y="88" width="38" height="30" rx="3" fill="${bg}"/>
<rect x="176" y="88" width="3" height="30" fill="${fg}"/>
<!-- boiler + smokebox -->
<rect x="204" y="106" width="170" height="44" rx="14" fill="${fg}"/>
<rect x="364" y="98" width="38" height="58" rx="10" fill="${fg}"/>
<rect x="240" y="108" width="2" height="40" fill="${bg}"/><rect x="290" y="108" width="2" height="40" fill="${bg}"/><rect x="340" y="108" width="2" height="40" fill="${bg}"/>
<rect x="360" y="100" width="3" height="54" fill="${bg}"/>
<!-- domes, bell -->
<path fill="${fg}" d="M248 104c0-14 4-18 12-18s12 4 12 18z"/>
<path fill="${fg}" d="M300 104c0-16 5-20 13-20s13 4 13 20z"/>
<path fill="${fg}" d="M334 104c0-8 3-11 7-11s7 3 7 11z"/>
<!-- balloon stack -->
<path fill="${fg}" d="M372 96l4-36h14l4 36z"/>
<path fill="${fg}" d="M362 46h42l-8 18h-26z"/>
<rect x="360" y="42" width="46" height="6" rx="2" fill="${fg}"/>
<!-- headlight -->
<rect x="394" y="68" width="24" height="24" rx="3" fill="${fg}"/>
<path fill="${fg}" d="M390 66h32l-4-6h-24z"/>
<circle cx="412" cy="80" r="7" fill="${bg}"/><circle cx="412" cy="80" r="3.5" fill="${fg}"/>
<!-- running board, cylinder, rods -->
<rect x="200" y="148" width="214" height="7" rx="2" fill="${fg}"/>
<rect x="352" y="154" width="44" height="22" rx="4" fill="${fg}"/>
${wheel(222, 166, 32)}${wheel(296, 166, 32)}
${wheel(358, 186, 14)}${wheel(392, 186, 14)}
<rect x="222" y="171" width="76" height="6" rx="3" fill="${fg}"/>
<path d="M298 172L366 166" stroke="${fg}" stroke-width="6" stroke-linecap="round"/>
<!-- pilot (cowcatcher) -->
<path fill="${fg}" d="M398 168h12l30 32h-56z"/>
<path d="M398 178l-6 20M406 176l-2 22M414 180l2 18M422 186l6 12" stroke="${bg}" stroke-width="2.4"/>
<rect x="404" y="160" width="18" height="6" rx="1" fill="${fg}"/>
</g>`;
}

const pine = (x, base, h, fill) =>
    `<path fill="${fill}" d="M${x} ${base - h}l${h * 0.22} ${h * 0.35}h-${h * 0.09}l${h * 0.2} ${h * 0.3}h-${h * 0.09}l${h * 0.22} ${h * 0.35}h-${h * 0.92}l${h * 0.22}-${h * 0.35}h-${h * 0.09}l${h * 0.2}-${h * 0.3}h-${h * 0.09}z"/>`;

function scene(cx, base, r, clipId) {
    // mountains, pines and ground inside an arch of radius r centred on (cx, base)
    return `<clipPath id="${clipId}"><path d="M${cx - r} ${base}A${r} ${r} 0 0 1 ${cx + r} ${base}z"/></clipPath>
<g clip-path="url(#${clipId})">
  <path fill="${C.sky}" d="M${cx - r} ${base}L${cx - 130} ${base - 120}l40 30 50-70 60 55 40-25 80 130z"/>
  <path fill="${C.snow}" d="M${cx - 40} ${base - 160}l-20 26 12-4 10 10 8-12 12 6z"/>
  <path fill="${C.snow}" d="M${cx - 130} ${base - 120}l-14 18 10-2 6 6 8-8z"/>
  ${pine(cx - r + 30, base, 70, C.green)}${pine(cx - r + 55, base, 95, C.green)}
  ${pine(cx + r - 35, base, 85, C.green)}${pine(cx + r - 60, base, 60, C.green)}
  <path fill="${C.green}" d="M${cx - r} ${base}q${r} -22 ${r * 2} 0z"/>
</g>`;
}

const svg = (w, h, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n${body}\n</svg>\n`;

const TAG = 'STAY · SWIM · WATCH THE TRAINS';

// 1. Primary logo (stacked badge)
{
    const W = 800, H = 640, cx = 400, base = 330, r = 250;
    const body = `
<path d="M${cx - r} ${base}A${r} ${r} 0 0 1 ${cx + r} ${base}" fill="none" stroke="${C.gold}" stroke-width="8"/>
${scene(cx, base, r - 6, 'arch')}
<g transform="translate(${cx - 198} ${base - 190}) scale(0.9)">${loco(C.green, C.cream)}</g>
<rect x="70" y="${base + 6}" width="${W - 140}" height="4" fill="${C.gold}"/>
${centered(PLAYFAIR, 'The', 78, cx, base + 86, C.green)}
${centered(CINZEL, 'WHISTLE INN', 112, cx, base + 196, C.green, 4, 640)}
<rect x="70" y="${base + 220}" width="${W - 140}" height="4" fill="${C.gold}"/>
${centered(CINZEL7, TAG, 30, cx, base + 272, C.ink, 5, 600)}`;
    fs.writeFileSync(path.join(OUT, 'whistle-inn-logo.svg'), svg(W, H, `<rect width="100%" height="100%" fill="${C.cream}"/>${body}`));
    fs.writeFileSync(path.join(OUT, 'whistle-inn-logo-transparent.svg'), svg(W, H, body));
}

// 2. Horizontal lockup (headers, email, letterhead)
{
    const W = 1000, H = 260;
    const body = `
<g transform="translate(10 20) scale(0.95)">${loco(C.green, C.cream)}</g>
<rect x="440" y="40" width="3" height="180" fill="${C.gold}"/>
${centered(PLAYFAIR, 'The', 56, 720, 92, C.green)}
${centered(CINZEL, 'WHISTLE INN', 80, 720, 180, C.green, 3, 480)}
<rect x="480" y="200" width="480" height="3" fill="${C.gold}"/>`;
    fs.writeFileSync(path.join(OUT, 'whistle-inn-horizontal.svg'), svg(W, H, `<rect width="100%" height="100%" fill="${C.cream}"/>${body}`));
}

// 3. Square icon (Google, Facebook, Stripe, favicon)
{
    const S = 512;
    const body = `
<rect width="${S}" height="${S}" rx="96" fill="${C.green}"/>
<rect x="18" y="18" width="${S - 36}" height="${S - 36}" rx="80" fill="none" stroke="${C.gold}" stroke-width="10"/>
<path fill="#3F6464" d="M40 360L150 220l50 40 70-90 90 90 50-30 90 130z"/>
<path fill="${C.cream}" d="M270 170l-24 30 14-4 10 10 10-12 16 8z"/>
<g transform="translate(38 150) scale(0.98)">${loco(C.cream, C.green)}</g>
<rect x="40" y="358" width="${S - 80}" height="8" rx="4" fill="${C.gold}"/>
<path d="M60 386h392M60 404h392" stroke="${C.cream}" stroke-width="5" opacity="0.9"/>
<path d="${Array.from({ length: 14 }, (_, i) => `M${72 + i * 28} 380v30`).join('')}" stroke="${C.cream}" stroke-width="5" opacity="0.9"/>`;
    fs.writeFileSync(path.join(OUT, 'whistle-inn-icon.svg'), svg(S, S, body));
}

// 4. Round stamp (coasters, stickers, review card)
{
    const S = 600, cx = 300, cy = 300;
    const body = `
<circle cx="${cx}" cy="${cy}" r="290" fill="${C.cream}" stroke="${C.green}" stroke-width="12"/>
<circle cx="${cx}" cy="${cy}" r="196" fill="none" stroke="${C.green}" stroke-width="4"/>
${arcText(CINZEL, 'THE WHISTLE INN', 52, cx, cy, 228, 0, C.green, 6)}
${arcText(CINZEL7, 'ALTA · CALIFORNIA', 32, cx, cy, 236, 180, C.green, 6, true)}
<circle cx="${cx - 238}" cy="${cy}" r="7" fill="${C.gold}"/><circle cx="${cx + 238}" cy="${cy}" r="7" fill="${C.gold}"/>
<clipPath id="disc"><circle cx="${cx}" cy="${cy}" r="190"/></clipPath>
<g clip-path="url(#disc)">
  <circle cx="${cx}" cy="${cy}" r="190" fill="${C.green}"/>
  <path fill="#3F6464" d="M100 392L200 262l40 30 60-80 80 80 40-30 90 130z"/>
  <g transform="translate(96 208) scale(0.93)">${loco(C.cream, C.green)}</g>
  <rect x="100" y="398" width="400" height="7" fill="${C.gold}"/>
  <path d="M150 420h300M150 436h300" stroke="${C.cream}" stroke-width="4"/>
  <path d="${Array.from({ length: 11 }, (_, i) => `M${160 + i * 28} 414v28`).join('')}" stroke="${C.cream}" stroke-width="4"/>
</g>`;
    fs.writeFileSync(path.join(OUT, 'whistle-inn-stamp.svg'), svg(S, S, body));
}

// 5. Favicon monogram: the locomotive is mush at 16–32 px, so tiny sizes get a "W".
{
    const S = 64;
    const t = text(CINZEL, 'W', 46, 0);
    const body = `<rect width="64" height="64" rx="12" fill="${C.green}"/>
<rect x="3" y="3" width="58" height="58" rx="10" fill="none" stroke="${C.gold}" stroke-width="3"/>
<path transform="translate(${(32 - t.width / 2).toFixed(1)} 48)" fill="${C.cream}" d="${t.d}"/>`;
    fs.writeFileSync(path.join(OUT, 'whistle-inn-favicon.svg'), svg(S, S, body));
}

// PNG exports
(async () => {
    for (const [f, w] of [['whistle-inn-logo', 1600], ['whistle-inn-horizontal', 2000], ['whistle-inn-icon', 512], ['whistle-inn-stamp', 1200]]) {
        await sharp(path.join(OUT, f + '.svg'), { density: 300 }).resize({ width: w }).png().toFile(path.join(OUT, f + '.png'));
    }
    for (const s of [16, 32, 48]) await sharp(path.join(OUT, 'whistle-inn-favicon.svg'), { density: 600 }).resize(s, s).png().toFile(path.join(OUT, `favicon-${s}.png`));
    await sharp(path.join(OUT, 'whistle-inn-icon.svg'), { density: 300 }).resize(180, 180).png().toFile(path.join(OUT, 'apple-touch-icon.png'));
    console.log('done', fs.readdirSync(OUT).join(' '));
})();
