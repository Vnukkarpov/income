(() => {
  const STORAGE_KEY = 'income_calendar_entries_v1';

  const MONTHS_NOM = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];
  const MONTHS_SHORT = [
    'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
    'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'
  ];
  const WEEKDAYS_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const WEEKDAYS_MON = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  // Состояние
  let entries = loadEntries();
  let currentView = 'day';
  let selectedDate = toDateStr(new Date());
  let addMethod = 'cash';
  let editMethod = 'cash';
  let toastTimer = null;
  let lastAddedId = null;
  let lastDayTotal = 0;
  let daySlideDir = null;

  function haptic(ms = 8) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  function animateTotal(el, fromVal, toVal) {
    const start = Number(fromVal) || 0;
    const end = Number(toVal) || 0;
    if (start === end) {
      el.textContent = formatMoney(end);
      return;
    }
    const duration = 260;
    const t0 = performance.now();
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 260);

    function frame(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = p < 1 ? start + (end - start) * eased : end;
      el.textContent = formatMoney(current);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // DOM
  const tabs = document.querySelectorAll('.tab');
  const views = {
    day: document.getElementById('view-day'),
    week: document.getElementById('view-week'),
    month: document.getElementById('view-month')
  };

  // День
  const dayTitle = document.getElementById('dayTitle');
  const dayTodayBtn = document.getElementById('dayTodayBtn');
  const dayTotal = document.getElementById('dayTotal');
  const dayCash = document.getElementById('dayCash');
  const dayCard = document.getElementById('dayCard');
  const dayTip = document.getElementById('dayTip');
  const dayEntriesEl = document.getElementById('dayEntries');
  const dayEmptyEl = document.getElementById('dayEmpty');

  // Быстрый ввод
  const addForm = document.getElementById('addForm');
  const addSubmitBtn = addForm.querySelector('.add-submit');
  const inputClient = document.getElementById('inputClient');
  const inputTime = document.getElementById('inputTime');
  const inputTimeBtn = document.getElementById('inputTimeBtn');
  const inputDate = document.getElementById('inputDate');
  const inputDateLabel = document.getElementById('inputDateLabel');
  const inputAmount = document.getElementById('inputAmount');
  const inputTip = document.getElementById('inputTip');
  const addPayBtns = addForm.querySelectorAll('.pay-btn');

  // Неделя
  const weekTitle = document.getElementById('weekTitle');
  const weekTodayBtn = document.getElementById('weekTodayBtn');
  const weekTotal = document.getElementById('weekTotal');
  const weekCash = document.getElementById('weekCash');
  const weekCard = document.getElementById('weekCard');
  const weekTip = document.getElementById('weekTip');
  const weekDaysList = document.getElementById('weekDaysList');

  // Месяц
  const monthTitle = document.getElementById('monthTitle');
  const monthTodayBtn = document.getElementById('monthTodayBtn');
  const monthTotal = document.getElementById('monthTotal');
  const monthCash = document.getElementById('monthCash');
  const monthCard = document.getElementById('monthCard');
  const monthTip = document.getElementById('monthTip');
  const monthMeta = document.getElementById('monthMeta');
  const monthGrid = document.getElementById('monthGrid');

  // Модалка редактирования
  const editModal = document.getElementById('editModal');
  const editForm = document.getElementById('editForm');
  const editId = document.getElementById('editId');
  const editDate = document.getElementById('editDate');
  const editTime = document.getElementById('editTime');
  const editTimeBtn = document.getElementById('editTimeBtn');
  const editClient = document.getElementById('editClient');
  const editAmount = document.getElementById('editAmount');
  const editTip = document.getElementById('editTip');
  const editPayBtns = document.querySelectorAll('#editPayToggle .pay-btn');
  const deleteEntryBtn = document.getElementById('deleteEntryBtn');

  // Модалка 24ч пикера времени
  const timePickerModal = document.getElementById('timePickerModal');
  const wheelHours = document.getElementById('wheelHours');
  const wheelMinutes = document.getElementById('wheelMinutes');
  const timePickerDoneBtn = document.getElementById('timePickerDoneBtn');
  const timePickerNowBtn = document.getElementById('timePickerNowBtn');
  let timePickerCallback = null;
  let pickerHour = 12;
  let pickerMinute = 0;

  // Модалка бэкапа
  const backupModal = document.getElementById('backupModal');
  const backupBtn = document.getElementById('backupBtn');
  const backupStats = document.getElementById('backupStats');
  const exportBtn = document.getElementById('exportBtn');
  const importInput = document.getElementById('importInput');

  const toastEl = document.getElementById('toast');

  // --- Утилиты дат и форматирования ---
  function toDateStr(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateStr, delta) {
    const d = parseDate(dateStr);
    d.setDate(d.getDate() + delta);
    return toDateStr(d);
  }

  function addMonths(dateStr, delta) {
    const d = parseDate(dateStr);
    const targetDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(targetDay, maxDay));
    return toDateStr(d);
  }

  function getMonday(dateStr) {
    const d = parseDate(dateStr);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return toDateStr(d);
  }

  function currentTimeStr() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  function parseAmount(val) {
    const num = parseFloat(String(val || '').replace(',', '.'));
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
  }

  function formatMoney(num) {
    const val = Math.round((Number(num) || 0) * 100) / 100;
    const hasCents = !Number.isInteger(val);
    return val.toLocaleString('ru-RU', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0
    }) + ' €';
  }

  function formatCompact(num) {
    const n = Math.round(Number(num) || 0);
    if (n >= 100000) return Math.round(n / 1000) + 'к';
    if (n >= 10000) {
      const k = n / 1000;
      return (Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, '')) + 'к';
    }
    return String(n);
  }

  function formatDayTitle(dateStr) {
    const d = parseDate(dateStr);
    const wd = WEEKDAYS_SHORT[d.getDay()];
    return `${wd}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  }

  function formatShortChipDate(dateStr) {
    const today = toDateStr(new Date());
    if (dateStr === today) return 'Сегодня';
    if (dateStr === addDays(today, 1)) return 'Завтра';
    if (dateStr === addDays(today, -1)) return 'Вчера';
    const d = parseDate(dateStr);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  }

  function sumStats(list) {
    let cash = 0;
    let card = 0;
    let tip = 0;
    for (const item of list) {
      const amt = Number(item.amount) || 0;
      const t = Number(item.tip) || 0;
      if (item.method === 'card') card += amt;
      else cash += amt;
      tip += t;
    }
    return { cash, card, tip, total: cash + card + tip };
  }

  // --- Хранилище ---
  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveEntries() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // --- Рендер ---
  function render() {
    if (currentView === 'day') renderDay();
    else if (currentView === 'week') renderWeek();
    else if (currentView === 'month') renderMonth();
  }

  function syncQuickDate(dateStr) {
    inputDate.value = dateStr;
    inputDateLabel.textContent = formatShortChipDate(dateStr);
  }

  function setQuickTime(val) {
    const clean = val || currentTimeStr();
    inputTime.value = clean;
    inputTimeBtn.textContent = clean;
  }

  function setEditTime(val) {
    const clean = val || '12:00';
    editTime.value = clean;
    editTimeBtn.textContent = clean;
  }

  function renderDay() {
    const today = toDateStr(new Date());
    dayTitle.textContent = formatDayTitle(selectedDate);
    dayTodayBtn.classList.toggle('hidden', selectedDate === today);

    syncQuickDate(selectedDate);
    if (!inputTime.value) {
      setQuickTime(currentTimeStr());
    }

    const list = entries
      .filter((e) => e.date === selectedDate)
      .sort((a, b) => (a.time || '').localeCompare(b.time || '') || (a.createdAt || 0) - (b.createdAt || 0));

    const stats = sumStats(list);
    if (lastAddedId) {
      animateTotal(dayTotal, lastDayTotal, stats.total);
    } else {
      dayTotal.textContent = formatMoney(stats.total);
    }
    lastDayTotal = stats.total;
    dayCash.textContent = formatMoney(stats.cash);
    dayCard.textContent = formatMoney(stats.card);
    dayTip.textContent = formatMoney(stats.tip);

    dayEntriesEl.classList.remove('slide-left', 'slide-right');
    if (daySlideDir) {
      void dayEntriesEl.offsetWidth;
      dayEntriesEl.classList.add(daySlideDir === 'left' ? 'slide-left' : 'slide-right');
      daySlideDir = null;
    }

    dayEntriesEl.innerHTML = '';
    dayEmptyEl.classList.toggle('hidden', list.length > 0);

    let newCardEl = null;
    for (const item of list) {
      const li = document.createElement('li');
      const amount = Number(item.amount) || 0;
      const tip = Number(item.tip) || 0;
      const isPlan = amount === 0 && tip === 0;
      const isNew = item.id === lastAddedId;

      li.className = 'entry-card' + (isPlan ? ' is-plan' : '') + (isNew ? ' is-new' : '');
      if (isNew) newCardEl = li;
      li.dataset.id = item.id;

      const timeEl = document.createElement('div');
      timeEl.className = 'entry-time';
      timeEl.textContent = item.time || '--:--';

      const clientEl = document.createElement('div');
      clientEl.className = 'entry-client' + (item.client ? '' : ' muted');
      clientEl.textContent = item.client || 'Без имени';

      const moneyEl = document.createElement('div');
      moneyEl.className = 'entry-money';

      const sumEl = document.createElement('div');
      sumEl.className = 'entry-sum';
      sumEl.textContent = isPlan ? '—' : formatMoney(amount + tip);

      const badgesEl = document.createElement('div');
      badgesEl.className = 'entry-badges';

      if (isPlan) {
        const b = document.createElement('span');
        b.className = 'badge badge-plan';
        b.textContent = 'Без суммы';
        badgesEl.appendChild(b);
      } else {
        if (amount > 0) {
          const methodBadge = document.createElement('span');
          methodBadge.className = 'badge ' + (item.method === 'card' ? 'badge-card' : 'badge-cash');
          methodBadge.textContent = item.method === 'card' ? 'Безнал' : 'Нал';
          badgesEl.appendChild(methodBadge);
        }
        if (tip > 0) {
          const tipBadge = document.createElement('span');
          tipBadge.className = 'badge badge-tip';
          tipBadge.textContent = `+${formatMoney(tip)} чай`;
          badgesEl.appendChild(tipBadge);
        }
      }

      moneyEl.appendChild(sumEl);
      moneyEl.appendChild(badgesEl);

      li.appendChild(timeEl);
      li.appendChild(clientEl);
      li.appendChild(moneyEl);

      li.addEventListener('click', () => openEditModal(item.id));
      dayEntriesEl.appendChild(li);
    }

    if (newCardEl) {
      newCardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    lastAddedId = null;
  }

  function renderWeek() {
    const today = toDateStr(new Date());
    const mon = getMonday(selectedDate);
    const sun = addDays(mon, 6);
    const currentMon = getMonday(today);

    const d1 = parseDate(mon);
    const d2 = parseDate(sun);
    if (d1.getMonth() === d2.getMonth()) {
      weekTitle.textContent = `${d1.getDate()}–${d2.getDate()} ${MONTHS_SHORT[d1.getMonth()]}`;
    } else {
      weekTitle.textContent = `${d1.getDate()} ${MONTHS_SHORT[d1.getMonth()]} – ${d2.getDate()} ${MONTHS_SHORT[d2.getMonth()]}`;
    }
    weekTodayBtn.classList.toggle('hidden', mon === currentMon);

    const weekEntries = entries.filter((e) => e.date >= mon && e.date <= sun);
    const stats = sumStats(weekEntries);

    weekTotal.textContent = formatMoney(stats.total);
    weekCash.textContent = formatMoney(stats.cash);
    weekCard.textContent = formatMoney(stats.card);
    weekTip.textContent = formatMoney(stats.tip);

    weekDaysList.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const dateStr = addDays(mon, i);
      const d = parseDate(dateStr);
      const dayList = weekEntries.filter((e) => e.date === dateStr);
      const dayStats = sumStats(dayList);

      const li = document.createElement('li');
      li.className = 'week-day-card' + (dateStr === today ? ' is-today' : '');

      const left = document.createElement('div');
      left.className = 'week-day-left';

      const nameEl = document.createElement('span');
      nameEl.className = 'week-day-name';
      nameEl.textContent = WEEKDAYS_MON[i];

      const dateEl = document.createElement('span');
      dateEl.className = 'week-day-date';
      dateEl.textContent = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;

      left.appendChild(nameEl);
      left.appendChild(dateEl);

      if (dayList.length > 0) {
        const cntEl = document.createElement('span');
        cntEl.className = 'week-day-count';
        cntEl.textContent = String(dayList.length);
        left.appendChild(cntEl);
      }

      const sumEl = document.createElement('div');
      sumEl.className = 'week-day-sum' + (dayStats.total === 0 ? ' zero' : '');
      sumEl.textContent = dayStats.total > 0 ? formatMoney(dayStats.total) : '0 €';

      li.appendChild(left);
      li.appendChild(sumEl);

      li.addEventListener('click', () => {
        selectedDate = dateStr;
        switchView('day');
      });

      weekDaysList.appendChild(li);
    }
  }

  function renderMonth() {
    const today = toDateStr(new Date());
    const d = parseDate(selectedDate);
    const year = d.getFullYear();
    const month = d.getMonth();

    monthTitle.textContent = `${MONTHS_NOM[month]} ${year}`;
    const todayD = parseDate(today);
    monthTodayBtn.classList.toggle('hidden', year === todayD.getFullYear() && month === todayD.getMonth());

    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const monthEntries = entries.filter((e) => e.date.startsWith(prefix));
    const stats = sumStats(monthEntries);

    monthTotal.textContent = formatMoney(stats.total);
    monthCash.textContent = formatMoney(stats.cash);
    monthCard.textContent = formatMoney(stats.card);
    monthTip.textContent = formatMoney(stats.tip);

    // Подсчёт по дням
    const byDay = new Map();
    const countByDay = new Map();
    for (const e of monthEntries) {
      const val = (Number(e.amount) || 0) + (Number(e.tip) || 0);
      byDay.set(e.date, (byDay.get(e.date) || 0) + val);
      countByDay.set(e.date, (countByDay.get(e.date) || 0) + 1);
    }

    const paidDays = Array.from(byDay.values()).filter((v) => v > 0);
    const maxDay = paidDays.length ? Math.max(...paidDays) : 0;
    const avgDay = paidDays.length ? Math.round(stats.total / paidDays.length) : 0;
    monthMeta.textContent = `Записей: ${monthEntries.length} · Рабочих дней: ${paidDays.length}` +
      (avgDay > 0 ? ` · В среднем: ${formatMoney(avgDay)}/день` : '');

    // Построение сетки
    monthGrid.innerHTML = '';
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Пн = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      const empty = document.createElement('div');
      empty.className = 'month-cell empty';
      monthGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${prefix}${String(day).padStart(2, '0')}`;
      const daySum = byDay.get(dateStr) || 0;
      const dayCount = countByDay.get(dateStr) || 0;

      const cell = document.createElement('button');
      cell.type = 'button';
      let cls = 'month-cell';
      if (dateStr === today) cls += ' is-today';
      if (daySum > 0 && maxDay > 0) {
        const ratio = daySum / maxDay;
        if (ratio >= 0.75) cls += ' heat-4';
        else if (ratio >= 0.5) cls += ' heat-3';
        else if (ratio >= 0.25) cls += ' heat-2';
        else cls += ' heat-1';
      }
      cell.className = cls;

      const numEl = document.createElement('span');
      numEl.className = 'month-day-num';
      numEl.textContent = String(day);
      cell.appendChild(numEl);

      if (daySum > 0) {
        const sumEl = document.createElement('span');
        sumEl.className = 'month-day-sum';
        sumEl.textContent = formatCompact(daySum);
        cell.appendChild(sumEl);
      } else if (dayCount > 0) {
        const dot = document.createElement('span');
        dot.className = 'month-day-plan';
        cell.appendChild(dot);
      }

      cell.addEventListener('click', () => {
        selectedDate = dateStr;
        switchView('day');
      });

      monthGrid.appendChild(cell);
    }
  }

  // --- Переключение вкладок ---
  function switchView(viewName) {
    currentView = viewName;
    tabs.forEach((btn) => {
      const isActive = btn.dataset.view === viewName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    Object.entries(views).forEach(([name, el]) => {
      el.classList.toggle('active', name === viewName);
    });
    render();
  }

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic(6);
      switchView(btn.dataset.view);
    });
  });

  // --- Раскрытие карточек Итого ---
  ['daySummaryCard', 'weekSummaryCard', 'monthSummaryCard'].forEach((id) => {
    const card = document.getElementById(id);
    const toggle = () => {
      haptic(6);
      const expanded = card.classList.toggle('expanded');
      card.setAttribute('aria-expanded', String(expanded));
    };
    card.addEventListener('click', toggle);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });

  // --- Навигация по датам ---
  document.getElementById('dayPrev').addEventListener('click', () => {
    haptic(6);
    daySlideDir = 'right';
    selectedDate = addDays(selectedDate, -1);
    renderDay();
  });
  document.getElementById('dayNext').addEventListener('click', () => {
    haptic(6);
    daySlideDir = 'left';
    selectedDate = addDays(selectedDate, 1);
    renderDay();
  });
  dayTodayBtn.addEventListener('click', () => {
    haptic(6);
    selectedDate = toDateStr(new Date());
    renderDay();
  });

  document.getElementById('weekPrev').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, -7);
    renderWeek();
  });
  document.getElementById('weekNext').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, 7);
    renderWeek();
  });
  weekTodayBtn.addEventListener('click', () => {
    selectedDate = toDateStr(new Date());
    renderWeek();
  });

  document.getElementById('monthPrev').addEventListener('click', () => {
    selectedDate = addMonths(selectedDate, -1);
    renderMonth();
  });
  document.getElementById('monthNext').addEventListener('click', () => {
    selectedDate = addMonths(selectedDate, 1);
    renderMonth();
  });
  monthTodayBtn.addEventListener('click', () => {
    selectedDate = toDateStr(new Date());
    renderMonth();
  });

  // Свайпы влево/вправо на экране День
  let touchStartX = 0;
  let touchStartY = 0;
  const swipeArea = document.getElementById('daySwipeArea');
  swipeArea.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
    touchStartY = e.changedTouches[0].clientY;
  }, { passive: true });
  swipeArea.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      haptic(6);
      daySlideDir = dx < 0 ? 'left' : 'right';
      selectedDate = addDays(selectedDate, dx < 0 ? 1 : -1);
      renderDay();
    }
  }, { passive: true });

  // --- Быстрое добавление записи ---
  inputDate.addEventListener('change', () => {
    if (inputDate.value) {
      inputDateLabel.textContent = formatShortChipDate(inputDate.value);
    }
  });

  addPayBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic(6);
      addMethod = btn.dataset.method;
      addPayBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const client = inputClient.value.trim();
    const amount = parseAmount(inputAmount.value);
    const tip = parseAmount(inputTip.value);
    const date = inputDate.value || selectedDate;
    const time = inputTime.value || currentTimeStr();

    if (!client && amount === 0 && tip === 0) {
      haptic(18);
      addForm.classList.remove('shake');
      void addForm.offsetWidth;
      addForm.classList.add('shake');
      inputAmount.focus();
      showToast('Введите клиента или сумму');
      return;
    }

    const newId = createId();
    entries.push({
      id: newId,
      date,
      time,
      client,
      amount: Math.max(0, amount),
      method: addMethod,
      tip: Math.max(0, tip),
      createdAt: Date.now()
    });
    saveEntries();
    haptic(12);

    addSubmitBtn.textContent = '✓ Добавлено';
    addSubmitBtn.classList.add('added');
    setTimeout(() => {
      addSubmitBtn.textContent = '+ Добавить';
      addSubmitBtn.classList.remove('added');
    }, 650);

    inputClient.value = '';
    inputAmount.value = '';
    inputTip.value = '';
    setQuickTime(currentTimeStr());

    if (date !== selectedDate) {
      showToast(`Добавлено на ${formatShortChipDate(date)}`);
      syncQuickDate(selectedDate);
    } else {
      lastAddedId = newId;
    }
    renderDay();
  });

  // --- Редактирование и удаление ---
  function openEditModal(id) {
    const item = entries.find((e) => e.id === id);
    if (!item) return;

    editId.value = item.id;
    editDate.value = item.date;
    setEditTime(item.time || '12:00');
    editClient.value = item.client || '';
    editAmount.value = item.amount ? String(item.amount) : '';
    editTip.value = item.tip ? String(item.tip) : '';
    editMethod = item.method === 'card' ? 'card' : 'cash';
    editPayBtns.forEach((b) => b.classList.toggle('active', b.dataset.method === editMethod));

    editModal.classList.remove('hidden');
  }

  editPayBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      editMethod = btn.dataset.method;
      editPayBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  editForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = editId.value;
    const idx = entries.findIndex((item) => item.id === id);
    if (idx === -1) return;

    entries[idx] = {
      ...entries[idx],
      date: editDate.value || entries[idx].date,
      time: editTime.value || entries[idx].time,
      client: editClient.value.trim(),
      amount: parseAmount(editAmount.value),
      tip: parseAmount(editTip.value),
      method: editMethod
    };
    saveEntries();
    editModal.classList.add('hidden');
    showToast('Сохранено');
    render();
  });

  deleteEntryBtn.addEventListener('click', () => {
    const id = editId.value;
    if (!confirm('Удалить эту запись?')) return;
    entries = entries.filter((item) => item.id !== id);
    saveEntries();
    editModal.classList.add('hidden');
    showToast('Запись удалена');
    render();
  });

  // --- Резервная копия ---
  backupBtn.addEventListener('click', () => {
    const stats = sumStats(entries);
    backupStats.textContent = `Всего записей: ${entries.length} · На сумму ${formatMoney(stats.total)}`;
    backupModal.classList.remove('hidden');
  });

  exportBtn.addEventListener('click', () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dohody-backup-${toDateStr(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Копия сохранена');
  });

  importInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const imported = Array.isArray(data) ? data : data.entries;
      if (!Array.isArray(imported)) throw new Error('Неверный формат');

      const valid = imported.filter((item) => item && typeof item.date === 'string');
      if (!confirm(`Найдено записей: ${valid.length}. Заменить текущие данные на копию из файла?`)) {
        importInput.value = '';
        return;
      }

      entries = valid.map((item) => ({
        id: item.id || createId(),
        date: item.date,
        time: item.time || '12:00',
        client: String(item.client || ''),
        amount: Math.max(0, Number(item.amount) || 0),
        method: item.method === 'card' ? 'card' : 'cash',
        tip: Math.max(0, Number(item.tip) || 0),
        createdAt: item.createdAt || Date.now()
      }));
      saveEntries();
      backupModal.classList.add('hidden');
      showToast(`Восстановлено записей: ${entries.length}`);
      render();
    } catch {
      showToast('Не удалось прочитать файл');
    } finally {
      importInput.value = '';
    }
  });

  // --- 24-часовой пикер времени (два колёсика) ---
  const WHEEL_ITEM_H = 44;

  function buildWheel(container, max, onChange) {
    container.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const div = document.createElement('div');
      div.className = 'wheel-item';
      div.textContent = String(i).padStart(2, '0');
      div.dataset.val = String(i);
      div.addEventListener('click', () => {
        container.scrollTo({ top: i * WHEEL_ITEM_H, behavior: 'smooth' });
      });
      container.appendChild(div);
    }

    let rafId = null;
    let lastIdx = -1;
    container.addEventListener('scroll', () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const idx = Math.max(0, Math.min(max - 1, Math.round(container.scrollTop / WHEEL_ITEM_H)));
        if (idx !== lastIdx) {
          if (lastIdx !== -1) haptic(4);
          lastIdx = idx;
          highlightWheel(container, idx);
          onChange(idx);
        }
      });
    }, { passive: true });
  }

  function highlightWheel(container, activeIdx) {
    const items = container.children;
    for (let i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', i === activeIdx);
    }
  }

  function scrollWheelTo(container, idx, smooth) {
    const target = idx * WHEEL_ITEM_H;
    if (smooth) {
      container.scrollTo({ top: target, behavior: 'smooth' });
    } else {
      container.scrollTop = target;
    }
    highlightWheel(container, idx);
  }

  buildWheel(wheelHours, 24, (h) => { pickerHour = h; });
  buildWheel(wheelMinutes, 60, (m) => { pickerMinute = m; });

  function openTimePicker(initialStr, onSelect) {
    const parts = (initialStr || currentTimeStr()).split(':');
    pickerHour = Math.max(0, Math.min(23, parseInt(parts[0], 10) || 0));
    pickerMinute = Math.max(0, Math.min(59, parseInt(parts[1], 10) || 0));
    timePickerCallback = onSelect;
    timePickerModal.classList.remove('hidden');

    requestAnimationFrame(() => {
      scrollWheelTo(wheelHours, pickerHour, false);
      scrollWheelTo(wheelMinutes, pickerMinute, false);
    });
  }

  inputTimeBtn.addEventListener('click', () => {
    openTimePicker(inputTime.value, (val) => setQuickTime(val));
  });

  editTimeBtn.addEventListener('click', () => {
    openTimePicker(editTime.value, (val) => setEditTime(val));
  });

  timePickerNowBtn.addEventListener('click', () => {
    const now = new Date();
    pickerHour = now.getHours();
    pickerMinute = now.getMinutes();
    scrollWheelTo(wheelHours, pickerHour, true);
    scrollWheelTo(wheelMinutes, pickerMinute, true);
  });

  timePickerDoneBtn.addEventListener('click', () => {
    const val = `${String(pickerHour).padStart(2, '0')}:${String(pickerMinute).padStart(2, '0')}`;
    if (timePickerCallback) timePickerCallback(val);
    timePickerModal.classList.add('hidden');
  });

  // Закрытие модалок
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      document.getElementById(el.dataset.close).classList.add('hidden');
    });
  });

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    requestAnimationFrame(() => toastEl.classList.add('visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
      setTimeout(() => {
        if (!toastEl.classList.contains('visible')) {
          toastEl.classList.add('hidden');
        }
      }, 220);
    }, 2000);
  }

  // Регистрация Service Worker для оффлайн-работы
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Старт
  setQuickTime(currentTimeStr());
  render();
})();
