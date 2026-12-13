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
