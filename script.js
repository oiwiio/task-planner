// DATA
let tasks = [];
let filter = 'all';
let sortBy = 'created';

const TRIGGERS = ['нужно','надо','сделать','доделать','завершить','выполнить','купить','заказать','оплатить','позвонить','написать','отправить','встретиться','принести','забрать','починить','настроить','собрать','убрать','помыть','вынести','сварить','приготовить','испечь','пожарить','запланировать'];
const CONFIRM_VERBS = ['сварить','пожарить','испечь','приготовить','купить','заказать','оплатить','починить','собрать','убрать','помыть','вынести','позвонить','написать'];

const PRIORITY_HIGH = ['срочно','важно','кровь из носу','немедленно','обязательно'];
const PRIORITY_LOW = ['было бы неплохо','может быть','необязательно','если успею'];

const DAYS_RU = {
  'понедельник':1,'вторник':2,'среда':3,'четверг':4,'пятница':5,'суббота':6,'воскресенье':0,
  'пн':1,'вт':2,'ср':3,'чт':4,'пт':5,'сб':6,'вс':0,
  'понедельника':1,'вторника':2,'среды':3,'четверга':4,'пятницы':5,'субботы':6,'воскресенья':0
};

const CATEGORIES = [
  { key:'work',   label:'💼 Работа',     words:['отчёт','проект','клиент','созвон','встреча','дедлайн','презентация','задача','рабочий','совещание'] },
  { key:'food',   label:'🍲 Готовка',     words:['сварить','пожарить','испечь','приготовить','пельмени','суп','ужин','завтрак','обед','готовить','блюдо'] },
  { key:'shop',   label:'🛒 Покупки',    words:['купить','заказать','оплатить','хлеб','молоко','продукты','магазин','аптека'] },
  { key:'home',   label:'🏠 Домашнее',  words:['убрать','помыть','вынести','починить','прибраться','постирать','убраться','ремонт'] },
  { key:'health', label:'💊 Здоровье',  words:['врач','лекарство','спорт','тренировка','записаться','доктор','больница','аптека','сон'] },
  { key:'social', label:'👤 Личное',    words:['маме','папе','другу','подруге','день рождения','родители','семья','позвонить','встретиться'] },
];

const MONTHS = {'января':1,'февраля':2,'марта':3,'апреля':4,'мая':5,'июня':6,'июля':7,'августа':8,'сентября':9,'октября':10,'ноября':11,'декабря':12};

//LOAD/SAVE 
function save() {
  try { localStorage.setItem('tasks_v2', JSON.stringify(tasks)); } catch(e){}
}
function load() {
  try {
    const s = localStorage.getItem('tasks_v2');
    if (s) tasks = JSON.parse(s);
  } catch(e){ tasks = []; }
}

//PARSING 
function splitSentences(text) {
  return text.split(/[.!?;,\n]+/).map(s => s.trim()).filter(s => s.length > 2);
}

function findTrigger(s) {
  const lower = s.toLowerCase();
  return TRIGGERS.some(t => lower.includes(t));
}
function findConfirmVerb(s) {
  const lower = s.toLowerCase();
  return CONFIRM_VERBS.some(t => lower.includes(t));
}

function parseDate(s) {
  const lower = s.toLowerCase();
  const today = new Date(); today.setHours(0,0,0,0);

  // Explicit dd.mm.yyyy or dd/mm/yyyy
  let m = lower.match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (m) {
    const d = new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2]-1, +m[1]);
    return { date: d, label: formatDate(d) };
  }
  // dd month
  m = lower.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/);
  if (m) {
    const d = new Date(today.getFullYear(), MONTHS[m[2]]-1, +m[1]);
    return { date: d, label: formatDate(d) };
  }

  if (lower.includes('послезавтра')) {
    const d = new Date(today); d.setDate(d.getDate()+2);
    return { date: d, label: 'послезавтра' };
  }
  if (lower.includes('завтра')) {
    const d = new Date(today); d.setDate(d.getDate()+1);
    return { date: d, label: 'завтра' };
  }
  if (lower.includes('сегодня')) {
    return { date: today, label: 'сегодня' };
  }

  // Day of week
  for (const [name, dow] of Object.entries(DAYS_RU)) {
    const re = new RegExp('(в|до|на|к)\\s+' + name, 'i');
    if (lower.match(re) || (lower.includes(name) && !lower.match(/вторник/) === (name==='вт'))) {
      if (lower.includes(name)) {
        const d = new Date(today);
        let diff = (dow - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
        return { date: d, label: name };
      }
    }
  }
  // fallback: just today
  return { date: today, label: 'сегодня' };
}

function parseTime(s) {
  const m = s.match(/(\d{1,2})[:\.](\d{2})/);
  if (m) return `${m[1]}:${m[2]}`;
  if (/вечер/.test(s)) return 'вечером';
  if (/утр/.test(s)) return 'утром';
  if (/ночь|ночью/.test(s)) return 'ночью';
  if (/обед/.test(s)) return 'в обед';
  return null;
}

function parsePriority(s) {
  const lower = s.toLowerCase();
  if (PRIORITY_HIGH.some(w => lower.includes(w))) return 'high';
  if (PRIORITY_LOW.some(w => lower.includes(w))) return 'low';
  return 'mid';
}

function parseCategory(s) {
  const lower = s.toLowerCase();
  for (const cat of CATEGORIES) {
    if (cat.words.some(w => lower.includes(w))) return cat.label;
  }
  return '❓ Другое';
}

function cleanTitle(s) {
  // Remove date/time noise words
  return s.replace(/\b(завтра|сегодня|послезавтра|срочно|важно|немедленно|обязательно|нужно|надо)\b/gi,'')
    .replace(/\s{2,}/g,' ').replace(/^\s+|\s+$/g,'').replace(/^[,;]+/, '').trim();
}

function buildTask(sentence, id) {
  const { date, label: dateLabel } = parseDate(sentence);
  const time = parseTime(sentence);
  const priority = parsePriority(sentence);
  const category = parseCategory(sentence);
  const title = cleanTitle(sentence) || sentence.trim();
  return { id: id || Date.now() + Math.random(), title, date: date.toISOString(), dateLabel, time, priority, category, done: false, created: Date.now() };
}

//CONFIRM QUEUE
let pendingConfirm = [];

function parseText() {
  const text = document.getElementById('inputText').value.trim();
  if (!text) return;

  const sentences = splitSentences(text);
  const toAdd = [];
  pendingConfirm = [];

  sentences.forEach(s => {
    if (findTrigger(s)) {
      toAdd.push(buildTask(s));
    } else if (findConfirmVerb(s)) {
      pendingConfirm.push(s);
    }
    // else ignore
  });

  toAdd.forEach(t => tasks.push(t));
  save();
  renderConfirmBanner();
  render();
}

function renderConfirmBanner() {
  const banner = document.getElementById('confirmBanner');
  const list = document.getElementById('confirmList');
  if (!pendingConfirm.length) { banner.classList.remove('visible'); return; }

  list.innerHTML = '';
  pendingConfirm.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'confirm-item';
    const title = cleanTitle(s) || s;
    li.innerHTML = `<span class="action-text">«${title}»</span>
      <button class="confirm-yes" onclick="confirmTask(${i})">+ Добавить</button>
      <button class="confirm-no" onclick="rejectTask(${i})">Отменить</button>`;
    list.appendChild(li);
  });
  banner.classList.add('visible');
}

function confirmTask(i) {
  if (!pendingConfirm[i]) return;
  tasks.push(buildTask(pendingConfirm[i]));
  pendingConfirm[i] = null;
  save();
  renderConfirmBanner();
  render();
}
function rejectTask(i) {
  pendingConfirm[i] = null;
  renderConfirmBanner();
}
// After confirming/rejecting re-render banner without nulls
function renderConfirmBanner() {
  pendingConfirm = pendingConfirm.filter(x => x !== null);
  const banner = document.getElementById('confirmBanner');
  const list = document.getElementById('confirmList');
  if (!pendingConfirm.length) { banner.classList.remove('visible'); return; }

  list.innerHTML = '';
  pendingConfirm.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'confirm-item';
    const title = cleanTitle(s) || s;
    li.innerHTML = `<span class="action-text">«${title}»</span>
      <button class="confirm-yes" onclick="confirmTask(${i})">+ Добавить</button>
      <button class="confirm-no" onclick="rejectTask(${i})">Отменить</button>`;
    list.appendChild(li);
  });
  banner.classList.add('visible');
}

function confirmTask(i) {
  const s = pendingConfirm[i];
  if (!s) return;
  tasks.push(buildTask(s));
  pendingConfirm.splice(i, 1);
  save(); renderConfirmBanner(); render();
}
function rejectTask(i) {
  pendingConfirm.splice(i, 1);
  renderConfirmBanner();
}

//RENDER
function formatDate(d) {
  return d.toLocaleDateString('ru-RU', { day:'2-digit', month:'2-digit', year:'numeric' });
}

function priorityLabel(p) {
  if (p==='high') return '🔴 Высокий';
  if (p==='low') return '⚪ Низкий';
  return '🟡 Средний';
}

function prioritySort(p) { return p==='high'?0:p==='mid'?1:2; }

function getSorted(arr) {
  const copy = [...arr];
  if (sortBy === 'date') {
    copy.sort((a,b) => new Date(a.date) - new Date(b.date));
  } else if (sortBy === 'priority') {
    copy.sort((a,b) => prioritySort(a.priority) - prioritySort(b.priority));
  } else {
    copy.sort((a,b) => a.created - b.created);
  }
  return copy;
}

function render() {
  const active = tasks.filter(t => !t.done);
  const done = tasks.filter(t => t.done);

  const activeFiltered = filter === 'done' ? [] : filter === 'active' ? getSorted(active) : getSorted(active);
  const doneFiltered = filter === 'active' ? [] : getSorted(done);

  const taskList = document.getElementById('taskList');
  const doneList = document.getElementById('doneList');
  const doneSectionTitle = document.getElementById('doneSectionTitle');
  const emptyState = document.getElementById('emptyState');
  const countEl = document.getElementById('tasksCount');

  taskList.innerHTML = '';
  doneList.innerHTML = '';

  const showing = filter === 'all' ? tasks.length : filter === 'active' ? active.length : done.length;
  countEl.textContent = showing === 0 ? '' : `${showing} ${plural(showing,'задача','задачи','задач')}`;

  if (!tasks.length || (filter==='active' && !active.length) || (filter==='done' && !done.length) || (filter==='all' && !tasks.length)) {
    emptyState.classList.add('visible');
  } else {
    emptyState.classList.remove('visible');
  }

  (filter !== 'done' ? activeFiltered : []).forEach(t => taskList.appendChild(createCard(t)));
  
  if (doneFiltered.length && filter !== 'active') {
    doneSectionTitle.style.display = 'flex';
    doneFiltered.forEach(t => doneList.appendChild(createCard(t)));
  } else {
    doneSectionTitle.style.display = 'none';
  }
}

function plural(n, a, b, c) {
  const v = Math.abs(n) % 100;
  if (v >= 11 && v <= 19) return c;
  const vv = v % 10;
  if (vv === 1) return a;
  if (vv >= 2 && vv <= 4) return b;
  return c;
}

function createCard(t) {
  const div = document.createElement('div');
  div.className = `task-card priority-${t.priority}${t.done ? ' done' : ''}`;
  div.dataset.id = t.id;

  const badgePriority = `<span class="badge badge-${t.priority}">${priorityLabel(t.priority)}</span>`;
  const badgeDate = `<span class="badge badge-date">📅 ${t.dateLabel || formatDate(new Date(t.date))}</span>`;
  const badgeTime = t.time ? `<span class="badge badge-time">⏰ ${t.time}</span>` : '';
  const badgeCat = `<span class="badge badge-cat">${t.category}</span>`;

  div.innerHTML = `
    <div class="priority-bar"></div>
    <div class="task-checkbox" onclick="toggleDone('${t.id}')">
      <svg width="11" height="9" viewBox="0 0 11 9" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M1 4L4.5 7.5L10 1" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="task-body">
      <div class="task-title">${escHtml(t.title)}</div>
      <div class="task-meta">${badgeDate}${badgeTime}${badgePriority}${badgeCat}</div>
    </div>
    <button class="task-delete" onclick="deleteTask('${t.id}')" title="Удалить">×</button>
  `;
  return div;
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function toggleDone(id) {
  const t = tasks.find(x => String(x.id) === String(id));
  if (t) { t.done = !t.done; save(); render(); }
}

function deleteTask(id) {
  tasks = tasks.filter(x => String(x.id) !== String(id));
  save(); render();
}

function clearAll() {
  if (tasks.length && !confirm('Удалить все задачи?')) return;
  tasks = [];
  pendingConfirm = [];
  document.getElementById('inputText').value = '';
  document.getElementById('confirmBanner').classList.remove('visible');
  save(); render();
}

function setFilter(f, btn) {
  filter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  render();
}

function setSortAndRender(val) {
  sortBy = val;
  render();
}

function loadExample() {
  document.getElementById('inputText').value = 'Завтра в 15:00 позвонить клиенту. Срочно нужно доделать отчёт до пятницы! Вечером купить молоко и хлеб. Я хочу сварить пельмени. Записаться к врачу до понедельника — важно. Было бы неплохо прибраться в выходные.';
}

//INIT
load();
render();
