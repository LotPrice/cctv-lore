// Текущий временной цикл (меняй здесь)
const CURRENT_SEASON = 7;
const escapeHtml = t => t.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));


// «Баг» в терминале: часть букв ника постоянно рассыпается
const GLITCH_CHARS = '▓▒░█#@$%&?!/\\<>';
setInterval(() => {
    document.querySelectorAll('.glitch').forEach(el => {
        const vis = el.dataset.v.split(',').map(Number), burst = Math.random() < 0.08;
        el.textContent = [...el.dataset.w].map((c, k) => (vis.includes(k) && !burst) ? c : GLITCH_CHARS[Math.random() * GLITCH_CHARS.length | 0]).join('');
    });
}, 110);

// Подключаем звуки из папки
const startupSound = new Audio('startup.mp3');
const clickSound = new Audio('click.mp3');
const errorSound = new Audio('oshibka.mp3');

// Функция для воспроизведения клика (с защитой от ошибок, если звук не успел загрузиться)
function playClick() {
    clickSound.currentTime = 0; 
    clickSound.play().catch(e => console.log("Ждем звук..."));
}

// 1. Клик по стартовому экрану 
document.getElementById('start-screen').addEventListener('click', function() {
    this.style.display = 'none';
    document.getElementById('room-scene').style.display = 'block';
    startupSound.play().catch(e => console.log("Ждем звук..."));
    setTimeout(() => {
        document.getElementById('room-bg').src = 'pc_on.png'; 
    }, 15000);
});

// 2. Клик по монитору
document.getElementById('monitor-zone').addEventListener('click', () => {
    playClick(); 
    document.getElementById('room-scene').style.display = 'none';
    document.getElementById('desktop-scene').style.display = 'block';
});

// 3. Клик по папкам
document.querySelectorAll('.folder-zone').forEach(folder => {
    folder.addEventListener('click', () => {
        playClick(); 
    });
});

// --- ЛОГИКА РАБОТЫ ТЕРМИНАЛА ---
const terminalInput = document.getElementById('terminal-input');
const terminalOutput = document.getElementById('terminal-output');
const terminalContent = document.getElementById('terminal-content');
const inputLine = document.getElementById('terminal-input-line');

let isTerminalBooted = false; 
let isTyping = false; 

const loreDatabase = {
    "kind_goose": ">>[13.12.2026] (Секретно): первый игрок, который понял физику и пространство мира, раньше LotPrice и Error4042060. Изобрёл временное устройство из артефакта, чем нарушил правила. Создал уникальное зелье, которое делает игрока невидимым и не излучает партиклы.",
    "lotprice": ">>[13.12.2026] (Секретно): потенциальный лжец. Но, несмотря на это, умный учёный, стремится к свободе. Имеет одну и ту же постройку каждый временной период — радиотелескоп, но что-то в нём изменилось, и в 7-м цикле он его не стал строить. Воистину великолепный учёный. Являлся сотрудником Аметиста.",
    "furrypaws11": ">>[13.12.2026] (Секретно): в 1 временном периоде был главой ВЧР, что расшифровывается как Военная Чебуречная Республика. Вспыльчив, развязал ядерную войну из-за личной неприязни к игроку Ilian_v_maske. В 4, 5 и 6 цикле почти не участвовал. Но в 7-м его присутствие вновь порадовало нас.",
    "grisha32546": ">>[13.12.2026] (Секретно): со 2 временного цикла был главой СТН, что расшифровывается как Союз Технических Наук, на данный момент глава ЧВК Centurio. Состоял в союзе с ЧВК игрока FurryPaws11, но не так давно покинул его из-за ядерной войны. В 4 и 5 цикле был активным участником, но в 6 перестал проявлять активность. Имел в 4 цикле артефакт из искажения.",
    "clear skay9990": ">>[13.12.2026] (Секретно): старый игрок со времён [удалено]. В 1 и 2 временном цикле помогал невидимке, потенциально опасен. Установить наблюдение. Протокол 041 не требуется. Погиб.",
    "xxc442": ">>[13.12.2026] (Секретно): помогал невидимке в 5, 6 и 7 цикле. Потенциально опасен. Установить наблюдение. Протокол 041.",
    "rtr": ">>[13.12.2026] (Секретно): помогал невидимке в 4, 5, 6 и 7 цикле. Опасен. Установить наблюдение. Протокол 041.",
    "протокол 041": ">>[13.12.2026] (Секретно): протокол для пометки тех, кто может вызвать проблемы.",
    "сотрудники аметиста": ">>[13.12.2026] (Секретно): организация, созданная the keepers, секретный филиал для наблюдения и контроля ситуаций в цикле.",
    "cctv-8": ">>[13.12.2026] (Секретно): сеть наблюдения для контроля ситуации в циклах, сейчас временно не работает.",
    "pgh scan": "(Проекты): PGH- это сканер, что запоминает и воспроизводит объекты. Основателем считается \u0001DarkPrice|0,6,8\u0002 и error4042060, дата первого запуска 02.12.2023 года, на данный момент главный кто отвечает за скан это \u0001LotPrice|0,3,7\u0002 и \u0001Grisha32546|0,4,10\u0002",
    "the keepers": ">>[20.08.2025] (Unknown data storage): являются в хранителями времени и пространства, пресекают любую попытку нарушить время или пространства. Не так давно задержали игрока kind_goose за попытку изменить прошлое."
};

// Другие написания, которые ведут к той же записи
const LORE_ALIASES = {
    "clear_skay9990": "clear skay9990", "clearskay9990": "clear skay9990", "clear skay": "clear skay9990",
    "protocol 041": "протокол 041", "protokol 041": "протокол 041", "041": "протокол 041",
    "аметист": "сотрудники аметиста", "amethyst": "сотрудники аметиста", "сотрудник аметиста": "сотрудники аметиста",
    "cctv8": "cctv-8", "pgh": "pgh scan", "pgh-02": "pgh scan", "pgh02": "pgh scan", "pgh_scan": "pgh scan", "scan": "pgh scan", "скан": "pgh scan", "cctv 8": "cctv-8", "хранители": "the keepers", "keepers": "the keepers"
};

function typeWriter(text, color, speed) {
    isTyping = true;
    inputLine.style.display = 'none'; 
    
    const newLine = document.createElement('div');
    newLine.style.color = color;
    newLine.style.marginBottom = "15px";
    newLine.style.lineHeight = "1.4";
    terminalOutput.appendChild(newLine);

    let i = 0;
    function type() {
        if (i < text.length) {
            if (text.charAt(i) === '\n') {
                newLine.innerHTML += '<br>';
            } else if (text.charAt(i) === '\u0001') {
                const j = text.indexOf('\u0002', i);
                const [gw, gv] = text.slice(i + 1, j).split('|');
                newLine.insertAdjacentHTML('beforeend', `<span class="glitch" data-w="${gw}" data-v="${gv}">${gw.replace(/./g, '▒')}</span>`);
                i = j;
            } else {
                newLine.innerHTML += text.charAt(i);
            }
            i++;
            terminalContent.scrollTop = terminalContent.scrollHeight; 
            setTimeout(type, speed);
        } else {
            isTyping = false;
            inputLine.style.display = 'flex'; 
            terminalInput.focus();
        }
    }
    type();
}

document.getElementById('terminal-icon').addEventListener('click', () => {
    playClick();
    const termWindow = document.getElementById('terminal-window');
    termWindow.style.display = 'block';
    setTimeout(() => { termWindow.style.opacity = '1'; }, 10);

    if (!isTerminalBooted) {
        isTerminalBooted = true;
        terminalOutput.innerHTML = ''; 
        typeWriter("Linux cctv-lore 5.10.0-33-amd64 #1 SMP x86_64\n>> SYSTEM: Initializing secure terminal interface...\n>> SYSTEM: Archive of cycle " + CURRENT_SEASON + " mounted.\n>> SYSTEM: Ready. Type 'help' to list commands.", "#4dffa0", 18);
    } else {
        terminalInput.focus();
    }
});

document.getElementById('close-terminal').addEventListener('click', () => {
    playClick();
    const termWindow = document.getElementById('terminal-window');
    termWindow.style.opacity = '0';
    setTimeout(() => { termWindow.style.display = 'none'; }, 300);
});

terminalInput.addEventListener('keydown', function(event) {
    if (isTyping) {
        event.preventDefault(); 
        return;
    }
    if (event.key === 'Enter') {
        const command = this.value.trim();
        if (command === '') return;

        terminalOutput.innerHTML += `<div><span style="color:#e060ff">visitor@cctv:~$</span> ${escapeHtml(command)}</div>`;
        this.value = ''; 

        const searchKey = command.toLowerCase();

        // Проверка команды для запуска CCTV камер
        if (command === '/cctv.alt.start/arm.64') {
            cctvWindow.style.display = 'block';
            cctvLoading.style.display = 'flex';
            cctvGrid.style.display = 'none';
            
            setTimeout(() => {
                cctvLoading.style.display = 'none';
                cctvGrid.style.display = 'grid';
            }, 3000);
            
            terminalContent.scrollTop = terminalContent.scrollHeight;
            return;
        }

        if (searchKey === 'clear') { terminalOutput.innerHTML = ''; return; }
        const rawKey = searchKey.replace(/^lore\s+/, '');
        const key = LORE_ALIASES[rawKey] || rawKey;
        const builtin = {
            help: "help      список команд\nls        доступные записи архива\nlore <имя> запись об игроке или организации (можно просто <имя>)\nseason    текущий временной цикл\nwhoami    кто вы\nclear     очистить экран",
            ls: Object.keys(loreDatabase).filter(k => !['pgh scan'].includes(k)).join('   '),
            season: "Текущий временной цикл: " + CURRENT_SEASON,
            whoami: "visitor"
        };
        if (builtin[searchKey]) { typeWriter(builtin[searchKey], "#7fdcff", 8); return; }

        if (loreDatabase[key]) {
            typeWriter(loreDatabase[key], "#4dffa0", 20);
        } else {
            errorSound.currentTime = 0;
            errorSound.play().catch(()=>{});
            terminalOutput.innerHTML += `<div style="color: #ff5555; margin-bottom: 15px;">>>SYSTEM: Error, unknown command</div>`;
            terminalContent.scrollTop = terminalContent.scrollHeight;
        }
    }
});

// --- ЛОГИКА ОКОН С ПАРОЛЯМИ ---
const passWindow = document.getElementById('password-window');
const passInput = document.getElementById('password-input');
const passLoader = document.getElementById('loading-spinner');
const passError = document.getElementById('password-error');
const passTitle = document.getElementById('password-title');

let currentLockedFolder = '';
const passFails = { docs: 0, secret: 0 };
const passHint = document.getElementById('password-hint'); 

function openPasswordWindow(folderType, titleText) {
    playClick();
    currentLockedFolder = folderType;
    passTitle.innerText = titleText;
    
    passInput.style.display = 'inline-block';
    passInput.value = '';
    passLoader.style.display = 'none';
    passError.style.display = 'none';
    passWindow.style.display = 'block';
    passHint.style.display = (folderType === 'secret' && passFails.secret >= 3) ? 'block' : 'none';
    
    passInput.focus();
}

document.getElementById('folder-docs').addEventListener('click', () => {
    openPasswordWindow('docs', 'Мои документы');
});

document.getElementById('folder-secret').addEventListener('click', () => {
    openPasswordWindow('secret', 'Секретно');
});

document.getElementById('close-password').addEventListener('click', () => {
    playClick();
    passWindow.style.display = 'none';
});

passInput.addEventListener('keydown', function(event) {
    if (event.key === 'Enter') {
        const enteredPassword = this.value.trim();
        if (enteredPassword === '') return;

        passInput.style.display = 'none';
        passError.style.display = 'none';
        passLoader.style.display = 'block';

        setTimeout(() => {
            let isPasswordCorrect = false;

            if (currentLockedFolder === 'docs' && enteredPassword === '20082025') {
                isPasswordCorrect = true;
            } else if (currentLockedFolder === 'secret' && enteredPassword === '02122023') {
                isPasswordCorrect = true;
            }

            if (isPasswordCorrect) {
                passFails[currentLockedFolder] = 0;
                passHint.style.display = 'none';
                passWindow.style.display = 'none'; 
                
                passLoader.style.display = 'none';
                passInput.style.display = 'inline-block';
                passInput.value = '';

                if (currentLockedFolder === 'secret') {
                    const sfw = document.getElementById('secret-folder-window');
                    sfw.style.display = 'block';
                    sfw.style.zIndex = '50';
                }
            } else {
                errorSound.currentTime = 0;
                errorSound.play().catch(()=>{}); 
                
                passLoader.style.display = 'none'; 
                passInput.style.display = 'inline-block'; 
                passError.style.display = 'block'; 
                passFails[currentLockedFolder]++;
                if (currentLockedFolder === 'secret' && passFails.secret >= 3) passHint.style.display = 'block';
                
                passInput.value = ''; 
                passInput.focus();
            }
        }, 1500); 
    }
});

// --- ЛОГИКА ДОСКИ РАССЛЕДОВАНИЯ В КОМНАТЕ ---
const foto = document.getElementById('foto1');
const list = document.getElementById('list1');
const string1 = document.getElementById('string1');
let isDragging = false;
let draggedElement = null;
let offsetX = 0; let offsetY = 0;

function updateStrings() {
    if (document.getElementById('room-scene').style.display === 'none') return;
    const fRect = foto.getBoundingClientRect();
    const lRect = list.getBoundingClientRect();
    const x1 = fRect.left + (fRect.width / 2);
    const y1 = fRect.top + (fRect.height / 2);
    const x2 = lRect.left + (lRect.width / 2);
    const y2 = lRect.top + (lRect.height / 2);
    string1.setAttribute('x1', x1);
    string1.setAttribute('y1', y1);
    string1.setAttribute('x2', x2);
    string1.setAttribute('y2', y2);
}

document.querySelectorAll('.draggable-note').forEach(note => {
    note.addEventListener('mousedown', function(e) {
        isDragging = true;
        draggedElement = this;
        const rect = draggedElement.getBoundingClientRect();
        offsetX = e.clientX - rect.left;
        offsetY = e.clientY - rect.top;
    });
});

document.addEventListener('mousemove', function(e) {
    if (!isDragging || !draggedElement) return;
    let newLeft = e.clientX - offsetX;
    let newTop = e.clientY - offsetY;
    const bg = document.getElementById('room-bg');
    const rect = bg.getBoundingClientRect();
    
    const leftLimit = rect.left + (rect.width * 0.26);  
    const rightLimit = rect.left + (rect.width * 0.74); 
    const topLimit = rect.top + (rect.height * 0.22);   
    const bottomLimit = rect.top + (rect.height * 0.76);

    if (newLeft < leftLimit) newLeft = leftLimit;
    if (newLeft + draggedElement.offsetWidth > rightLimit) {
        newLeft = rightLimit - draggedElement.offsetWidth;
    }
    if (newTop < topLimit) newTop = topLimit;
    if (newTop + draggedElement.offsetHeight > bottomLimit) {
        newTop = bottomLimit - draggedElement.offsetHeight;
    }
    draggedElement.style.left = newLeft + 'px';
    draggedElement.style.top = newTop + 'px';
    updateStrings();
});

document.addEventListener('mouseup', function() {
    isDragging = false;
    draggedElement = null;
});

window.addEventListener('resize', updateStrings);

// === ЛОГИКА ПАПКИ "СЕКРЕТНО" И БЛОКНОТОВ ===
const folderWindow = document.getElementById('secret-folder-window');

document.getElementById('close-secret-folder').addEventListener('click', function() {
    folderWindow.style.display = 'none';
});

document.getElementById('file-time-cycles').addEventListener('dblclick', function() {
    const nw1 = document.getElementById('notepad-time-cycles');
    nw1.style.display = 'block';
    nw1.style.zIndex = '60';
});
document.getElementById('close-notepad-time').addEventListener('click', function() {
    document.getElementById('notepad-time-cycles').style.display = 'none';
});

document.getElementById('file-project').addEventListener('dblclick', function() {
    const nw2 = document.getElementById('notepad-project');
    nw2.style.display = 'block';
    nw2.style.zIndex = '61';
});
document.getElementById('close-notepad-project').addEventListener('click', function() {
    document.getElementById('notepad-project').style.display = 'none';
});

document.getElementById('file-backap').addEventListener('dblclick', function() {
    const nw3 = document.getElementById('notepad-backap');
    nw3.style.display = 'block';
    nw3.style.zIndex = '62';
});
document.getElementById('close-notepad-backap').addEventListener('click', function() {
    document.getElementById('notepad-backap').style.display = 'none';
});

document.getElementById('file-scan').addEventListener('dblclick', function() {
    const nw4 = document.getElementById('notepad-scan');
    nw4.style.display = 'block';
    nw4.style.zIndex = '63';
});
document.getElementById('close-notepad-scan').addEventListener('click', function() {
    document.getElementById('notepad-scan').style.display = 'none';
});

// === ЛОГИКА ИНТЕРАКТИВНОГО БЛОКНОТА НА СТОЛЕ ===
const notebookDeskZone = document.getElementById('notebook-desk-zone');
const notebookOverlay = document.getElementById('notebook-overlay');
const notebookImg = document.getElementById('notebook-page-img');
const arrowLeft = document.getElementById('notebook-arrow-left');
const arrowRight = document.getElementById('notebook-arrow-right');

notebookDeskZone.addEventListener('click', () => {
    playClick(); 
    notebookOverlay.style.display = 'flex'; 
    notebookImg.src = 'bloknot_s1.png';
    arrowLeft.style.display = 'none';
    arrowRight.style.display = 'block';
});

arrowRight.addEventListener('click', () => {
    playClick(); 
    notebookImg.src = 'bloknot_s2.png'; 
    arrowRight.style.display = 'none';  
    arrowLeft.style.display = 'block';  
});

arrowLeft.addEventListener('click', () => {
    playClick(); 
    notebookImg.src = 'bloknot_s1.png'; 
    arrowLeft.style.display = 'none';   
    arrowRight.style.display = 'block'; 
});

// === ЛОГИКА СИСТЕМЫ ВИДЕОНАБЛЮДЕНИЯ (CCTV) ===
const cctvWindow = document.getElementById('cctv-window');
const cctvLoading = document.getElementById('cctv-loading');
const cctvGrid = document.getElementById('cctv-grid');
const closeCctvBtn = document.getElementById('close-cctv');
const cctvCameras = document.querySelectorAll('.cctv-container');
const cctvZoomOverlay = document.getElementById('cctv-zoom-overlay');

// Закрытие окна камер на крестик
closeCctvBtn.addEventListener('click', () => {
    cctvWindow.style.display = 'none';
});

// Открытие зума по клику на любую из 4 камер
cctvCameras.forEach(camera => {
    camera.addEventListener('click', () => {
        cctvZoomOverlay.style.display = 'flex';
    });
});

// Глобальный обработчик клавиши ESCAPE (для закрытия зума и блокнота)
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        // Если открыт зум камеры — закрываем его
        if (cctvZoomOverlay.style.display === 'flex') {
            cctvZoomOverlay.style.display = 'none';
        }
        // Если открыт интерактивный блокнот — закрываем его
        if (notebookOverlay.style.display === 'flex') {
            notebookOverlay.style.display = 'none';
        }
    }
});