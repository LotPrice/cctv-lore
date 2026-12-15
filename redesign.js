// Перетаскиваемые окна + выход на передний план
let zTop = 66;
function makeDraggable(win, handle) {
    if (!win || !handle) return;
    win.addEventListener('mousedown', () => { win.style.zIndex = ++zTop; });
    handle.addEventListener('mousedown', e => {
        if (e.target.closest('.os-close, #close-terminal, #close-password')) return;
        const r = win.getBoundingClientRect();
        const p = (win.offsetParent || document.body).getBoundingClientRect();
        const dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = ev => {
            win.style.left = (ev.clientX - dx - p.left) + 'px';
            win.style.top = Math.max(0, ev.clientY - dy - p.top) + 'px';
        };
        const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
        e.preventDefault();
    });
}
document.querySelectorAll('.os-window').forEach(w => makeDraggable(w, w.querySelector('.os-title-bar')));
makeDraggable(document.getElementById('terminal-window'), document.getElementById('terminal-header'));
makeDraggable(document.getElementById('password-window'), document.getElementById('password-header'));

// ===== Диктофон на столе =====
(function () {
    const zone = document.getElementById('dictaphone-zone');
    const bg = document.getElementById('room-bg');
    const subs = document.getElementById('dict-subs');
    if (!zone || !bg || !subs) return;

    // Положение диктофона относительно самой картинки (object-fit: contain)
    const R = { l: 0.5565, t: 0.841, w: 0.1513, h: 0.112 };
    function place() {
        const W = innerWidth, H = innerHeight;
        const nw = bg.naturalWidth || 16, nh = bg.naturalHeight || 9;
        const s = Math.min(W / nw, H / nh), iw = nw * s, ih = nh * s;
        Object.assign(zone.style, {
            left: (W - iw) / 2 + iw * R.l + 'px', top: (H - ih) / 2 + ih * R.t + 'px',
            width: iw * R.w + 'px', height: ih * R.h + 'px'
        });
    }
    bg.addEventListener('load', place); addEventListener('resize', place); place();

    // Текст записи. show: что видно в субтитрах, say: что произносит голос
    const SEG = [
        { show: 'И так, сегодня 10.12, 2026 года.', say: 'И так. Сегодня десятое двенадцатое, две тысячи двадцать шестого года.' },
        { show: 'Я уже слежу за ними долго, но толку от этого не вижу.', say: 'Я уже слежу за ними долго, но толку от этого не вижу.' },
        { show: 'Это «невидимка» так и не появился, а игроки бездействуют.', say: 'Этот невидимка так и не появился, а игроки бездействуют.' },
        { show: 'Думаю, с 7 циклом всё изменится.', say: 'Думаю, с седьмым циклом всё изменится.' },
        { show: 'И нужно бы камеры подключить и позвать…', say: 'И нужно бы камеры подключить и позвать' }
    ];
    const FULL = SEG.map(s => s.show).join(' ') + ' [неразборчиво]';

    let token = 0, playing = false, audio = null, ctx = null, hiss = null;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const click = () => { try { clickSound.currentTime = 0; clickSound.play().catch(() => {}); } catch (e) {} };
    const show = t => { subs.innerHTML = '<small>● ДИКТОФОН · ЗАПИСЬ</small>' + t; subs.classList.add('on'); };

    function ruVoice() {
        if (!('speechSynthesis' in window)) return null;
        const v = speechSynthesis.getVoices().filter(x => /^ru/i.test(x.lang));
        return v.find(x => /pavel|dmitry|yuri|maxim|male|павел|дмитрий|юрий|максим/i.test(x.name)) || v[0] || null;
    }
    if ('speechSynthesis' in window) speechSynthesis.getVoices();

    function say(text, voice) {
        return new Promise(res => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'ru-RU'; u.voice = voice; u.pitch = 0.55; u.rate = 0.8; u.volume = 0.9;
            u.onend = u.onerror = res;
            speechSynthesis.speak(u);
        });
    }

    // Шум плёнки; в «неразборчивом» месте — всплеск помех
    function hissOn() {
        try {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6;
            const g = ctx.createGain(); g.gain.value = 0.03;
            src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
            hiss = { src, g };
        } catch (e) { hiss = null; }
    }
    function burst(ms) {
        if (!hiss) return;
        const t = ctx.currentTime;
        for (let i = 0; i < ms / 90; i++) hiss.g.gain.setValueAtTime(0.1 + Math.random() * 0.25, t + i * 0.09);
        hiss.g.gain.setValueAtTime(0.03, t + ms / 1000);
    }
    function hissOff() { if (hiss) { try { hiss.src.stop(); } catch (e) {} hiss = null; } }

    function stop() {
        token++; playing = false;
        zone.classList.remove('playing'); subs.classList.remove('on');
        if ('speechSynthesis' in window) speechSynthesis.cancel();
        if (audio) { audio.pause(); audio = null; }
        hissOff();
    }

    async function hasFile() {
        try { return (await fetch('dictaphone.mp3', { method: 'HEAD' })).ok; } catch (e) { return false; }
    }

    async function start() {
        const t = ++token; playing = true;
        zone.classList.add('playing'); click();
        // 1) если в репозитории лежит настоящая запись, играем её
        if (await hasFile()) {
            if (t !== token) return;
            audio = new Audio('dictaphone.mp3');
            audio.onended = () => { if (t === token) stop(); };
            // Субтитры по времени настоящей записи (секунды)
            const CUES = [
                [0, SEG[0].show], [5.65, SEG[1].show], [10.15, SEG[2].show], [15.85, SEG[3].show],
                [19.65, SEG[4].show], [22.35, 'И нужно бы камеры подключить и позвать… <i>[неразборчиво]</i>'],
                [23.75, '[ конец записи ]']
            ];
            let shown = -1;
            audio.ontimeupdate = () => {
                let k = 0;
                CUES.forEach((c, i) => { if (audio.currentTime >= c[0]) k = i; });
                if (k !== shown) { shown = k; show(CUES[k][1]); }
            };
            show(CUES[0][1]);
            audio.play().catch(stop);
            return;
        }
        // 2) иначе синтез речи + помехи
        const voice = ruVoice();
        hissOn(); await wait(700);
        for (const s of SEG) {
            if (t !== token) return;
            show(s.show);
            if (voice) await say(s.say, voice); else await wait(s.say.length * 75);
            await wait(650);
        }
        if (t !== token) return;
        show('И нужно бы камеры подключить и позвать… <i>[неразборчиво]</i>');
        burst(1500); await wait(1700);
        if (t !== token) return;
        show('[ конец записи ]'); await wait(1300);
        if (t !== token) return;
        click(); stop();
    }

    zone.addEventListener('click', () => (playing ? stop() : start()));
    const mz = document.getElementById('monitor-zone');
    if (mz) mz.addEventListener('click', stop);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
    document.addEventListener('stop-dictaphone', stop);
})();

// ===== Предметы: ящики, записка, стикер, кассеты, видеомагнитофон =====
(function () {
    const $ = id => document.getElementById(id);
    const bg = $('room-bg'), scene = $('room-scene'), st = $('monitor-sticky');
    const dov = $('drawer-overlay'), dn = $('drawer-note'), dt = $('drawer-tape'), ds = $('drawer-slot'), dh = $('drawer-hint');
    const rd = $('note-reader'), rt = $('reader-text'), rp = rd.querySelector('.paper'), driveZ = $('pc-drive-zone');
    if (!bg || !scene || !st || !dov || !rd) return;

    // ----- НАСТРОЙКИ (меняй здесь) -----
    const NOTE = 'Не забыть внести игроков xxc442 и rtr, в протокол 041.';
    const STICKY = 'Протокол 041, сотрудники аметиста, cctv-8, the keepers.';
    const TAPES = { tape1: { n: '01', src: 'tape1.mp4' } };           // новые кассеты добавлять сюда
    const DH = 0.092;                                                 // высота ящика (доля картинки)
    const DRAWERS = {                                                 // ящики левой тумбочки; item — что внутри
        c1r1: { l: 0, t: 0.643, w: 0.054 }, c1r2: { l: 0, t: 0.747, w: 0.054 }, c1r3: { l: 0, t: 0.851, w: 0.054 },
        c2r1: { l: 0.0675, t: 0.643, w: 0.0774, item: 'note' }, c2r2: { l: 0.0675, t: 0.747, w: 0.0774 },
        c2r3: { l: 0.0675, t: 0.851, w: 0.0774, item: 'tape1' }
    };

    // ----- Раскладка относительно картинки комнаты -----
    const Z = [[st, { l: 0.272, t: 0.522, w: 0.047, sq: 1 }], [driveZ, { l: 0.28, t: 0.851, w: 0.171, h: 0.117 }]];
    const click = () => { try { clickSound.currentTime = 0; clickSound.play().catch(() => {}); } catch (e) {} };
    let tt; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
    const tapeHTML = n => '<div class="tape"><div class="tl"><b>VHS</b><span>' + n + '</span></div><div class="tw"><u></u><u></u></div></div>';

    let hand = null, cur = null; const D = {};
    Object.entries(DRAWERS).forEach(([id, r]) => {
        D[id] = r.item || null;
        const el = document.createElement('div'); el.className = 'drawer-hit'; el.title = 'Ящик';
        el.addEventListener('click', () => { cur = id; click(); renderDrawer(); dov.classList.add('on'); });
        scene.appendChild(el); Z.push([el, { l: r.l, t: r.t, w: r.w, h: DH }]);
    });
    function place() {
        const W = innerWidth, H = innerHeight, nw = bg.naturalWidth || 16, nh = bg.naturalHeight || 9;
        const s = Math.min(W / nw, H / nh), iw = nw * s, ih = nh * s, ox = (W - iw) / 2, oy = (H - ih) / 2;
        Z.forEach(([el, r]) => {
            const w = iw * r.w, h = r.sq ? w : ih * r.h;
            Object.assign(el.style, { left: ox + iw * r.l + 'px', top: oy + ih * r.t + 'px', width: w + 'px', height: h + 'px' });
        });
    }
    bg.addEventListener('load', place); addEventListener('resize', place); place();

    // ----- Ящик -----
    function renderDrawer() {
        const it = D[cur], isTape = it && TAPES[it];
        dn.style.display = it === 'note' ? '' : 'none';
        dt.style.display = isTape ? 'block' : 'none'; if (isTape) dt.innerHTML = tapeHTML(TAPES[it].n);
        ds.style.display = !it && hand ? 'flex' : 'none';
        dh.textContent = it === 'note' ? 'клик по записке — прочитать · Esc — закрыть'
            : isTape ? 'ПКМ по кассете — взять · Esc — закрыть'
            : hand ? 'ЛКМ — положить кассету в этот ящик · Esc — закрыть' : 'пусто · Esc — закрыть';
    }
    function setHand(v) {
        hand = v; $('hand-hud').classList.toggle('on', !!v); driveZ.classList.toggle('ready', !!v);
        if (v) { $('hand-hud').querySelector('.mini').innerHTML = tapeHTML(TAPES[v].n); $('hand-txt').innerHTML = 'В руке: кассета ' + TAPES[v].n + '<br>ЛКМ по пустому ящику — положить<br>ЛКМ по системному блоку — вставить'; }
    }
    dt.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (hand) return toast('Руки заняты: сначала положи кассету в пустой ящик');
        setHand(D[cur]); D[cur] = null; click(); renderDrawer(); toast('Кассета взята');
    });
    dt.addEventListener('click', () => toast('ПКМ — взять кассету'));
    ds.addEventListener('click', () => { if (!hand) return; D[cur] = hand; setHand(null); click(); renderDrawer(); toast('Кассета положена обратно'); });
    dn.addEventListener('click', e => { e.stopPropagation(); click(); openReader(NOTE, 'grey'); });

    // ----- Записка и стикер -----
    function openReader(text, kind) { rt.textContent = text; rp.className = 'paper ' + kind; rd.classList.add('on'); }
    st.addEventListener('click', () => { click(); openReader(STICKY, 'yellow'); });
    rd.addEventListener('click', () => rd.classList.remove('on'));
    dov.addEventListener('click', e => { if (e.target === dov || e.target.classList.contains('close-hint')) dov.classList.remove('on'); });

    // ----- Сцена монитора и VHS -----
    const cs = $('close-scene'), cbg = $('close-bg'), tvs = $('tv-screen'), vid = $('tv-video'), cv = $('tv-canvas');
    const osd = $('tv-osd'), dz2 = $('drive-zone2'), chint = $('close-hint');
    const SCR = { l: 0.322, t: 0.158, w: 0.372, h: 0.545 }, DRV = { l: 0.122, t: 0.86, w: 0.685, h: 0.14 };   // экран и «нижняя часть» на pc_close.png
    function placeClose() {
        const W = innerWidth, H = innerHeight, nw = cbg.naturalWidth || 1920, nh = cbg.naturalHeight || 1080;
        const s = Math.min(W / nw, H / nh), iw = nw * s, ih = nh * s, ox = (W - iw) / 2, oy = (H - ih) / 2;
        [[tvs, SCR], [dz2, DRV]].forEach(([el, r]) => Object.assign(el.style, { left: ox + iw * r.l + 'px', top: oy + ih * r.t + 'px', width: iw * r.w + 'px', height: ih * r.h + 'px' }));
        tvs.style.fontSize = Math.max(8, iw * SCR.w * 0.05) + 'px';
    }
    addEventListener('resize', placeClose); cbg.addEventListener('load', placeClose);

    const CW = 320, CH = 262; cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const off = document.createElement('canvas'); off.width = CW; off.height = CH;
    const og = off.getContext('2d', { willReadFrequently: true });
    let playing = false, raf = 0, last = 0, t0 = 0, staticUntil = 0, tfail = false;
    const fmt = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');

    function frame(now) {
        if (!playing) return; raf = requestAnimationFrame(frame);
        if (now - last < 40) return; last = now;
        const a = (now - t0) / 1000;
        osd.textContent = now < staticUntil ? '' : (a < 3.5 ? '▶ PLAY' : '▶ ' + fmt(vid.currentTime));
        if (tfail) return;
        if (now < staticUntil) {
            const im = g.createImageData(CW, CH), d = im.data;
            for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.random() * 200; d[i + 3] = 255; }
            g.putImageData(im, 0, 0); return;
        }
        og.fillStyle = '#000'; og.fillRect(0, 0, CW, CH);
        const vw = vid.videoWidth || 16, vh = vid.videoHeight || 9, k = Math.min(CW / vw, CH / vh), w = vw * k, h = vh * k;
        og.drawImage(vid, (CW - w) / 2, (CH - h) / 2, w, h);
        let src; try { src = og.getImageData(0, 0, CW, CH).data; } catch (e) { tfail = true; tvs.classList.add('fallback'); return; }
        const out = g.createImageData(CW, CH), o = out.data, band = (a * 45) % (CH + 30) - 15;
        for (let y = 0; y < CH; y++) {
            let j = Math.sin(y * 0.05 + a * 3) * 0.8 + (Math.random() < 0.012 ? (Math.random() - 0.5) * 14 : 0);
            const db = y - band, inBand = db >= 0 && db < 12, head = y > CH - 7;
            if (inBand) j += 6 + Math.random() * 6; if (head) j += Math.random() * 18 - 9;
            const dark = (y & 1) ? 0.86 : 1, na = inBand || head ? 70 : 22;
            for (let x = 0; x < CW; x++) {
                const xr = Math.min(CW - 1, Math.max(0, (x - 2 - j) | 0)), xg = Math.min(CW - 1, Math.max(0, (x - j) | 0)), xb = Math.min(CW - 1, Math.max(0, (x + 2 - j) | 0));
                const n = (Math.random() - 0.5) * na, i = (y * CW + x) * 4;
                o[i] = ((src[(y * CW + xr) * 4] - 128) * 1.12 + 136 + n) * dark;
                o[i + 1] = ((src[(y * CW + xg) * 4 + 1] - 128) * 1.1 + 128 + n) * dark;
                o[i + 2] = ((src[(y * CW + xb) * 4 + 2] - 128) * 1.05 + 122 + n) * dark;
                o[i + 3] = 255;
            }
        }
        g.putImageData(out, 0, 0);
    }
    function stopTape() {
        playing = false; cancelAnimationFrame(raf); vid.pause(); osd.textContent = '';
        g.fillStyle = '#000'; g.fillRect(0, 0, CW, CH); tvs.classList.add('idle');
        chint.textContent = 'клик по системному блоку — вставить кассету · Esc — назад';
    }
    function playTape() {
        if (!hand) return; const T = TAPES[hand];
        if (vid.getAttribute('src') !== T.src) vid.src = T.src;
        click(); tvs.classList.remove('idle'); vid.currentTime = 0;
        playing = true; last = 0; t0 = performance.now(); staticUntil = t0 + 700;
        vid.play().catch(() => { toast('Не удалось запустить видео'); stopTape(); });
        raf = requestAnimationFrame(frame);
        chint.textContent = 'клик по системному блоку — вынуть кассету · Esc — назад';
    }
    vid.addEventListener('ended', () => { osd.textContent = '■ END'; setTimeout(() => { if (!playing) return; stopTape(); }, 1300); playing = false; cancelAnimationFrame(raf); });
    dz2.addEventListener('click', () => (playing ? (click(), stopTape()) : playTape()));
    function openClose() { document.dispatchEvent(new Event('stop-dictaphone')); cs.classList.add('on'); placeClose(); stopTape(); }
    function closeClose() { stopTape(); cs.classList.remove('on'); }
    $('close-back').addEventListener('click', closeClose);
    driveZ.addEventListener('click', () => { if (hand) { click(); openClose(); } });

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (rd.classList.contains('on')) rd.classList.remove('on');
        else if (cs.classList.contains('on')) closeClose();
        else dov.classList.remove('on');
    });
})();
