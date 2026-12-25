
/* ==========================================
   MISOL AI — ОСНОВНАЯ ЛОГИКА ПРИЛОЖЕНИЯ
   ========================================== */

const $ = (selector) => document.querySelector(selector);

function loadData(key, fallback = []) {
    try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
        return fallback;
    }
}

function saveData(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

let reminders = loadData('misol_reminders');
let healthEntries = loadData('misol_health');
let favorites = loadData('misol_favorites');

const pageNames = {
    home: 'Главная',
    health: 'Моё здоровье',
    medicines: 'Справочник лекарств',
    reminders: 'Напоминания',
    calendar: 'Медицинский календарь',
    assistant: 'MISOL AI',
    settings: 'Настройки'
};

/* ==========================================
   ПЕРЕКЛЮЧЕНИЕ РАЗДЕЛОВ
   ========================================== */

function openPage(pageId) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.toggle('active', page.id === pageId);
    });

    document.querySelectorAll('.nav-link[data-page]').forEach(button => {
        button.classList.toggle('active', button.dataset.page === pageId);
    });

    const title = $('#page-title');
    if (title) title.textContent = pageNames[pageId] || 'MISOL AI';

    if (pageId === 'reminders') renderReminders();
    if (pageId === 'calendar') renderCalendar();
    if (pageId === 'health') renderHealth();
    if (pageId === 'home') renderHome();
}

document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => openPage(button.dataset.page));
});

document.querySelectorAll('[data-go]').forEach(button => {
    button.addEventListener('click', () => openPage(button.dataset.go));
});

/* ==========================================
   ДАТА
   ========================================== */

function updateDate() {
    const element = $('#current-date');
    if (!element) return;

    element.textContent = new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    }).format(new Date());
}

updateDate();

/* ==========================================
   ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
   ========================================== */

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

function getText(value, limit = 900) {
    let text = '';

    if (Array.isArray(value)) {
        text = value.find(item => typeof item === 'string' && item.trim()) || '';
    } else if (typeof value === 'string') {
        text = value;
    }

    text = text.trim();

    if (!text) return 'Информация отсутствует в полученной записи.';

    return text.length > limit ? text.slice(0, limit) + '…' : text;
}

/* ==========================================
   ИЗБРАННОЕ
   ========================================== */

function toggleFavorite(item) {
    const index = favorites.findIndex(saved => saved.key === item.key);

    if (index >= 0) {
        favorites.splice(index, 1);
    } else {
        favorites.push(item);
    }

    saveData('misol_favorites', favorites);
}

/* ==========================================
   MISOL SEARCH — ПОИСК ЛЕКАРСТВ
   ========================================== */

function showMedicineMessage(title, message, loading = false) {
    const status = $('#medicine-status');
    const results = $('#medicine-results');

    if (!status || !results) return;

    status.style.display = 'block';
    status.innerHTML = `
        <div class="empty-icon">${loading ? '◌' : '✚'}</div>
        <h3>${escapeHTML(title)}</h3>
        <p>${escapeHTML(message)}</p>
    `;

    results.innerHTML = '';
}

function formatAIText(value) {
    return escapeHTML(value)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
}

/* ==========================================
   РАСПОЗНАВАНИЕ НАЗВАНИЙ ЛЕКАРСТВ
   ========================================== */

const medicineAliases = {
    'флуоксетин': 'fluoxetine',
    'флуксетин': 'fluoxetine',
    'флуоксетина': 'fluoxetine',
    'флуксетина': 'fluoxetine',

    'парацетамол': 'paracetamol',
    'парацитомол': 'paracetamol',
    'парацетамола': 'paracetamol',
    'ацетаминофен': 'acetaminophen',

    'ибупрофен': 'ibuprofen',
    'ибупрафен': 'ibuprofen',
    'аспирин': 'aspirin',
    'ацетилсалициловая кислота': 'aspirin',

    'амоксициллин': 'amoxicillin',
    'амоксицилин': 'amoxicillin',
    'азитромицин': 'azithromycin',
    'азитрамицин': 'azithromycin',

    'метронидазол': 'metronidazole',
    'метранидазол': 'metronidazole',
    'цетиризин': 'cetirizine',
    'лоратадин': 'loratadine',

    'омепразол': 'omeprazole',
    'омипразол': 'omeprazole',
    'метформин': 'metformin',
    'метфармин': 'metformin',

    'но-шпа': 'drotaverine',
    'дротаверин': 'drotaverine',
    'супрастин': 'chloropyramine',
    'диазолин': 'mebhydrolin',

    'эналаприл': 'enalapril',
    'лозартан': 'losartan',
    'аторвастатин': 'atorvastatin',
    'ацикловир': 'acyclovir',
    'диклофенак': 'diclofenac',
    'кеторолак': 'ketorolac',
    'фуросемид': 'furosemide',
    'бисопролол': 'bisoprolol',
    'левотироксин': 'levothyroxine',
    'мелатонин': 'melatonin',
    'витамин с': 'ascorbic acid'
};

const canonicalMedicineNames = {
    fluoxetine: 'флуоксетин',
    paracetamol: 'парацетамол',
    acetaminophen: 'ацетаминофен',
    ibuprofen: 'ибупрофен',
    aspirin: 'аспирин',
    amoxicillin: 'амоксициллин',
    azithromycin: 'азитромицин',
    metronidazole: 'метронидазол',
    cetirizine: 'цетиризин',
    loratadine: 'лоратадин',
    omeprazole: 'омепразол',
    metformin: 'метформин',
    drotaverine: 'дротаверин',
    chloropyramine: 'хлоропирамин',
    mebhydrolin: 'мебгидролин',
    enalapril: 'эналаприл',
    losartan: 'лозартан',
    atorvastatin: 'аторвастатин',
    acyclovir: 'ацикловир',
    diclofenac: 'диклофенак',
    ketorolac: 'кеторолак',
    furosemide: 'фуросемид',
    bisoprolol: 'бисопролол',
    levothyroxine: 'левотироксин',
    melatonin: 'мелатонин'
};

function normalizeMedicineName(value) {
    return String(value)
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^a-zа-я0-9]/gi, '');
}

function levenshtein(a, b) {
    const matrix = Array.from(
        { length: a.length + 1 },
        () => Array(b.length + 1).fill(0)
    );

    for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
    for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;

            matrix[i][j] = Math.min(
                matrix[i - 1][j] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j - 1] + cost
            );
        }
    }

    return matrix[a.length][b.length];
}

function recognizeMedicineName(input) {
    const clean = input.toLowerCase().replace(/ё/g, 'е').trim();
    const normalized = normalizeMedicineName(clean);

    const exactKey = Object.keys(medicineAliases).find(
        key => normalizeMedicineName(key) === normalized
    );

    if (exactKey) {
        const english = medicineAliases[exactKey];

        return {
            english,
            correction: exactKey !== clean
                ? canonicalMedicineNames[english] || exactKey
                : null
        };
    }

    // Исправляем небольшие опечатки только среди известных названий
    if (/^[а-яё -]+$/i.test(clean)) {
        const possible = Object.keys(medicineAliases)
            .map(name => ({
                name,
                english: medicineAliases[name],
                distance: levenshtein(normalized, normalizeMedicineName(name))
            }))
            .filter(item =>
                item.distance <= (normalized.length >= 9 ? 2 : 1)
            )
            .sort((a, b) => a.distance - b.distance);

        if (
            possible.length &&
            (
                possible.length === 1 ||
                possible[0].distance < possible[1].distance
            )
        ) {
            const match = possible[0];

            return {
                english: match.english,
                correction: canonicalMedicineNames[match.english] || match.name
            };
        }
    }

    // Английское название можно искать напрямую
    if (/^[a-z0-9 -]+$/i.test(clean)) {
        return {
            english: clean,
            correction: null
        };
    }

    return null;
}

/* ==========================================
   ОСНОВНОЙ ПОИСК MISOL AI
   ========================================== */

async function askMISOL(question, mode = 'medicine') {
    const clean = String(question || '').trim();

    if (!clean) {
        throw new Error('Введите название препарата или вопрос.');
    }

    const recognized = recognizeMedicineName(clean);

    if (!recognized) {
        return {
            answer:
                `Не удалось уверенно определить название «${clean}».\n\n` +
                'Попробуй проверить написание или ввести международное название препарата латиницей. ' +
                'MISOL не будет подставлять случайное похожее лекарство.',
            sources: [
                {
                    title: 'Справочник RxNorm',
                    url: 'https://rxnav.nlm.nih.gov/'
                }
            ]
        };
    }

    const searchName = recognized.english;
    const fields = [
        'openfda.brand_name',
        'openfda.generic_name',
        'openfda.substance_name'
    ];

    let record = null;
    let lastError = null;

    for (const field of fields) {
        const url = new URL('https://api.fda.gov/drug/label.json');

        const safeTerm = searchName
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');

        url.searchParams.set('search', `${field}:"${safeTerm}"`);
        url.searchParams.set('limit', '5');

        try {
            const response = await fetch(url.toString(), {
                headers: { Accept: 'application/json' }
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok && Array.isArray(data.results)) {
                const exactRecord = data.results.find(item => {
                    const values = [
                        ...(item.openfda?.brand_name || []),
                        ...(item.openfda?.generic_name || []),
                        ...(item.openfda?.substance_name || [])
                    ];

                    return values.some(value =>
                        normalizeMedicineName(value).includes(
                            normalizeMedicineName(searchName)
                        )
                    );
                });

                if (exactRecord) {
                    record = exactRecord;
                    break;
                }
            } else if (response.status !== 404) {
                lastError = new Error(`openFDA: ${response.status}`);
            }
        } catch (error) {
            lastError = error;
        }
    }

    if (!record) {
        if (lastError) {
            throw new Error(
                'Не удалось подключиться к медицинским базам. Проверь интернет и попробуй ещё раз.'
            );
        }

        return {
            answer:
                `Для «${clean}» не удалось найти подходящую запись в базе FDA.\n\n` +
                'Это не означает, что препарат не существует или не зарегистрирован в Казахстане. ' +
                'Попробуй уточнить действующее вещество или название производителя.',
            sources: [
                {
                    title: 'Поиск в openFDA',
                    url: `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(`openfda.generic_name:"${searchName}"`)}&limit=5`
                },
                {
                    title: 'Справочник RxNorm',
                    url: 'https://rxnav.nlm.nih.gov/'
                }
            ]
        };
    }

    const first = value =>
        Array.isArray(value)
            ? value.find(item =>
                typeof item === 'string' && item.trim()
            )
            : value;

    const brand = first(record.openfda?.brand_name) || searchName;

    const generic =
        first(record.openfda?.generic_name) ||
        first(record.openfda?.substance_name) ||
        'Не указано';

    const manufacturer =
        first(record.openfda?.manufacturer_name) || 'Не указан';

    const route =
        (record.openfda?.route || []).join(', ') || 'Не указано';

    const sections = [
        ['Для чего применяется',
            first(record.indications_and_usage) || first(record.purpose)],
        ['Действующее вещество',
            first(record.active_ingredient) || generic],
        ['Противопоказания',
            first(record.contraindications)],
        ['Предупреждения',
            first(record.warnings) || first(record.warnings_and_cautions)],
        ['Возможные побочные реакции',
            first(record.adverse_reactions)]
    ];

    const answerParts = [];

    if (recognized.correction) {
        answerParts.push(
            `Возможно, ты имела в виду «${recognized.correction}» (${searchName}).`
        );
    }

    answerParts.push(
        `Найденная запись: ${brand}.`,
        `Общее название / вещество: ${generic}.`,
        `Производитель в записи: ${manufacturer}.`,
        `Путь применения, указанный в записи: ${route}.`
    );

    for (const [heading, value] of sections) {
        if (value) {
            answerParts.push(
                `${heading}: ${String(value).replace(/\s+/g, ' ').slice(0, 1200)}`
            );
        }
    }

    answerParts.push(
        'Важно: это справочная запись FDA для рынка США. Она может не совпадать с составом и инструкцией препарата, продаваемого в Казахстане. Сверь название, дозировку и форму выпуска с официальной инструкцией. Не используй этот результат для самостоятельного назначения лечения.'
    );

    return {
        answer: answerParts.join('\n\n'),
        sources: [
            {
                title: 'Официальная запись маркировки openFDA',
                url: `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(`openfda.generic_name:"${searchName}"`)}&limit=5`
            },
            {
                title: 'Справочник RxNorm',
                url: 'https://rxnav.nlm.nih.gov/'
            },
            {
                title: 'Документация openFDA',
                url: 'https://open.fda.gov/apis/drug/label/'
            }
        ],
        matchedTerm: searchName
    };
}

/* ==========================================
   ОТОБРАЖЕНИЕ РЕЗУЛЬТАТА ПОИСКА
   ========================================== */

function renderMedicineAIResult(data, query) {
    const container = $('#medicine-results');
    const status = $('#medicine-status');

    if (!container || !status) return;

    status.style.display = 'none';

    const sources = Array.isArray(data.sources) ? data.sources : [];

    const article = document.createElement('article');
    article.className = 'medicine-result-card';

    article.innerHTML = `
        <div class="medicine-result-top">
            <div class="medicine-art">✚</div>
            <div>
                <h3>${escapeHTML(query)}</h3>
                <p>Медицинская справка · данные открытых источников</p>
            </div>
        </div>

        <div class="medicine-info medicine-ai-answer">
            <p>${formatAIText(data.answer)}</p>
        </div>

        ${sources.length ? `
            <div class="medicine-info">
                <h4>Источники</h4>
                <ul class="misol-source-list">
                    ${sources.map(source => `
                        <li>
                            <a href="${escapeHTML(source.url)}"
                               target="_blank"
                               rel="noopener noreferrer">
                                ${escapeHTML(source.title || source.url)}
                            </a>
                        </li>
                    `).join('')}
                </ul>
            </div>
        ` : ''}

        <p class="medicine-source">
            ✦ Справочная информация из открытых баз США.
            Она не подтверждает регистрацию препарата в Казахстане
            и не заменяет официальную инструкцию.
        </p>

        <button class="favorite-button">♡ В избранное</button>
    `;

    const favButton = article.querySelector('.favorite-button');
    const key = `ai-${query.toLowerCase()}`;

    const syncFavorite = () => {
        const saved = favorites.some(item => item.key === key);

        favButton.classList.toggle('saved', saved);
        favButton.textContent = saved
            ? '♥ В избранном'
            : '♡ В избранное';
    };

    favButton.addEventListener('click', () => {
        toggleFavorite({ key, name: query });
        syncFavorite();
    });

    syncFavorite();
    container.replaceChildren(article);
}

/* ==========================================
   ФОРМА ПОИСКА ЛЕКАРСТВ
   ========================================== */

async function searchMedicine(name) {
    const query = String(name || '').trim();

    if (!query) {
        showMedicineMessage(
            'Введите название препарата',
            'Например: парацетамол, ибупрофен или флуоксетин.'
        );
        return;
    }

    const form = $('#medicine-form');
    const button = form?.querySelector('button');

    if (button) {
        button.disabled = true;
        button.textContent = 'Ищем...';
    }

    showMedicineMessage(
        'MISOL Pharma ищет препарат',
        'Проверяем открытые медицинские базы. Результаты могут относиться к рынку США.',
        true
    );

    try {
        const data = await askMISOL(query, 'medicine');
        renderMedicineAIResult(data, query);
    } catch (error) {
        console.error('MISOL Search:', error);

        showMedicineMessage(
            'Не удалось выполнить поиск',
            error.message.includes('Failed to fetch')
                ? 'Не удалось подключиться к открытым медицинским базам. Проверь интернет и повтори попытку.'
                : error.message
        );
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = 'Найти';
        }
    }
}

const medicineForm = $('#medicine-form');

if (medicineForm) {
    medicineForm.addEventListener('submit', event => {
        event.preventDefault();

        const input = $('#medicine-search');
        if (input) searchMedicine(input.value);
    });
}

document.querySelectorAll('.search-chip').forEach(button => {
    button.addEventListener('click', () => {
        const input = $('#medicine-search');

        if (!input) return;

        input.value = button.dataset.search;
        searchMedicine(button.dataset.search);
    });
});

/* ==========================================
   НАПОМИНАНИЯ
   ========================================== */

const reminderForm = $('#reminder-form');

if (reminderForm) {
    reminderForm.addEventListener('submit', event => {
        event.preventDefault();

        const item = {
            id: Date.now(),
            name: $('#reminder-name').value.trim(),
            time: $('#reminder-time').value,
            date: $('#reminder-date').value,
            note: $('#reminder-note').value.trim(),
            done: false,
            notified: false
        };

        if (!item.name || !item.time || !item.date) return;

        reminders.push(item);
        saveData('misol_reminders', reminders);

        event.target.reset();

        renderReminders();
        renderHome();
        renderCalendar();

        alert('Напоминание сохранено!');
    });
}

function renderReminders() {
    const container = $('#reminder-list');
    if (!container) return;

    if (!reminders.length) {
        container.innerHTML = `
            <div class="medicine-status">
                <div class="empty-icon">◷</div>
                <h3>Напоминаний пока нет</h3>
                <p>Добавь первое напоминание с помощью формы выше.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    [...reminders]
        .sort((a, b) =>
            (a.date + a.time).localeCompare(b.date + b.time)
        )
        .forEach(item => {
            const element = document.createElement('div');

            element.className = `reminder-item ${item.done ? 'done' : ''}`;

            element.innerHTML = `
                <div>
                    <strong>${escapeHTML(item.name)}</strong>
                    <p>${escapeHTML(item.date)} · ${escapeHTML(item.time)}</p>
                    ${item.note ? `<p>${escapeHTML(item.note)}</p>` : ''}
                    <p>${item.done ? '✓ Приём отмечен' : 'Ожидает отметки'}</p>
                </div>

                <div class="reminder-actions">
                    <button class="small-action">
                        ${item.done ? 'Отменить отметку' : 'Принято'}
                    </button>
                    <button class="small-action delete">Удалить</button>
                </div>
            `;

            const [doneButton, deleteButton] =
                element.querySelectorAll('button');

            doneButton.addEventListener('click', () => {
                item.done = !item.done;

                saveData('misol_reminders', reminders);

                renderReminders();
                renderHome();
                renderCalendar();
            });

            deleteButton.addEventListener('click', () => {
                if (!confirm('Удалить это напоминание?')) return;

                reminders = reminders.filter(
                    reminder => reminder.id !== item.id
                );

                saveData('misol_reminders', reminders);

                renderReminders();
                renderHome();
                renderCalendar();
            });

            container.appendChild(element);
        });
}

function renderHome() {
    const container = $('#home-reminders');
    if (!container) return;

    const upcoming = reminders
        .filter(item => !item.done)
        .sort((a, b) =>
            (a.date + a.time).localeCompare(b.date + b.time)
        )
        .slice(0, 4);

    if (!upcoming.length) {
        container.innerHTML = `
            <div class="medicine-status">
                <div class="empty-icon">◷</div>
                <h3>Пока нет напоминаний</h3>
                <p>Добавь напоминание, чтобы видеть его здесь.</p>
                <button class="secondary-button" data-go="reminders">
                    ＋ Добавить напоминание
                </button>
            </div>
        `;

        const goButton = container.querySelector('[data-go]');

        if (goButton) {
            goButton.addEventListener('click', () =>
                openPage('reminders')
            );
        }

        return;
    }

    container.innerHTML = upcoming.map(item => `
        <div class="preview-item">
            <span>${escapeHTML(item.name)} · ${escapeHTML(item.date)}</span>
            <span>${escapeHTML(item.time)}</span>
        </div>
    `).join('');
}

/* ==========================================
   УВЕДОМЛЕНИЯ БРАУЗЕРА
   ========================================== */

async function enableNotifications() {
    if (!('Notification' in window)) {
        alert('Этот браузер не поддерживает уведомления.');
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === 'granted') {
        alert(
            'Уведомления разрешены. Оставляй сайт открытым для проверки напоминаний.'
        );
    } else {
        alert('Разрешение на уведомления не получено.');
    }
}

function checkReminders() {
    if (
        !('Notification' in window) ||
        Notification.permission !== 'granted'
    ) return;

    const now = new Date();

    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
    ].join('-');

    const currentTime = [
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0')
    ].join(':');

    reminders.forEach(item => {
        if (item.done || item.notified) return;

        if (item.date === today && item.time === currentTime) {
            new Notification('MISOL AI — напоминание', {
                body: `Проверь назначение: ${item.name}`
            });

            item.notified = true;
            saveData('misol_reminders', reminders);
        }
    });
}

if ('Notification' in window) {
    const notificationButton = $('.notification-button');

    if (notificationButton) {
        notificationButton.addEventListener(
            'click',
            enableNotifications
        );
    }
}

setInterval(checkReminders, 30000);

/* ==========================================
   КАЛЕНДАРЬ
   ========================================== */

let calendarDate = new Date();

function renderCalendar() {
    const monthElement = $('#calendar-month');
    const grid = $('#calendar-grid');

    if (!monthElement || !grid) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    monthElement.textContent = new Intl.DateTimeFormat('ru-RU', {
        month: 'long',
        year: 'numeric'
    }).format(calendarDate);

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (firstDay.getDay() + 6) % 7;

    const names = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    grid.innerHTML = names.map(name =>
        `<div class="calendar-day-name">${name}</div>`
    ).join('');

    for (let i = 0; i < offset; i++) {
        grid.innerHTML += '<div class="calendar-day empty"></div>';
    }

    const today = new Date();

    for (let day = 1; day <= daysInMonth; day++) {
        const dateKey =
            `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        const hasEvent = reminders.some(
            item => item.date === dateKey
        );

        const isToday =
            today.getFullYear() === year &&
            today.getMonth() === month &&
            today.getDate() === day;

        grid.innerHTML += `
            <button
                class="calendar-day ${hasEvent ? 'has-event' : ''} ${isToday ? 'today' : ''}"
                data-date="${dateKey}">
                ${day}
            </button>
        `;
    }

    grid.querySelectorAll('[data-date]').forEach(button => {
        button.addEventListener('click', () =>
            renderCalendarEvents(button.dataset.date)
        );
    });

    const selectedDate =
        today.getFullYear() === year && today.getMonth() === month
            ? `${year}-${String(month + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
            : `${year}-${String(month + 1).padStart(2, '0')}-01`;

    renderCalendarEvents(selectedDate);
}

function renderCalendarEvents(date) {
    const container = $('#calendar-events');
    if (!container) return;

    const events = reminders.filter(item => item.date === date);

    container.innerHTML =
        `<h3>События на ${escapeHTML(date)}</h3>`;

    if (!events.length) {
        container.innerHTML +=
            '<p class="muted">На эту дату событий нет.</p>';
        return;
    }

    events.forEach(item => {
        container.innerHTML += `
            <div class="calendar-event">
                <strong>
                    ${escapeHTML(item.time)} · ${escapeHTML(item.name)}
                </strong>
                <p class="muted">
                    ${item.done ? 'Приём отмечен' : 'Ожидает отметки'}
                </p>
            </div>
        `;
    });
}

const calendarPrev = $('#calendar-prev');
const calendarNext = $('#calendar-next');

if (calendarPrev) {
    calendarPrev.addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        renderCalendar();
    });
}

if (calendarNext) {
    calendarNext.addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
        renderCalendar();
    });
}

/* ==========================================
   ДНЕВНИК ЗДОРОВЬЯ
   ========================================== */

const healthForm = $('#health-form');

if (healthForm) {
    healthForm.addEventListener('submit', event => {
        event.preventDefault();

        const entry = {
            id: Date.now(),
            feeling: $('#health-feeling').value,
            note: $('#health-note').value.trim(),
            date: new Date().toLocaleString('ru-RU')
        };

        healthEntries.unshift(entry);
        saveData('misol_health', healthEntries);

        event.target.reset();
        renderHealth();

        alert('Запись сохранена!');
    });
}

function renderHealth() {
    const container = $('#health-history');
    if (!container) return;

    if (!healthEntries.length) {
        container.innerHTML =
            '<p class="muted">Записей пока нет.</p>';
        return;
    }

    container.innerHTML = '<h3>История записей</h3>';

    healthEntries.forEach(entry => {
        const item = document.createElement('div');
        item.className = 'history-item';

        item.innerHTML = `
            <strong>${escapeHTML(entry.feeling)}</strong>
            <p>${escapeHTML(entry.date)}</p>
            <p>${escapeHTML(entry.note || 'Без заметки')}</p>
        `;

        container.appendChild(item);
    });
}

/* ==========================================
   MISOL AI — ЧАТ
   ========================================== */

const chatForm = $('#chat-form');
const chatInput = $('#chat-input');
const chatMessages = $('#chat-messages');

function addChatMessage(text, className, sources = []) {
    if (!chatMessages) return;

    const message = document.createElement('div');
    message.className = className;

    const body = document.createElement('div');
    body.innerHTML = formatAIText(text);

    message.appendChild(body);

    if (sources.length) {
        const links = document.createElement('div');
        links.className = 'misol-chat-sources';

        links.innerHTML =
            '<strong>Источники:</strong> ' +
            sources.map(source => `
                <a href="${escapeHTML(source.url)}"
                   target="_blank"
                   rel="noopener noreferrer">
                    ${escapeHTML(source.title || source.url)}
                </a>
            `).join(' · ');

        message.appendChild(links);
    }

    chatMessages.appendChild(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

if (chatForm && chatInput && chatMessages) {
    chatForm.addEventListener('submit', async event => {
        event.preventDefault();

        const question = chatInput.value.trim();
        if (!question) return;

        addChatMessage(question, 'user-message');
        chatInput.value = '';

        const sendButton = chatForm.querySelector(
            'button[type="submit"], button'
        );

        if (sendButton) sendButton.disabled = true;

        const waiting = document.createElement('div');
        waiting.className = 'ai-message';
        waiting.textContent =
            'MISOL AI проверяет доступные медицинские источники…';

        chatMessages.appendChild(waiting);

        try {
            const data = await askMISOL(question, 'chat');

            waiting.remove();

            addChatMessage(
                data.answer,
                'ai-message',
                data.sources || []
            );
        } catch (error) {
            waiting.remove();

            addChatMessage(
                `Пока не удалось получить справочные данные: ${error.message}. Попробуй задать вопрос о конкретном лекарстве или действующем веществе.`,
                'ai-message'
            );

            console.error('MISOL AI chat:', error);
        } finally {
            if (sendButton) sendButton.disabled = false;
        }
    });
}

/* ==========================================
   НАСТРОЙКИ И ОЧИСТКА
   ========================================== */

const clearDataButton = $('#clear-data');

if (clearDataButton) {
    clearDataButton.addEventListener('click', () => {
        const confirmed = confirm(
            'Удалить все сохранённые напоминания, записи здоровья и избранное?'
        );

        if (!confirmed) return;

        localStorage.removeItem('misol_reminders');
        localStorage.removeItem('misol_health');
        localStorage.removeItem('misol_favorites');

        reminders = [];
        healthEntries = [];
        favorites = [];

        renderReminders();
        renderHealth();
        renderHome();
        renderCalendar();

        alert('Локальные данные очищены.');
    });
}

/* ==========================================
   ПЕРВЫЙ ЗАПУСК
   ========================================== */

renderHome();
renderReminders();
renderHealth();
renderCalendar();

console.log('MISOL AI успешно запущен!');

/* ==========================================
   ДОПОЛНИТЕЛЬНЫЕ СТИЛИ
   ========================================== */

const misolDynamicStyle = document.createElement('style');

misolDynamicStyle.textContent = `
.medicine-ai-answer {
    line-height: 1.7;
    white-space: normal;
}

.misol-source-list {
    padding-left: 20px;
}

.misol-source-list li {
    margin: 7px 0;
    overflow-wrap: anywhere;
}

.misol-source-list a,
.misol-chat-sources a {
    color: #69d9ff;
    text-decoration: underline;
}

.misol-chat-sources {
    margin-top: 10px;
    font-size: 12px;
    opacity: .9;
    line-height: 1.7;
}

.misol-chat-sources a {
    margin-left: 5px;
}
`;

document.head.appendChild(misolDynamicStyle);
