"use strict";

const data = portalData;
const main = document.getElementById("main");
const dialog = document.getElementById("modal");
const gradeSelect = document.getElementById("grade");
const toast = document.getElementById("toast");
const storageKey = "chveni-skola.v1";
const grades = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const months = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const defaults = { grade: 5, requests: [], feedback: [], initiatives: [], events: [], votes: [], joined: [] };

function readStorage() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return { ...defaults, ...saved };
  } catch {
    return { ...defaults };
  }
}

let state = readStorage();
let route = "home";
let week = 0;
let initiativeFilter = "all";
let eventFilter = "all";
let calendarMonth = firstOfMonth(today());
let calendarDay = null;
const plannedMeals = new Set();
const calendarWeekdays = [...data.weekdays, "შაბათი", "კვირა"];
const fullMonths = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
let feedbackFilter = "all";
let recordFilter = "all";
let activeForm = null;
let restoreFocus = null;
let toastTimer;
let sequence = 0;

const forms = {
  request: { heading: "კვების მოთხოვნა", success: "კვების მოთხოვნა და თანხმობა ჩაიწერა." },
  feedback: { heading: "უკუკავშირის დატოვება", success: "უკუკავშირი შენს ჩანაწერებში შეინახა." },
  initiative: { heading: "კლასის ინიციატივა", success: "კლასის ინიციატივა დაფაზე დაემატა." },
  event: { heading: "აქტივობის დაგეგმვა", success: "აქტივობა კალენდარში დაემატა." }
};

const approvalSteps = [
  "მოთხოვნა დაფიქსირდა",
  "დამრიგებლის განხილვა",
  "ადმინისტრაციის განხილვა",
  "შეთანხმებულია"
];
const mealRatings = {
  good: "მომეწონა",
  okay: "ნორმალური იყო",
  improve: "გასაუმჯობესებელია"
};

function save(changes) {
  const next = { ...state, ...changes };
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    state = next;
    return true;
  } catch {
    return false;
  }
}

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 4200);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]
  ));
}

function id() {
  sequence += 1;
  return Date.now().toString(36) + "-" + sequence.toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}

function icon(name) {
  return '<img src="assets/' + name + '.webp" alt="" width="48" height="48">';
}

function tile(name, color) {
  return '<span class="icon-tile ' + color + '">' + icon(name) + '</span>';
}

function pill(text, neutral = false) {
  return '<span class="pill' + (neutral ? " neutral" : "") + '">' + escapeHtml(text) + '</span>';
}

function gradeLabel(grade) {
  return grade ? grades[grade - 1] + " კლასი" : "ყველა კლასი";
}

function gradeOptions(selected, everyone = false) {
  return (everyone ? '<option value="0">ყველა კლასი</option>' : "") + grades.map((label, index) =>
    '<option value="' + (index + 1) + '"' + (index + 1 === selected ? " selected" : "") + '>' + label + ' კლასი</option>'
  ).join("");
}

function options(values, selected) {
  return values.map((value) => '<option value="' + escapeHtml(value) + '"' + (value === selected ? ' selected' : '') + '>' +
    escapeHtml(value) + '</option>').join("");
}

function levelIndex(grade = state.grade) {
  if (grade <= 4) return 0;
  if (grade <= 8) return 1;
  return 2;
}

function today() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tbilisi", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  return new Date(Date.UTC(values.year, values.month - 1, values.day));
}

function firstOfMonth(date, offset = 0) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

function iso(date) {
  return date.toISOString().slice(0, 10);
}

function monthLabel(date) {
  return fullMonths[date.getUTCMonth()] + " " + date.getUTCFullYear();
}

function dayLabel(date) {
  return date.getUTCDate() + " " + monthLabel(date);
}

function fromIso(value) {
  return new Date(value + "T00:00:00Z");
}

function shortDate(date) {
  return date.getUTCDate() + " " + months[date.getUTCMonth()];
}

function schoolDays(offset = week) {
  const now = today();
  const monday = addDays(now, -((now.getUTCDay() + 6) % 7) + offset * 7);
  return data.weekdays.map((label, index) => ({ label, date: addDays(monday, index) }));
}

function menuFor(grade = state.grade, offset = week) {
  const choices = data.menus[levelIndex(grade)];
  return schoolDays(offset).map((day, index) => ({
    ...day, dish: data.dishes[choices[(index + offset + choices.length) % choices.length]]
  }));
}

function weekRange(offset = week) {
  const days = schoolDays(offset);
  return shortDate(days[0].date) + " – " + shortDate(days.at(-1).date);
}

function matchingEvents() {
  const anchor = schoolDays(0)[0].date;
  const sample = data.sampleEvents.map((item) => {
    const date = iso(addDays(anchor, item.offset));
    return { ...item, id: item.id + "-" + date, date, sample: true };
  });
  return [...sample, ...state.events].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time)
  );
}

function action(label, name, value, style = "") {
  return '<button type="button" class="btn ' + style + '" data-action="' + name + '"' +
    (value === undefined ? "" : ' data-value="' + escapeHtml(value) + '"') + '>' + label + '</button>';
}

function link(label, target, style = "text-link") {
  return '<a class="' + style + '" href="#' + target + '">' + label + '</a>';
}

function filters(kind, choices, selected) {
  return '<div class="filters" role="group" aria-label="ფილტრი">' + choices.map(([value, label]) =>
    '<button type="button" class="filter" data-action="' + kind + '" data-value="' + escapeHtml(value) + '" aria-pressed="' +
    (value === selected) + '">' + escapeHtml(label) + '</button>'
  ).join("") + '</div>';
}

function head(page, description, button = "") {
  const item = data.nav.find((entry) => entry.id === page);
  return '<section class="page-head ' + item.color + '"><div class="page-title">' + tile(item.icon, item.color) +
    '<div><h1>' + (page === "records" ? "მოთხოვნები და ჩანაწერები" : item.name) +
    '</h1><p>' + description + '</p></div></div>' + button + '</section>';
}

function empty(title, message) {
  return '<div class="panel empty"><h2>' + title + '</h2><p>' + message + '</p></div>';
}

function eventDate(date, color) {
  const eventDay = fromIso(date);
  return '<time class="event-date ' + color + '" datetime="' + date + '"><b>' + eventDay.getUTCDate() +
    '</b><span>' + months[eventDay.getUTCMonth()] + '</span></time>';
}

function home() {
  const date = today();
  const key = iso(date);
  const meals = menuFor(state.grade, 0);
  const todayDish = meals.find((item) => iso(item.date) === key);
  const events = matchingEvents().filter((item) => item.date >= key && (!item.grade || item.grade === state.grade)).slice(0, 3);
  const initiative = state.initiatives.findLast((item) => item.grade === state.grade)
    ?? data.sampleInitiatives.find((item) => item.grade === state.grade)
    ?? data.sampleInitiatives[0];

  return '<div class="home-layout"><section class="home-lead"><div><p class="home-date">' +
    dayLabel(date) + ' · ' + gradeLabel(state.grade) +
    '</p><h1>ჩვენი სკოლის<br> ყოველდღიურობა</h1><p>დაგეგმე კვება, ნახე რა ხდება სკოლაში და გაუზიარე კლასს შენი იდეა.</p>' +
    '<div class="home-actions">' + link("კვირის მენიუ", "menu", "btn primary") +
    link("აქტივობების კალენდარი", "calendar", "btn") + '</div></div><div class="today-meal">' +
    (todayDish ? tile(todayDish.dish.icon, todayDish.dish.color) + '<p>დღევანდელი მენიუ · მაგალითი</p><h2>' +
      todayDish.dish.name + '</h2><p>' + todayDish.dish.side + '</p>' + action("კერძის ნახვა", "home-meal", key, "text-link") :
      tile("meal", "yellow") + '<h2>კვირის რაციონი</h2><p>ნახე კერძები და მონიშნე სასურველი კვების დღეები.</p>' +
      link("მენიუს ნახვა", "menu")) + '</div></section>' +
    '<div class="home-columns"><section class="panel home-agenda"><div class="section-heading"><div class="heading-icon">' +
    icon("calendar") + '<h2>უახლოესი აქტივობები</h2></div>' + link("კალენდარი", "calendar") + '</div>' +
    (events.length ? '<ul class="calendar-agenda">' + events.map((item) =>
      '<li><button type="button" class="event-row" data-action="event-detail" data-value="' + escapeHtml(item.id) + '">' +
      eventDate(item.date, item.color) + '<span class="entry-center"><span class="entry-name">' + escapeHtml(item.title) +
      '</span><span class="entry-note">' + escapeHtml(item.time + ' · ' + item.place) + '</span></span></button></li>'
    ).join("") + '</ul>' : '<p class="agenda-empty">უახლოესი აქტივობები აქ გამოჩნდება.</p>') + '</section>' +
    '<section class="panel home-initiative ' + initiative.color + '"><div class="section-heading"><div class="heading-icon">' +
    icon("idea") + '<h2>იდეები კლასებიდან</h2></div>' + pill(gradeLabel(initiative.grade)) + '</div>' +
    '<h3>' + escapeHtml(initiative.title) + '</h3><p>' + escapeHtml(initiative.body) + '</p>' +
    link("ყველა ინიციატივა", "initiatives", "btn") + '</section></div>' +
    '<div class="home-links"><a href="#feedback">' + tile("feedback", "peach") +
    '<span><strong>უკუკავშირი</strong><small>გაგვიზიარე შენი მოსაზრება</small></span></a><a href="#learn">' +
    tile("book", "blue") + '<span><strong>სასწავლო კუთხე</strong><small>მოკლე გაკვეთილები და სავარჯიშოები</small></span></a></div></div>';
}

function hasMealRequest(grade, date) {
  return state.requests.some((item) => !item.cancelled && item.grade === grade && item.days.includes(date));
}

function menu() {
  const level = data.levels[levelIndex()];
  const now = iso(today());
  const weekButton = (label, step, char, disabled) => '<button type="button" class="btn icon-button" data-action="week" data-value="' +
    step + '" aria-label="' + label + '"' + (disabled ? " disabled" : "") + '>' + char + '</button>';
  return head("menu", "ნახე სასწავლო კვირის კერძები და მონიშნე დღეები კვების მოთხოვნისთვის.",
    link("ჩემი მოთხოვნები", "records", "btn")) +
    '<div class="toolbar panel menu-toolbar"><div class="toolbar-group">' +
    weekButton("წინა კვირა", -1, "‹", week <= -1) + '<strong>' + weekRange() + '</strong>' +
    weekButton("შემდეგი კვირა", 1, "›", week >= 2) + '</div><div class="toolbar-group">' +
    pill(gradeLabel(state.grade)) + pill(level.label + " · " + level.ages, true) +
    '<span class="demo-label">საჩვენებელი რაციონი</span></div></div>' +
    '<div class="week-list">' + menuFor().map(({ label, date, dish }) => {
      const key = iso(date);
      const requested = hasMealRequest(state.grade, key);
      const past = key < now;
      const selected = plannedMeals.has(key);
      const energy = Math.round(dish.nutrition[0] * level.scale);
      return '<article class="week-card panel' + (key === now ? ' current-menu-day' : '') + '"><div class="meal-day-heading"><h2>' +
        label + '</h2><time datetime="' + key + '"' + (key === now ? ' aria-current="date"' : '') + '>' + shortDate(date) + '</time></div>' +
        '<button type="button" class="dish-card ' + dish.color + '" data-action="meal" data-value="' + key + '">' +
        icon(dish.icon) + '<span><small>ძირითადი კერძი</small><strong>' + dish.name + '</strong><small>' + energy + ' კკალ ულუფაში</small></span></button>' +
        '<div class="meal-side">' + icon("leaf") + '<span><small>გარნირი და დამატება</small><strong>' + dish.side + '</strong></span></div>' +
        (past || requested ? '<p class="meal-state">' + (requested ? '✓ მოთხოვნა დაფიქსირდა' : 'თარიღი გასულია') + '</p>' :
          '<button type="button" class="choose-day" data-action="choose-meal" data-value="' + key +
          '" aria-label="მონიშნე ' + label + ' ' + shortDate(date) + '" aria-pressed="' + selected +
          '"><span aria-hidden="true">' + (selected ? '✓' : '') + '</span>მონიშნე დღე</button>') + '</article>';
    }).join("") + '</div><div class="menu-checkout"><div>' + icon("records") + '<div><strong>' +
    (plannedMeals.size ? 'მონიშნულია ' + plannedMeals.size + ' დღე' : 'კვების მოთხოვნა') +
    '</strong><p>კერძები და კვებითი მონაცემები საჩვენებელი მაგალითებია.</p></div></div>' +
    action(plannedMeals.size ? "მონიშნული დღეების მოთხოვნა" : "კვების მოთხოვნა", "menu-request", "", "primary") + '</div>';
}

function feedbackPage() {
  const items = state.feedback.filter((item) => feedbackFilter === "all" || item.topic === feedbackFilter);
  const topicIcons = ["meal", "book", "home", "calendar", "idea"];
  const topicColors = ["yellow", "blue", "mint", "peach", "lilac"];
  return head("feedback", "შეაფასე კერძი ან დატოვე მოსაზრება სკოლის შესახებ.",
    action("უკუკავშირის დატოვება", "form", "feedback", "primary")) +
    '<div class="workspace-columns"><section class="panel topic-panel"><h2>რის შესახებ გინდა მოგვწერო?</h2>' +
    '<div class="topic-grid">' + data.topics.map((topic, index) =>
      '<button type="button" class="topic-card ' + topicColors[index] + '" data-action="feedback-topic" data-value="' +
      escapeHtml(topic) + '">' + icon(topicIcons[index]) + '<strong>' + escapeHtml(topic) + '</strong></button>'
    ).join("") + '</div><p>კერძის სწრაფი შეფასება მისი დეტალებიდან შეგიძლია.</p>' + link("კვირის მენიუ", "menu") +
    '</section><section class="panel feedback-history"><div class="section-heading"><h2>შენი უკუკავშირი</h2></div>' +
    filters("feedback-filter", [["all", "ყველა თემა"], ...data.topics.map((topic) => [topic, topic])], feedbackFilter) +
    (items.length ? '<div class="feedback-entries">' + items.toReversed().map((item) => '<article>' +
      '<p class="meta">' + escapeHtml(item.topic) + ' · ' + gradeLabel(item.grade) + '</p><h3>' + escapeHtml(item.title) + '</h3>' +
      (item.rating ? pill(mealRatings[item.rating]) : '') + (item.body ? '<p>' + escapeHtml(item.body) + '</p>' : '') +
      '</article>'
    ).join("") + '</div>' : '<p class="empty-copy">ამ თემაზე შენი ჩანაწერები აქ გამოჩნდება.</p>') + '</section></div>';
}

function initiativePage() {
  const records = [...state.initiatives.toReversed(), ...data.sampleInitiatives];
  const items = records.filter((item) => initiativeFilter === "all" || item.grade === state.grade);
  return head("initiatives", "გააცანი სკოლას თქვენი კლასის იდეა და მონიშნე ინიციატივები, რომლებსაც მხარს უჭერ.",
    action("ინიციატივის დამატება", "form", "initiative", "primary")) +
    '<div class="toolbar panel">' + filters("initiative-filter", [["all", "ყველა კლასი"], ["grade", gradeLabel(state.grade)]], initiativeFilter) +
    '</div><div class="cards">' + (items.length ? items.map((item) => {
      const voted = state.votes.includes(item.id);
      return '<article class="initiative-card panel ' + item.color + '"><div class="listing-top">' + tile(item.icon, item.color) + pill(gradeLabel(item.grade)) +
        '</div><div class="meta">' + escapeHtml(item.type) + (data.sampleInitiatives.includes(item) ? " · მაგალითი" : "") +
        '</div><h2>' + escapeHtml(item.title) + '</h2><p>' + escapeHtml(item.body) + '</p>' +
        '<button type="button" class="btn" data-action="vote" data-value="' + escapeHtml(item.id) + '" aria-pressed="' + voted + '">' +
        (voted ? "✓ მხარდაჭერილია" : "მხარს ვუჭერ") + '</button></article>';
    }).join("") : empty("ამ კლასის ინიციატივები ჯერ არ არის", "დაამატე თქვენი კლასის პირველი იდეა.")) + '</div>';
}

function calendarGrid(events, currentDate) {
  const nextMonth = firstOfMonth(calendarMonth, 1);
  const weekdayOffset = (calendarMonth.getUTCDay() + 6) % 7;
  const first = addDays(calendarMonth, -weekdayOffset);
  const daysInMonth = addDays(nextMonth, -1).getUTCDate();
  const rowCount = Math.ceil((weekdayOffset + daysInMonth) / 7);
  const eventsByDate = Map.groupBy(events, (item) => item.date);
  const rows = Array.from({ length: rowCount }, (_, row) => '<tr>' +
    calendarWeekdays.map((_, col) => {
      const date = addDays(first, row * 7 + col);
      const key = iso(date);
      const items = eventsByDate.get(key) ?? [];
      const nearby = date < calendarMonth || date >= nextMonth;
      const description = dayLabel(date) + (items.length ? ' · ' + items.length + ' აქტივობა' : '');
      const preview = items.slice(0, 2).map((item) =>
        '<span class="calendar-entry ' + item.color + '" aria-hidden="true" title="' + escapeHtml(item.title) + '">' +
        escapeHtml(item.title) + '</span>'
      ).join("");
      return '<td><button type="button" class="calendar-cell' + (nearby ? ' adjacent' : '') +
        (items.length ? ' has-events' : '') + '" data-action="calendar-day" data-value="' + key +
        '" aria-label="' + escapeHtml(description) + '" aria-pressed="' + (key === calendarDay) + '"' +
        (key === currentDate ? ' aria-current="date"' : '') + '><span class="day-number">' + date.getUTCDate() +
        '</span>' + preview + (items.length > 2 ? '<span class="calendar-more" aria-hidden="true">+' + (items.length - 2) + '</span>' : '') +
        (items.length ? '<span class="day-count" aria-hidden="true">' + items.length + '</span>' : '') + '</button></td>';
    }).join("") + '</tr>'
  ).join("");
  return '<table class="month-grid" aria-labelledby="calendar-month"><thead><tr>' +
    calendarWeekdays.map((label) => '<th scope="col"><span class="sr-only">' + label +
      '</span><span aria-hidden="true">' + label.slice(0, 2) + '</span></th>').join("") +
    '</tr></thead><tbody>' + rows + '</tbody></table>';
}

function calendarPage() {
  const events = matchingEvents().filter((item) => {
    if (eventFilter === "joined") return state.joined.includes(item.id);
    if (eventFilter === "grade") return !item.grade || item.grade === state.grade;
    return true;
  });
  const now = today();
  const currentDate = iso(now);
  const monthKey = iso(calendarMonth).slice(0, 7);
  const currentMonth = monthKey === currentDate.slice(0, 7);
  const agenda = events.filter((item) => {
    if (calendarDay) return item.date === calendarDay;
    if (currentMonth) return item.date >= currentDate;
    return item.date.startsWith(monthKey);
  });
  const monthTitle = monthLabel(calendarMonth);
  const agendaTitle = calendarDay ? dayLabel(fromIso(calendarDay)) :
    currentMonth ? "მომავალი აქტივობები" : "თვის აქტივობები";
  const dateToPlan = calendarDay && calendarDay >= currentDate ? calendarDay : "";
  return head("calendar", "აირჩიე თარიღი, ნახე სკოლის განრიგი და დაგეგმე აქტივობა.",
    action("აქტივობის დაგეგმვა", "plan-day", dateToPlan, "primary")) +
    '<div class="toolbar calendar-filters">' + filters("event-filter",
      [["all", "ყველა აქტივობა"], ["grade", gradeLabel(state.grade)], ["joined", "მონიშნული"]], eventFilter) +
    '</div><div class="calendar-layout"><section class="panel calendar-panel"><div class="calendar-heading"><h2 id="calendar-month">' +
    monthTitle + '</h2><div class="calendar-controls">' + action("დღეს", "calendar-today", "now", "ghost") +
    '<button type="button" class="btn icon-button" data-action="calendar-month" data-value="-1" aria-label="წინა თვე">‹</button>' +
    '<button type="button" class="btn icon-button" data-action="calendar-month" data-value="1" aria-label="შემდეგი თვე">›</button>' +
    '</div></div>' + calendarGrid(events, currentDate) + '</section>' +
    '<section class="panel agenda-panel" aria-labelledby="agenda-title"><div class="calendar-heading"><h2 id="agenda-title">' + agendaTitle +
    '</h2>' + (calendarDay ? action("თვის სიაზე დაბრუნება", "calendar-clear", "", "text-link") : '') + '</div>' +
    (agenda.length ? '<ul class="calendar-agenda">' + agenda.map((item) =>
      '<li><button type="button" class="event-row" data-action="event-detail" data-value="' + escapeHtml(item.id) + '">' +
      eventDate(item.date, item.color) + '<span class="entry-center"><span class="entry-name">' + escapeHtml(item.title) +
      '</span><span class="entry-note">' + escapeHtml(item.time + ' · ' + item.place) + '</span><span class="entry-note">' +
      escapeHtml(gradeLabel(item.grade) + ' · ' + item.type + (item.sample ? ' · მაგალითი' : '')) +
      '</span></span>' + (state.joined.includes(item.id) ? pill("მონიშნული") : '') + '</button></li>'
    ).join("") + '</ul>' : '<p class="agenda-empty">ამ არჩევანში დაგეგმილი აქტივობები არ არის.</p>') +
    (dateToPlan ? action("აქტივობის დამატება ამ დღეს", "plan-day", dateToPlan, "soft-action") : '') +
    '</section></div>';
}

function learningPage() {
  return head("learn", "ისწავლე საკვების, ქიმიისა და გარემოს შესახებ მოკლე სავარჯიშოებით.") +
    '<div class="toolbar panel"><div class="toolbar-group">' + pill(gradeLabel(state.grade)) + pill(data.levels[levelIndex()].ages, true) +
    '</div></div><div class="lessons">' + data.lessons.filter((lesson) => lesson.levels.includes(levelIndex())).map((lesson) =>
      '<article class="lesson panel"><div class="lesson-visual ' + lesson.color + '">' + icon(lesson.icon) +
      '</div><div class="lesson-content"><div class="meta">' + lesson.subject +
      '</div><h2>' + lesson.title + '</h2><p>' + lesson.summary + '</p>' + action("სავარჯიშოს გახსნა", "lesson", lesson.id) + '</div></article>'
    ).join("") + '</div>';
}

function recordsPage() {
  const items = [
    ...state.requests.map((item) => ({ ...item, kind: "request", title: "კვების მოთხოვნა", note: item.days.map((day) => shortDate(fromIso(day))).join(", "),
      badge: item.cancelled ? "გაუქმებულია" : approvalSteps[item.approvalStage ?? 0], icon: "meal", color: "yellow" })),
    ...state.feedback.map((item) => ({ ...item, kind: "feedback", note: item.rating ? item.topic + " · " + mealRatings[item.rating] : item.topic, icon: "feedback", color: "peach" })),
    ...state.initiatives.map((item) => ({ ...item, kind: "initiative", note: item.type })),
    ...state.events.map((item) => ({ ...item, kind: "event", note: shortDate(fromIso(item.date)) + " · " + item.time, icon: "calendar" }))
  ].filter((item) => recordFilter === "all" || item.kind === recordFilter).sort((a, b) => b.created - a.created);

  return head("records", "ნახე კვების მოთხოვნების ეტაპები და ამ ბრაუზერში შენახული ჩანაწერები.") +
    '<div class="workspace-columns records-layout"><section class="panel request-intro">' + tile("records", "mint") +
    '<h2>ახალი კვების მოთხოვნა</h2><p>აირჩიე კლასი და სასურველი დღეები, შემდეგ დააფიქსირე თანხმობა.</p>' +
    action("კვების მოთხოვნის შექმნა", "form", "request", "primary") + '<p>შეთანხმების ეტაპები ამ ვერსიაში საცდელია.</p></section>' +
    '<section class="records-history"><div class="section-heading"><h2>შენახული ჩანაწერები</h2></div>' +
    filters("record-filter", [["all", "ყველა"], ["request", "კვების მოთხოვნები"], ["feedback", "უკუკავშირი"],
      ["initiative", "ინიციატივები"], ["event", "აქტივობები"]], recordFilter) +
    (items.length ? '<ul class="record-list">' + items.map((item) => {
      const isRequest = item.kind === "request";
      return '<li class="panel"><div class="record-top">' + tile(item.icon, item.color) +
        '<div class="entry-center"><h3 class="entry-name">' + escapeHtml(item.title) + '</h3><span class="entry-note">' +
        escapeHtml(gradeLabel(item.grade) + " · " + item.note) + '</span></div>' +
        (item.badge ? pill(item.badge, item.cancelled) : "") + '</div>' +
        (isRequest ? '<div class="record-bottom">' +
          (!item.cancelled ? '<div class="mini-progress" aria-hidden="true">' + approvalSteps.map((_, index) =>
            '<span' + (index <= (item.approvalStage ?? 0) ? ' class="reached"' : '') + '></span>'
          ).join("") + '</div>' : '') + action("ვრცლად", "request-detail", item.id) + '</div>' : '') + '</li>';
    }).join("") + '</ul>' : '<div class="panel empty"><h2>ჩანაწერები ჯერ არ არის</h2><p>შენ მიერ დამატებული ჩანაწერები აქ გამოჩნდება.</p></div>') +
    '</section></div>';
}

const pages = { home, menu, feedback: feedbackPage, initiatives: initiativePage, calendar: calendarPage, learn: learningPage, records: recordsPage };

function render(focusKey) {
  const nav = document.getElementById("navigation");
  nav.innerHTML = data.nav.map((item) => '<a href="#' + item.id + '" class="nav-link"' +
    (item.id === route ? ' aria-current="page"' : "") + '>' + icon(item.icon) + item.name + '</a>').join("");
  gradeSelect.value = String(state.grade);
  document.getElementById("grade-level").textContent = data.levels[levelIndex()].ages;
  main.innerHTML = pages[route]();
  if (focusKey) {
    const [name, value] = focusKey;
    Array.from(main.querySelectorAll("[data-action]")).find((element) =>
      element.dataset.action === name && element.dataset.value === value && !element.disabled
    )?.focus();
  }
}

function modal(title, contents, autofocus) {
  if (!dialog.open) restoreFocus = document.activeElement;
  dialog.innerHTML = '<div class="modal-inner"><div class="modal-top"><h2 id="modal-title">' + title +
    '</h2><button type="button" class="modal-close" data-action="close" aria-label="დახურვა">×</button></div>' +
    contents + '</div>';
  if (!dialog.open) dialog.showModal();
  const target = autofocus ? dialog.querySelector(autofocus) : dialog.querySelector(".modal-close");
  target?.focus();
}

function detailRows(rows) {
  return '<dl class="details">' + rows.map(([label, value]) =>
    '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>'
  ).join("") + '</dl>';
}

function mealDetail(date, offset) {
  const item = menuFor(state.grade, offset).find((entry) => iso(entry.date) === date);
  if (!item) return;
  const { label, dish } = item;
  const [energy, protein, fat, carbs] = dish.nutrition.map((value) => Math.round(value * data.levels[levelIndex()].scale));
  const request = date >= iso(today()) ? action("ამ დღისთვის მოთხოვნა", "meal-request", date, "primary") : "";
  modal(dish.name, '<p>' + label + ' · ' + shortDate(item.date) + ' · ' + gradeLabel(state.grade) + '</p>' +
    '<p><strong>გარნირი და დამატება</strong> · ' + dish.side + '</p><p><strong>ინგრედიენტები</strong> · ' + dish.ingredients +
    '</p><p><strong>ალერგენები</strong> · ' + dish.allergens + '</p>' +
    detailRows([["ენერგია", energy + " კკალ"], ["ცილა", protein + " გ"], ["ცხიმი", fat + " გ"], ["ნახშირწყლები", carbs + " გ"]]) +
    '<p class="form-help">მონაცემები და ინგრედიენტები მოცემულია საჩვენებელი ულუფისთვის.</p>' +
    '<div class="modal-actions">' + request + action("კერძის შეფასება", "meal-feedback", dish.name) + '</div>');
}

function input(label, name, limit) {
  return '<label><span>' + label + '</span><input name="' + name + '" required maxlength="' + limit + '"></label>';
}

function select(label, name, content, picker = "") {
  return '<label><span>' + label + '</span><select name="' + name + '" required ' + picker + '>' + content + '</select></label>';
}

function textarea(label, required = true) {
  return '<label><span>' + label + '</span><textarea name="body" maxlength="500"' + (required ? ' required' : '') + '></textarea></label>';
}

function requestChoices(grade, offset, selected) {
  const items = menuFor(grade, offset);
  const now = iso(today());
  return items.map(({ date, label, dish }) => {
    const day = iso(date);
    const taken = hasMealRequest(grade, day);
    return '<label class="check"><input type="checkbox" name="days" value="' + day + '"' +
      (day < now || taken ? " disabled" : selected.includes(day) ? " checked" : "") + '> <span>' +
      label + ' · ' + shortDate(date) + ' · ' + dish.name + (taken ? ' · უკვე მონიშნულია' : day < now ? ' · გასულია' : '') + '</span></label>';
  }).join("");
}

function form(kind, { day = "", days = day ? [day] : [], offset = week, mealName, topic } = {}) {
  const gradeField = select("კლასი", "grade", gradeOptions(state.grade), kind === "request" ? "data-request-grade" : "");
  const optionalGrades = select("კლასი", "grade", gradeOptions(state.grade, true));
  let body;
  if (kind === "request") {
    if (!days.length && offset < 1 && menuFor(state.grade, offset).every((item) => iso(item.date) < iso(today()))) {
      offset = 1;
    }
    const weeks = [0, 1, 2].map((value) => '<option value="' + value + '"' + (value === offset ? " selected" : "") + '>' +
      weekRange(value) + '</option>').join("");
    body = '<p>მონიშნე სასურველი დღეები და დააფიქსირე თანხმობა.</p><div class="fields-two">' + gradeField +
      select("სასწავლო კვირა", "week", weeks, "data-request-week") + '</div>' +
      '<fieldset><legend>კვების დღეები</legend><div id="request-days">' +
      requestChoices(state.grade, offset, days) + '</div></fieldset>' +
      '<label class="check"><input type="checkbox" name="consent" required> ვეთანხმები არჩეულ დღეებში სასკოლო კვების მოთხოვნას.</label>';
  } else if (kind === "feedback") {
    if (mealName) {
      body = '<p><strong>' + escapeHtml(mealName) + '</strong></p>' + gradeField +
        '<input type="hidden" name="title" value="' + escapeHtml(mealName) + '">' +
        '<input type="hidden" name="topic" value="' + escapeHtml(data.topics[0]) + '">' +
        '<fieldset><legend>როგორი იყო კერძი?</legend><div class="meal-ratings">' +
        Object.entries(mealRatings).map(([value, label]) => '<label class="check"><input type="radio" name="rating" value="' +
          value + '" required><span>' + label + '</span></label>').join("") + '</div></fieldset>' +
        textarea("კომენტარი (სურვილისამებრ)", false);
    } else {
      body = '<div class="fields-two">' + select("თემა", "topic", options(data.topics, topic)) + gradeField + '</div>' +
        input("სათაური", "title", 75) + textarea("შენი მოსაზრება") + '<p class="form-help">ფორმა სახელსა და საკონტაქტო მონაცემებს არ ითხოვს.</p>';
    }
  } else if (kind === "initiative") {
    body = '<div class="fields-two">' + gradeField + select("მიმართულება", "type", options(data.initiativeTypes)) + '</div>' +
      input("იდეის სათაური", "title", 75) + textarea("როგორ განახორციელებდით ამ იდეას?");
  } else {
    body = '<div class="fields-two">' + optionalGrades + select("ტიპი", "type", options(data.eventTypes)) + '</div>' +
      input("აქტივობის დასახელება", "title", 75) +
      '<div class="fields-two"><label><span>თარიღი</span><input type="date" name="date" min="' + iso(today()) +
      '" value="' + escapeHtml(day) + '" required></label><label><span>დრო</span><input type="time" name="time" required></label></div>' +
      input("ადგილი", "place", 65) + textarea("აღწერა (სურვილისამებრ)", false);
  }
  activeForm = kind;
  modal(mealName ? "კერძის შეფასება" : forms[kind].heading, '<form class="form-grid" id="entry-form">' + body +
    '<p class="form-help">საჩვენებელ ვერსიაში ჩანაწერი ინახება ამ ბრაუზერში.</p><p class="form-status" role="alert" hidden></p>' +
    '<div class="modal-actions"><button class="btn primary" type="submit">' +
    (kind === "request" ? "თანხმობა და შენახვა" : "შენახვა") + '</button></div></form>', mealName ? '[name="rating"]' : 'select, input');
}

function showFormError(formElement, message) {
  const status = formElement.querySelector(".form-status");
  status.textContent = message;
  status.hidden = false;
}

function submit(formElement) {
  const values = new FormData(formElement);
  const field = (name) => String(values.get(name) ?? "").trim();
  const item = { id: id(), grade: Number(field("grade")), created: Date.now() };
  let changes;
  if (activeForm === "request") {
    const days = values.getAll("days");
    if (!days.length) {
      showFormError(formElement, "აირჩიე მინიმუმ ერთი დღე.");
      return;
    }
    changes = { requests: [...state.requests, { ...item, days, cancelled: false, approvalStage: 0 }] };
  } else {
    const title = field("title");
    const body = field("body");
    const rating = Object.hasOwn(mealRatings, field("rating")) ? field("rating") : "";
    if (!title || (activeForm !== "event" && !body && !rating) || (activeForm === "event" && !field("place"))) {
      showFormError(formElement, "გთხოვ, შეავსე სავალდებულო ველები.");
      return;
    }
    if (activeForm === "feedback") {
      changes = { feedback: [...state.feedback, { ...item, title, body, topic: field("topic"), rating }] };
      feedbackFilter = "all";
    } else if (activeForm === "initiative") {
      changes = { initiatives: [...state.initiatives, { ...item, title, body, type: field("type"), icon: "idea", color: "lilac" }] };
      initiativeFilter = "all";
    } else {
      changes = { events: [...state.events, { ...item, title, body, type: field("type"), date: field("date"),
        time: field("time"), place: field("place"), color: "blue" }] };
      eventFilter = "all";
    }
  }
  if (!save(changes)) {
    showFormError(formElement, "შენახვა ვერ მოხერხდა. ბრაუზერის საცავი შესაძლოა მიუწვდომელია.");
    return;
  }
  const kind = activeForm;
  dialog.close();
  const target = { request: "records", feedback: "feedback", initiative: "initiatives", event: "calendar" }[kind];
  if (kind === "request") {
    recordFilter = "request";
    plannedMeals.clear();
  }
  if (kind === "event") {
    calendarDay = field("date");
    calendarMonth = firstOfMonth(fromIso(calendarDay));
  }
  if (route !== target) {
    location.hash = target;
  } else {
    render();
    main.focus({ preventScroll: true });
  }
  notify(forms[kind].success);
}

function requestDetail(value, advancing = false) {
  const item = state.requests.find((entry) => entry.id === value);
  if (!item) return;
  const stage = item.approvalStage ?? 0;
  const canCancel = !item.cancelled && item.days.every((day) => day >= iso(today()));
  const canAdvance = !item.cancelled && stage < approvalSteps.length - 1;
  const timeline = item.cancelled ? '<p>' + pill("გაუქმებულია", true) + '</p>' :
    '<h3 class="approval-title">შეთანხმების ეტაპები</h3><ol class="approval-timeline">' +
    approvalSteps.map((step, index) => '<li' + (index === stage ? ' aria-current="step" tabindex="-1"' : '') +
      (index < stage ? ' class="step-done"' : '') + '><span aria-hidden="true">' + (index < stage ? '✓' : index + 1) +
      '</span>' + step + '</li>').join("") + '</ol><p class="approval-note">საცდელი სტატუსი ინახება ამ ბრაუზერში.</p>';
  const buttons = (canAdvance ? action("შემდეგი საცდელი ეტაპი", "advance-request", value, "primary") : "") +
    (canCancel ? action("მოთხოვნის გაუქმება", "cancel-request", value) : "");
  modal("კვების მოთხოვნა", '<p>' + gradeLabel(item.grade) + '</p>' + detailRows([
    ["არჩეული დღეები", item.days.map((day) => shortDate(fromIso(day))).join(", ")],
    ["ოჯახის თანხმობა", "დაფიქსირდა"]
  ]) + timeline + (buttons ? '<div class="modal-actions">' + buttons + '</div>' : ""),
  advancing ? (canAdvance ? '[data-action="advance-request"]' : '[aria-current="step"]') : undefined);
}

function advanceRequest(value) {
  const item = state.requests.find((entry) => entry.id === value);
  const stage = item?.approvalStage ?? 0;
  if (!item || item.cancelled || stage >= approvalSteps.length - 1) return;
  const requests = state.requests.map((entry) =>
    entry.id === value ? { ...entry, approvalStage: stage + 1 } : entry
  );
  if (!save({ requests })) {
    notify("შენახვა ვერ მოხერხდა.");
    return;
  }
  render();
  restoreFocus = Array.from(main.querySelectorAll('[data-action="request-detail"]')).find((button) => button.dataset.value === value);
  requestDetail(value, true);
  notify(approvalSteps[stage + 1]);
}

function eventDetail(value) {
  const item = matchingEvents().find((event) => event.id === value);
  if (!item) return;
  const joined = state.joined.includes(value);
  modal(escapeHtml(item.title), '<p>' + escapeHtml(item.body || item.type) + '</p>' + detailRows([
    ["თარიღი", shortDate(fromIso(item.date))], ["დრო", item.time], ["ადგილი", item.place], ["კლასი", gradeLabel(item.grade)]
  ]) + (item.date >= iso(today()) ? '<div class="modal-actions">' +
    action(joined ? "მონიშვნის მოხსნა" : "მონაწილეობის მონიშვნა", "join", value, joined ? "" : "primary") + '</div>' : ''));
}

function lessonDetail(value) {
  const lesson = data.lessons.find((item) => item.id === value);
  if (!lesson) return;
  modal(lesson.title, '<p>' + lesson.text + '</p><form id="quiz" class="form-grid" data-lesson="' + lesson.id +
    '"><fieldset><legend>' + lesson.question + '</legend>' + lesson.options.map((option, index) =>
      '<label class="check"><input type="radio" name="answer" value="' + index + '" required> ' + option + '</label>'
    ).join("") + '</fieldset><button class="btn primary" type="submit">პასუხის შემოწმება</button>' +
    '<p class="quiz-result" role="status" hidden></p></form>', 'input');
}

function toggle(key, value) {
  const previous = state[key];
  const next = previous.includes(value) ? previous.filter((item) => item !== value) : [...previous, value];
  if (save({ [key]: next })) return true;
  notify("შენახვა ვერ მოხერხდა.");
  return false;
}

const actions = {
  close: () => dialog.close(),
  form: (value) => form(value),
  meal: (value) => mealDetail(value, week),
  "home-meal": (value) => mealDetail(value, 0),
  "meal-request": (value) => form("request", { day: value, offset: route === "home" ? 0 : week }),
  "meal-feedback": (value) => form("feedback", { mealName: value }),
  "menu-request": () => form("request", { days: [...plannedMeals] }),
  "choose-meal": (value) => {
    if (plannedMeals.has(value)) plannedMeals.delete(value);
    else plannedMeals.add(value);
    render(["choose-meal", value]);
  },
  "feedback-topic": (value) => form("feedback", { topic: value }),
  "request-detail": requestDetail,
  "advance-request": advanceRequest,
  "event-detail": eventDetail,
  lesson: lessonDetail,
  week: (value) => {
    week = Math.max(-1, Math.min(2, week + Number(value)));
    plannedMeals.clear();
    const step = (week === -1 || week === 2) ? String(-Number(value)) : value;
    render(["week", step]);
  },
  "initiative-filter": (value) => { initiativeFilter = value; render(["initiative-filter", value]); },
  "event-filter": (value) => { eventFilter = value; render(["event-filter", value]); },
  "calendar-day": (value) => {
    calendarDay = calendarDay === value ? null : value;
    calendarMonth = firstOfMonth(fromIso(value));
    render(["calendar-day", value]);
  },
  "calendar-month": (value) => {
    calendarMonth = firstOfMonth(calendarMonth, Number(value));
    calendarDay = null;
    render(["calendar-month", value]);
  },
  "calendar-today": () => {
    calendarMonth = firstOfMonth(today());
    calendarDay = iso(today());
    render(["calendar-day", calendarDay]);
  },
  "calendar-clear": () => {
    const previous = calendarDay;
    calendarDay = null;
    render(["calendar-day", previous]);
  },
  "plan-day": (value) => form("event", { day: value }),
  "feedback-filter": (value) => { feedbackFilter = value; render(["feedback-filter", value]); },
  "record-filter": (value) => { recordFilter = value; render(["record-filter", value]); },
  vote: (value) => { if (toggle("votes", value)) render(["vote", value]); },
  join: (value) => {
    if (!toggle("joined", value)) return;
    dialog.close();
    const joined = state.joined.includes(value);
    render(["event-detail", value]);
    if (!main.contains(document.activeElement)) main.focus({ preventScroll: true });
    notify(joined ? "მონაწილეობა მონიშნულია." : "მონაწილეობის მონიშვნა მოიხსნა.");
  },
  "cancel-request": (value) => {
    if (!save({ requests: state.requests.map((item) => item.id === value ? { ...item, cancelled: true } : item) })) {
      notify("შენახვა ვერ მოხერხდა.");
      return;
    }
    dialog.close();
    render(["request-detail", value]);
    notify("მოთხოვნა გაუქმდა.");
  }
};

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button && !button.disabled) actions[button.dataset.action]?.(button.dataset.value);
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "entry-form") {
    event.preventDefault();
    submit(event.target);
  }
  if (event.target.id === "quiz") {
    event.preventDefault();
    const lesson = data.lessons.find((item) => item.id === event.target.dataset.lesson);
    const answer = Number(new FormData(event.target).get("answer"));
    const result = event.target.querySelector(".quiz-result");
    result.textContent = (answer === lesson.answer ? "სწორია! " : "სცადე კიდევ ერთხელ. ") + lesson.why;
    result.hidden = false;
  }
});

dialog.addEventListener("change", (event) => {
  if (event.target.matches("[data-request-grade], [data-request-week]")) {
    const values = new FormData(event.target.form);
    document.getElementById("request-days").innerHTML = requestChoices(
      Number(values.get("grade")), Number(values.get("week")), []
    );
  }
});

dialog.addEventListener("close", () => {
  activeForm = null;
  if (restoreFocus?.isConnected && document.activeElement === document.body) restoreFocus.focus();
  restoreFocus = null;
});

gradeSelect.innerHTML = gradeOptions(state.grade);
gradeSelect.addEventListener("change", () => {
  const grade = Number(gradeSelect.value);
  plannedMeals.clear();
  if (!save({ grade })) {
    state = { ...state, grade };
    notify("კლასი შეიცვალა. ბრაუზერში დამახსოვრება ვერ მოხერხდა.");
  }
  render();
});

function navigate(shouldFocus) {
  const next = location.hash.slice(1);
  if (next === "main") return;
  route = Object.hasOwn(pages, next) ? next : "home";
  if (dialog.open) dialog.close();
  render();
  if (shouldFocus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

window.addEventListener("hashchange", () => navigate(true));
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) {
    const previousGrade = state.grade;
    state = readStorage();
    if (state.grade !== previousGrade) {
      plannedMeals.clear();
    } else {
      for (const date of plannedMeals) {
        if (hasMealRequest(state.grade, date)) plannedMeals.delete(date);
      }
    }
    if (dialog.open) dialog.close();
    render();
  }
});
navigate(false);
if (!main.firstChild) render();
