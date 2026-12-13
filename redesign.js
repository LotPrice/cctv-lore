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
})();

// ===== Ящик тумбочки, записка и стикер на мониторе =====
(function () {
    const bg = document.getElementById('room-bg');
    const dz = document.getElementById('drawer-zone'), st = document.getElementById('monitor-sticky');
    const dov = document.getElementById('drawer-overlay'), dn = document.getElementById('drawer-note');
    const rd = document.getElementById('note-reader');
    if (!bg || !dz || !st || !dov || !dn || !rd) return;
    const rt = document.getElementById('reader-text'), rp = rd.querySelector('.paper');

    // Тексты (меняй здесь)
    const NOTE = 'Не забыть внести игроков xxc442 и rtr, в протокол 041.';
    const STICKY = 'Протокол 041, сотрудники аметиста, cctv-8, the keepers.';

    // Положение относительно картинки комнаты (доли от её ширины/высоты)
    const Z = [[dz, { l: 0.0645, t: 0.63, w: 0.082, h: 0.09 }], [st, { l: 0.272, t: 0.522, w: 0.047, sq: 1 }]];
    function place() {
        const W = innerWidth, H = innerHeight, nw = bg.naturalWidth || 16, nh = bg.naturalHeight || 9;
        const s = Math.min(W / nw, H / nh), iw = nw * s, ih = nh * s, ox = (W - iw) / 2, oy = (H - ih) / 2;
        Z.forEach(([el, r]) => {
            const w = iw * r.w, h = r.sq ? w : ih * r.h;
            Object.assign(el.style, { left: ox + iw * r.l + 'px', top: oy + ih * r.t + 'px', width: w + 'px', height: h + 'px' });
        });
    }
    bg.addEventListener('load', place); addEventListener('resize', place); place();

    const click = () => { try { clickSound.currentTime = 0; clickSound.play().catch(() => {}); } catch (e) {} };
    function openReader(text, kind) { rt.textContent = text; rp.className = 'paper ' + kind; rd.classList.add('on'); }

    dz.addEventListener('click', () => { click(); dov.classList.add('on'); });
    dn.addEventListener('click', e => { e.stopPropagation(); click(); openReader(NOTE, 'grey'); });
    st.addEventListener('click', () => { click(); openReader(STICKY, 'yellow'); });
    rd.addEventListener('click', () => rd.classList.remove('on'));
    dov.addEventListener('click', e => { if (e.target === dov || e.target.classList.contains('close-hint')) dov.classList.remove('on'); });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (rd.classList.contains('on')) rd.classList.remove('on'); else dov.classList.remove('on');
    });
})();
