/**
 * CIPHRA AUREL — UI RENDERER
 * Preserves the exact visual identity of the 800×480 screen:
 * - Mathematical SVG 7-segment clock digits
 * - Spanish localized date (Share Tech Mono)
 * - Canvas 25-row × 6-dot visualizer (Retina scaled)
 * - Dots bounce VERTICALLY (up/down) driven by real microphone FFT data
 * - Activation wave animation on wake-word detection
 * - Responsive viewport fitting
 */

const UIRenderer = (() => {
    const W = 800;
    const H = 480;
    const SCALE = 2; // Retina sharpness

    /* ---------- SVG 7-Segment Constants ---------- */
    const NS = 'http://www.w3.org/2000/svg';
    const T = 16;
    const DW = 91;
    const DH = 150;
    const GAP = 2.5;

    const hx = (x, y, l) => [
        [x, y + T / 2],
        [x + T / 2, y],
        [x + l - T / 2, y],
        [x + l, y + T / 2],
        [x + l - T / 2, y + T],
        [x + T / 2, y + T]
    ];

    const vx = (x, y, l) => [
        [x + T / 2, y],
        [x + T, y + T / 2],
        [x + T, y + l - T / 2],
        [x + T / 2, y + l],
        [x, y + l - T / 2],
        [x, y + T / 2]
    ];

    const HL = DW - 2 * (T + GAP);

    const SEGS = [
        hx(T + GAP, 0, HL),
        vx(DW - T, 2, 69),
        vx(DW - T, 79, 69),
        hx(T + GAP, DH - T, HL),
        vx(0, 79, 69),
        vx(0, 2, 69),
        hx(T + GAP, DH / 2 - T / 2, HL)
    ];

    const MAP = [
        'abcdef',   // 0
        'bc',       // 1
        'abdeg',    // 2
        'abcdg',    // 3
        'bcfg',     // 4
        'acdfg',    // 5
        'acdefg',   // 6
        'abc',      // 7
        'abcdefg',  // 8
        'abcdfg'    // 9
    ];

    const DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
    const MONTHS = [
        'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
        'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
    ];

    /* ---------- Visualizer Layout Constants ---------- */
    const ROWS = 25;
    const MAX_DOTS = 6;
    const DOT_D = 8;
    const COL_PITCH = 14;
    const EDGE = 15;
    const MARGIN_Y = 20;
    const COLOR = '#FFD84A';
    const rowPitch = (H - 2 * MARGIN_Y) / (ROWS - 1);

    // Max vertical bounce in pixels (dots move up/down with mic energy)
    const MAX_BOUNCE = 6;

    let stageEl = null;
    let canvasEl = null;
    let ctx = null;
    let dateEl = null;
    let commanderIndicatorEl = null;
    const digitSVGs = [];

    // Fallback simulation state when mic is not available
    const cur = Array(ROWS * 2).fill(0.3);
    const tgt = Array(ROWS * 2).fill(0.3);
    const nextAt = Array(ROWS * 2).fill(0);
    let level = 0;
    let levelTgt = 0;
    let levelNext = 0;
    let alpha = 0;

    // Independent per-side, per-row smooth vertical bounce (50 bands)
    const rowBounce = new Float32Array(ROWS * 2).fill(0);

    // Activation Animation State
    let activationStartTime = -9999;
    const ACTIVATION_DURATION = 1400; // ms

    function makeDigit() {
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${DW} ${DH}`);
        svg.setAttribute('width', DW);
        svg.setAttribute('height', DH);

        SEGS.forEach(pts => {
            const polygon = document.createElementNS(NS, 'polygon');
            polygon.setAttribute('points', pts.map(p => p.join(',')).join(' '));
            polygon.setAttribute('class', 'seg');
            svg.appendChild(polygon);
        });

        return svg;
    }

    function setDigit(svg, n) {
        const lit = MAP[n] || '';
        svg.querySelectorAll('.seg').forEach((el, i) => {
            el.classList.toggle('on', lit.includes('abcdefg'[i]));
        });
    }

    function initClock() {
        ['hh', 'mm'].forEach(id => {
            const container = document.getElementById(id);
            if (!container) return;
            container.replaceChildren();
            for (let i = 0; i < 2; i++) {
                const digit = makeDigit();
                container.appendChild(digit);
                digitSVGs.push(digit);
            }
        });
    }

    function updateClock() {
        const d = new Date();
        const hhmm = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');

        [...hhmm].forEach((c, i) => {
            if (digitSVGs[i]) {
                setDigit(digitSVGs[i], Number(c));
            }
        });

        if (dateEl) {
            dateEl.textContent = `${DAYS[d.getDay()]}, ${d.getDate()} DE ${MONTHS[d.getMonth()]} DE ${d.getFullYear()}`;
        }
    }

    function initCanvas() {
        canvasEl = document.getElementById('viz');
        if (!canvasEl) return;
        ctx = canvasEl.getContext('2d');
        canvasEl.width = W * SCALE;
        canvasEl.height = H * SCALE;
        ctx.scale(SCALE, SCALE);
    }

    function triggerActivationAnimation() {
        activationStartTime = performance.now();
    }

    function getSimulatedValues(now) {
        const out = new Array(ROWS * 2);
        if (now > levelNext) {
            levelTgt = Math.random() < 0.2 ? 0.1 : 0.45 + Math.random() * 0.55;
            levelNext = now + 120 + Math.random() * 220;
        }

        level += (levelTgt - level) * 0.15;

        for (let i = 0; i < ROWS * 2; i++) {
            if (now > nextAt[i]) {
                tgt[i] = Math.random();
                nextAt[i] = now + 80 + Math.random() * 160;
            }
            cur[i] += (tgt[i] - cur[i]) * 0.25;
            out[i] = level * (0.3 + 0.7 * cur[i]);
        }
        return out;
    }

    function renderVisualizerFrame(now, isListening, realSpectrumValues = null) {
        if (!ctx) return;

        // Smooth transition alpha for entering/leaving listening mode
        alpha += ((isListening ? 1 : 0) - alpha) * 0.12;

        ctx.clearRect(0, 0, W, H);

        if (alpha > 0.01) {
            let v = realSpectrumValues ? realSpectrumValues.slice() : getSimulatedValues(now);

            // --- Compute per-band vertical bounce target from spectrum energy ---
            for (let side = 0; side < 2; side++) {
                for (let r = 0; r < ROWS; r++) {
                    const idx = side * ROWS + r;
                    const energy = v[idx] || 0;
                    const osc = Math.sin(now * 0.008 + r * 0.35 + side * 1.5) * 0.3 + 0.7;
                    const targetBounce = energy * MAX_BOUNCE * osc;
                    rowBounce[idx] += (targetBounce - rowBounce[idx]) * 0.18;
                }
            }

            // --- Activation wave animation (gaussian pulse from center outward) ---
            const activationElapsed = now - activationStartTime;
            if (activationElapsed >= 0 && activationElapsed < ACTIVATION_DURATION) {
                const progress = activationElapsed / ACTIVATION_DURATION;
                const center = (ROWS - 1) / 2;

                for (let r = 0; r < ROWS; r++) {
                    const distFromCenter = Math.abs(r - center) / center;
                    const wavePhase = distFromCenter - progress * 1.5;
                    const waveIntensity = Math.exp(-wavePhase * wavePhase * 18);
                    const activationBoost = waveIntensity * (1.0 - progress * 0.4);

                    for (let side = 0; side < 2; side++) {
                        const idx = side * ROWS + r;
                        const baseVal = v[idx] || 0;
                        v[idx] = Math.min(1.0, baseVal * 0.5 + activationBoost * 0.95);
                        rowBounce[idx] = Math.max(rowBounce[idx], activationBoost * MAX_BOUNCE * 1.2);
                    }
                }
            }

            ctx.globalAlpha = alpha;
            ctx.fillStyle = COLOR;

            for (let r = 0; r < ROWS; r++) {
                const baseY = MARGIN_Y + r * rowPitch;
                const dir = (r % 2 === 0) ? -1 : 1;

                for (let side = 0; side < 2; side++) {
                    const idx = side * ROWS + r;
                    const rawVal = v[idx] || 0;
                    const n = Math.max(0, Math.round(rawVal * MAX_DOTS));
                    const y = baseY + dir * rowBounce[idx];

                    for (let k = 0; k < n; k++) {
                        const x = side === 0
                            ? EDGE + DOT_D / 2 + k * COL_PITCH
                            : W - EDGE - DOT_D / 2 - k * COL_PITCH;

                        ctx.beginPath();
                        ctx.arc(x, y, DOT_D / 2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            ctx.globalAlpha = 1;
        }
    }

    function fitStage() {
        if (!stageEl) return;
        const scale = Math.min(innerWidth / W, innerHeight / H);
        stageEl.style.transform = `scale(${scale})`;
        stageEl.style.transformOrigin = 'center center';
    }

    function setVisualState(isListening) {
        if (stageEl) {
            stageEl.classList.toggle('listening', isListening);
        }
        if (commanderIndicatorEl) {
            commanderIndicatorEl.classList.toggle('active', isListening);
        }
    }

    function init() {
        stageEl = document.getElementById('stage');
        dateEl = document.getElementById('date');
        commanderIndicatorEl = document.querySelector('.commander-indicator');

        initClock();
        initCanvas();
        updateClock();
        setInterval(updateClock, 1000);

        window.addEventListener('resize', fitStage);
        fitStage();

        console.info('[UIRenderer] UI Renderer initialized.');
    }

    return {
        init,
        renderVisualizerFrame,
        setVisualState,
        triggerActivationAnimation,
        fitStage
    };
})();

window.UIRenderer = UIRenderer;
