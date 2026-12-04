/** Fictional, browser-local demonstration state. This is not a payment or authentication backend.
 * Free passenger/contact/support input must stay in the live form; only the samples below persist.
 */
import { cities, sitePath } from './data.js';

const mount = encodeURIComponent(sitePath('/'));
const STORE_KEY = 'tuda-demo-journey-v6:' + mount;
const SESSION_KEY = 'tuda-demo-session-v6:' + mount;
const ACCESS_TTL = 30 * 60 * 1000;
const CHALLENGE_TTL = 5 * 60 * 1000;
const MINUTE = 60000;
const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const freshState = () => ({ version: 6, sequence: 0, orders: {}, keys: {}, challenges: {}, profile: null });
function storageFor(name) {
  try {
    const storage = globalThis[name];
    if (storage?.getItem && storage?.setItem) return storage;
  } catch { /* Private browsing can deny storage access. */ }
  const memory = new Map();
  return { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
}
// Capturing the injected/native stores also makes isolated Node tests possible.
const persistent = storageFor('localStorage');
const session = storageFor('sessionStorage');
let memoryState = freshState();
let memorySession = { access: {}, profileUntil: 0 };
let durableState = true;
let durableSession = true;
function readState() {
  if (!durableState) return clone(memoryState);
  try {
    const stored = JSON.parse(persistent.getItem(STORE_KEY) || 'null');
    if (stored?.version === 6 && stored.orders && stored.keys && stored.challenges) return stored;
  } catch { /* Fall back to this tab's fictional samples. */ }
  return clone(memoryState);
}
function writeState(state) {
  const serialized = JSON.stringify(state);
  try { persistent.setItem(STORE_KEY, serialized); } catch { durableState = false; }
  memoryState = clone(state);
}
function readSession() {
  if (!durableSession) return clone(memorySession);
  try {
    const data = JSON.parse(session.getItem(SESSION_KEY) || 'null');
    if (data?.access) return data;
  } catch { /* Session permissions never enter localStorage. */ }
  return clone(memorySession);
}
function writeSession(data) {
  try { session.setItem(SESSION_KEY, JSON.stringify(data)); } catch { durableSession = false; }
  memorySession = clone(data);
}
function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) result = Math.imul(result ^ character.charCodeAt(0), 16777619);
  return (result >>> 0).toString(36);
}
function findOrder(state, idOrNumber) {
  return state.orders[idOrNumber] || Object.values(state.orders).find(order => order.number === idOrNumber) || null;
}
function requiredOrder(state, id) {
  const order = findOrder(state, id);
  if (!order) throw new Error('Заказ не найден. Проверьте тестовый номер заказа.');
  return order;
}
function ticketFor(order, id) {
  const ticket = order.tickets.find(ticket => ticket.id === id);
  if (!ticket) throw new Error('Билет не найден в этом заказе.');
  return ticket;
}
function refundFor(ticket, id) {
  const refund = ticket.refunds.find(refund => refund.id === id);
  if (!refund) throw new Error('Заявка на возврат не найдена у этого билета.');
  return refund;
}
function step(target, name) {
  target.checks ||= {};
  target.checks[name] = (target.checks[name] || 0) + 1;
  return target.checks[name];
}
export const now = order => Number(order.clock);
export function formatMoney(minor) {
  if (!Number.isSafeInteger(minor)) throw new Error('Сумма должна быть задана целым числом копеек.');
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
}
const samples = [
  { lastName: 'Примеров', firstName: 'Алексей', middleName: 'Тестович', birth: '1990-04-12' },
  { lastName: 'Образцова', firstName: 'Мария', middleName: 'Демовна', birth: '1992-07-18' },
  { lastName: 'Макетов', firstName: 'Иван', middleName: 'Примерович', birth: '1988-10-06' },
  { lastName: 'Сценарьева', firstName: 'Анна', middleName: 'Тестовна', birth: '1995-03-21' },
];
const sampleContact = () => ({ email: 'passenger@example.com', phone: '+7 000 000-00-00', masked: 'p•••@example.com' });
const definitions = [
  ['success', 'Покупка и выдача', ['FE-01', 'FE-02', 'FE-03', 'FE-04', 'FE-06'], 'Оплата подтверждена, отдельный билет и чек доступны. Возврат до поездки по демонстрационной ставке 95%.'],
  ['group-mixed', 'Три пассажира — разные результаты', ['FE-01', 'FE-05', 'FE-07'], 'Первый билет выдан, второй проверяется, третий не выпущен и связан с полным возвратом.'],
  ['payment-declined', 'Платёж отклонён', ['FE-04'], 'Подтверждён отказ. Новая попытка разрешена, пока действует резерв.'],
  ['payment-cancelled', 'Покупатель отменил оплату', ['FE-04'], 'Оплата отменена на тестовом платёжном экране; можно повторить после проверки резерва.'],
  ['payment-unknown', 'Результат оплаты неизвестен', ['FE-04'], 'Проверка возвращает ожидание, временную ошибку и затем подтверждение той же попытки.'],
  ['late-success', 'Поздняя оплата — билет найден', ['FE-04', 'FE-05'], 'После истечения резерва подтверждается исходный платёж, затем проверяется выпуск.'],
  ['late-failure', 'Поздняя оплата — места нет', ['FE-04', 'FE-05', 'FE-08'], 'Исходная оплата подтверждается, выпуск невозможен; оформляется один полный возврат.'],
  ['issue-wait', 'Списание без готового билета', ['FE-05', 'FE-13'], 'Долгое ожидание выпуска, передача менеджеру, затем найденный билет.'],
  ['receipt-error', 'Ошибка отдельного чека', ['FE-06'], 'Билет действует, чек повторно проверяется независимо от билета.'],
  ['delivery-error', 'Ошибка письма с билетом', ['FE-06', 'FE-13'], 'Билет открыт в заказе. Первая повторная отправка снова ошибочна, следующая успешна.'],
  ['refund-changed', 'Расчёт возврата изменился', ['FE-07'], 'Перед первым подтверждением демонстрационная ставка меняется с 95% на 85%; требуется новое согласие.'],
  ['refund-pending', 'Билет аннулирован, деньги проверяются', ['FE-07', 'FE-08'], 'Право проезда прекращено, возврат имеет неизвестный денежный результат.'],
  ['refund-rejected', 'Возврат отклонён, повтор разрешён', ['FE-08'], 'Подтверждён отказ денежной операции. Повтор сохраняет заявку и историю.'],
  ['refund-ledger', 'Несколько денежных операций', ['FE-08'], 'Из 1 500 ₽ возвращено 300 ₽, ещё 200 ₽ проверяются; доступно 1 000 ₽. После отказа доступно 1 200 ₽.'],
  ['cancelled', 'Отмена перевозчиком', ['FE-09'], 'Отмена подтверждена тестовым перевозчиком. Доступен возврат полной неиспользованной стоимости.'],
  ['delay-hour', 'Задержка ровно один час', ['FE-09'], 'Плановое и фактическое отправление отличаются ровно на час. Основание полного возврата проверяется вручную.'],
  ['delay-over-hour', 'Задержка больше часа', ['FE-09'], 'Подтверждённая задержка 61 минута даёт полный возврат по условиям этого сценария.'],
  ['no-seat', 'Пассажиру не предоставлено место', ['FE-09', 'FE-13'], 'Сообщение пассажира требует уточнения и подтверждения перевозчика. До решения билет действует.'],
  ['replacement-cheap', 'Замена 1 500 ₽ → 1 200 ₽', ['FE-10', 'FE-08'], 'После явного согласия проверяется место. Разница 300 ₽ возвращается отдельно с сохранением поездки.'],
  ['replacement-expensive', 'Более дорогая замена', ['FE-10'], 'Новый вариант стоит 1 800 ₽. Доплата покупателя по тестовым условиям равна 0 ₽.'],
  ['replacement-lost', 'Место замены потеряно', ['FE-10', 'FE-13'], 'Предложенное место теряется при подтверждении; случай передаётся менеджеру.'],
  ['replacement-expired', 'Предложение замены истекло', ['FE-10', 'FE-13'], 'Срок ответа закончился без решения пассажира; доступна поддержка и возврат по основанию отмены.'],
  ['interruption', 'Прерывание: 200 из 500 км', ['FE-11'], 'Подтверждена непройденная часть 200 из 500 км. За билет 1 500 ₽ расчёт составляет 600 ₽.'],
  ['interruption-disputed', 'Прерывание требует проверки', ['FE-11', 'FE-13'], 'Расстояние сначала неизвестно. После уточнения перевозчик подтверждает 200 из 500 км и 600 ₽.'],
  ['profile-error', 'Не удалось сохранить данные', ['FE-12'], 'Покупка с добровольным согласием завершилась, билет выдан; сохранение вымышленных данных завершилось ошибкой.'],
  ['reserve-expired', 'Истёк резерв до оплаты', ['FE-02', 'FE-04'], 'Начать новую оплату нельзя. Нужно вернуться к актуальным рейсам.'],
  ['sales-closed', 'Продажи закрыты', ['FE-02', 'FE-04'], 'Продажи закрылись до начала оплаты; данные тестового заказа остаются доступны.'],
  ['refund-85', 'Добровольный возврат: 85%', ['FE-07'], 'До отправления осталось 60 минут. Отдельная демонстрационная ставка возврата — 85%.'],
  ['refund-75', 'Опоздание и возобновление: 75%', ['FE-07'], 'С отправления прошло 30 минут. Доступны демонстрационные 75% и согласование возобновления.'],
  ['tariff-flex', 'Более выгодный тестовый тариф', ['FE-07'], 'Отдельный гибкий тестовый тариф возвращает 100% неиспользованной стоимости.'],
  ['interruption-transfer', 'Прерывание с предложенной пересадкой', ['FE-11', 'FE-10', 'FE-08'], 'После подтверждённой остановки предложена пересадка с проверкой места. Разница 300 ₽ возвращается отдельно, новая поездка остаётся действующей.'],
  ['receipt-wait', 'Билет выдан, чек задерживается', ['FE-06'], 'Билет и код посадки доступны. Первая проверка чека сохраняет ожидание, следующая получает отдельный чек.'],
  ['delivery-wait', 'Билет выдан, письмо задерживается', ['FE-06'], 'Билет открыт в заказе. Почта сначала сохраняет ожидание, затем подтверждает отправку того же билета.'],
  ['cancelled-pending', 'Рейс отменён во время оплаты', ['FE-04', 'FE-09', 'FE-08'], 'Отмена подтверждена, результат оплаты пока неизвестен. Проверяется исходная попытка. После её подтверждения оформляется полный возврат.'],
];
export const scenarioList = definitions.map(([id, title, requirements, description]) => ({ id, title, requirements, description }));
function localTime(date, time, timezone = '+03:00') {
  const offset = /^[+-]\d\d:\d\d$|^Z$/.test(timezone) ? timezone : null;
  if (offset) return Date.parse(`${date}T${time}:00${offset}`);
  // Named zones use the timezone at the passenger's stop, not the browser's zone.
  try {
    const nominal = Date.parse(`${date}T${time}:00Z`);
    let epoch = nominal;
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    for (let index = 0; index < 3; index++) {
      const parts = Object.fromEntries(formatter.formatToParts(epoch).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
      const zoned = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
      epoch += nominal - zoned;
    }
    return epoch;
  } catch { return Date.parse(`${date}T${time}:00+03:00`); }
}
function history(target, order, text) {
  target.history ||= [];
  target.history.push({ at: now(order), text });
}
function createBase({ id, number, trip = {}, count = 1, seats = [], scenarioId = 'success', saveConsent = false }) {
  const value = Number(trip.price ?? 1500);
  const priceMinor = Math.round((value + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(priceMinor) || priceMinor < 1) throw new Error('Для тестового заказа нужна действующая цена рейса.');
  const passengerCount = Number(count);
  if (!Number.isSafeInteger(passengerCount) || passengerCount < 1 || passengerCount > 1000) throw new Error('Укажите целое число пассажиров от 1 до 1000.');
  if (!Number.isSafeInteger(priceMinor * passengerCount)) throw new Error('Итоговая сумма тестового заказа слишком велика.');
  const date = /^\d{4}-\d\d-\d\d$/.test(trip.date || '') ? trip.date : '2026-12-10';
  const departure = /^\d\d:\d\d$/.test(trip.departure || '') ? trip.departure : '12:00';
  const timezone = trip.timezone || '+03:00';
  const departureAt = localTime(date, departure, timezone);
  if (!Number.isFinite(departureAt)) throw new Error('Проверьте дату и время тестового рейса.');
  const clock = departureAt - 3 * 60 * MINUTE;
  const route = trip.route || {};
  const fromName = route.fromName || route.from?.name || cities[route.from]?.name || route.from || 'Москва';
  const toName = route.toName || route.to?.name || cities[route.to]?.name || route.to || 'Тверь';
  const order = {
    id,
    number,
    currency: 'RUB',
    totalMinor: priceMinor * passengerCount,
    contact: sampleContact(),
    scenarioId,
    clock,
    updatedAt: clock,
    reserveUntil: clock + 15 * MINUTE,
    payment: {
      id: null,
      amountMinor: priceMinor * passengerCount,
      status: 'new',
      attempt: 0,
      startedAt: null,
      updatedAt: clock,
      canRetry: true,
    },
    tickets: [],
    requests: [],
    saveConsent: Boolean(saveConsent),
    profileStatus: 'empty',
    history: [],
    quoteRevision: 1,
    refundPolicy: {
      earlyPercent: 95,
      beforePercent: 85,
      latePercent: 75,
      lateMinutes: 180,
      earlyMinutes: 120,
      source: 'Демонстрационные условия выбранного сценария; требуют согласования',
    },
    lastError: null,
  };
  if (trip.refundPolicy) {
    const source = trip.refundPolicy;
    const fields = ['earlyHours', 'earlyPercent', 'latePercent', 'cutoffMinutes'];
    if (!fields.every(key => Number.isFinite(Number(source[key])) && Number(source[key]) >= 0) || Number(source.earlyPercent) > 100 || Number(source.latePercent) > 100) throw new Error('Проверьте демонстрационные условия тарифа перед оформлением.');
    order.sourcePolicy = Object.fromEntries(fields.map(key => [key, Number(source[key])]));
  }
  for (let index = 0; index < passengerCount; index++) {
    const seat = Number.isInteger(Number(seats[index])) && Number(seats[index]) > 0 ? Number(seats[index]) : null;
    const ticket = {
      id: `${id}-t${index + 1}`,
      number: `${number}-${index + 1}`,
      passenger: clone(samples[index % samples.length]),
      priceMinor,
      seat,
      seatMode: trip.seatMap === false || !seat ? 'assigned' : 'selected',
      carrier: typeof trip.carrier === 'string' ? trip.carrier : trip.carrier?.name || 'Демо-перевозчик «Тестовый рейс»',
      issuer: 'Тестовая касса «Приветбилет»',
      route: { fromName: String(fromName), toName: String(toName) },
      departure: {
        date,
        time: departure,
        timezone,
        station: trip.fromStation || 'Тестовый автовокзал отправления',
      },
      arrival: {
        date: trip.arrivalDate || date,
        time: trip.arrival || '17:00',
        timezone: trip.arrivalTimezone || timezone,
        station: trip.toStation || 'Тестовый автовокзал прибытия',
      },
      boardingCode: `DEMO-${number.replace(/[^\dA-Za-z]/g, '')}-${index + 1}`,
      issueStatus: 'waiting',
      travelStatus: 'pending',
      receipt: { status: 'waiting', id: `sale-${id}-${index + 1}` },
      delivery: { status: 'waiting' },
      refunds: [],
      incident: null,
      replacement: null,
      history: [],
    };
    history(ticket, order, 'Создан вымышленный билет. До подтверждения оплаты он не даёт права на посадку.');
    order.tickets.push(ticket);
  }
  history(order, order, 'Создан тестовый заказ без реального списания.');
  return order;
}
function issue(order, ticket) {
  if (ticket.issueStatus === 'issued' || ticket.travelStatus === 'cancelled') return;
  ticket.issueStatus = 'issued';
  ticket.travelStatus = 'active';
  if (ticket.seatMode === 'assigned' && ticket.seat == null) ticket.seat = 10 + order.tickets.indexOf(ticket);
  ticket.receipt.status = order.scenarioId === 'receipt-wait' ? 'waiting' : 'ready';
  ticket.delivery.status = order.scenarioId === 'delivery-wait' ? 'waiting' : 'sent';
  history(ticket, order, 'Выпущен тестовый билет; место подтверждено.');
}
function startAttempt(order) {
  order.payment.attempt += 1;
  order.payment.id = `${order.id}-pay-${order.payment.attempt}`;
  order.payment.status = 'pending';
  order.payment.canRetry = false;
  order.payment.startedAt = now(order);
  order.payment.updatedAt = now(order);
  order.payment.checks = {};
  history(order, order, `Начата тестовая платёжная попытка ${order.payment.attempt}.`);
}
function saveProfile(state, order) {
  if (!order.saveConsent) return;
  order.profileStatus = order.scenarioId === 'profile-error' ? 'error' : 'eligible';
  state.profile = { consent: true, status: order.profileStatus, orderId: order.id, passengers: order.tickets.map(ticket => clone(ticket.passenger)), contacts: sampleContact() };
}
function confirmPayment(state, order) {
  if (order.payment.status === 'confirmed') return;
  order.payment.status = 'confirmed';
  order.payment.updatedAt = now(order);
  order.payment.canRetry = false;
  order.lastError = null;
  history(order, order, 'Тестовая оплата подтверждена. Запущен выпуск отдельных билетов.');
  const delayed = ['group-mixed', 'late-success', 'late-failure', 'issue-wait'].includes(order.scenarioId);
  order.tickets.forEach(ticket => {
    if (ticket.incident?.type === 'cancellation' && ticket.incident.confirmed) {
      ticket.issueStatus = 'failed';
      history(ticket, order, 'Отмена рейса подтверждена. Вместо выпуска оформляется возврат по исходной оплате.');
      newRefund(order, ticket, { reason: 'cancellation', amountMinor: balance(ticket).availableMinor });
    } else if (!delayed) issue(order, ticket);
  });
  saveProfile(state, order);
}
function newRefund(order, ticket, { reason, amountMinor, withholdingMinor = 0, status = 'sent', cancelTravel = true, receivedAt = now(order), canRetry = false }) {
  const number = ticket.refunds.length + 1;
  const refund = { id: `${ticket.id}-refund-${number}`, number: `R-${order.number}-${order.tickets.indexOf(ticket) + 1}-${number}`, ticketId: ticket.id, reason, status, amountMinor, withholdingMinor, receivedAt, updatedAt: now(order), cancelTravel, credited: status === 'confirmed', canRetry, history: [], receipt: { status: status === 'confirmed' ? 'ready' : 'waiting', id: `refund-receipt-${ticket.id}-${number}` }, delivery: { status: status === 'confirmed' ? 'sent' : 'waiting' } };
  history(refund, order, 'Получено требование возврата по тестовой оплате.');
  if (cancelTravel && status !== 'review') { ticket.travelStatus = 'cancelled'; history(refund, order, 'Право проезда аннулировано. Возврат денег учитывается отдельно.'); }
  if (status === 'sent') history(refund, order, 'Возврат отправлен в тестовую Платёжку. Зачисление ещё не подтверждено.');
  if (status === 'confirmed') history(refund, order, 'Тестовая Платёжка подтвердила возврат.');
  ticket.refunds.push(refund);
  history(ticket, order, `Создана заявка ${refund.number}.`);
  return refund;
}
function incident(order, type, confirmed, extra = {}) {
  const departure = order.tickets[0].departure;
  return { type, title: { cancellation: 'Перевозчик отменил рейс', delay: 'Отправление задержано', 'no-seat': 'Сообщено о непредоставлении места', interruption: 'Поездка прервана' }[type], source: confirmed ? 'Подтверждено тестовым перевозчиком' : 'Сообщение пассажира — проверяем', at: now(order), plannedAt: localTime(departure.date, departure.time, departure.timezone), actualAt: null, remainingKm: null, totalKm: null, confirmed, station: 'Тестовая остановка', place: 'Тестовая остановка на маршруте', reason: type === 'interruption' ? 'Тестовая техническая неисправность' : null, ...extra };
}
function makeSupport(order, { ticketId = null, problem = 'other', clientKey = null } = {}) {
  const key = clientKey ? hash(clientKey) : null;
  const allowed = ['payment', 'issue', 'refund', 'cancellation', 'delay', 'no-seat', 'interruption', 'replacement', 'receipt', 'delivery', 'access', 'other'];
  const safeProblem = allowed.includes(problem) ? problem : 'other';
  const existing = key ? order.requests.find(request => request.clientKey === key) : null;
  if (existing) return existing;
  const sequence = order.requests.length + 1;
  const request = { id: `${order.id}-support-${sequence}`, number: `S-${order.number}-${sequence}`, ticketId, problem: safeProblem, message: 'Демонстрационный текст обращения. Свободный ввод остаётся в памяти текущей формы.', status: 'received', at: now(order), history: [], decision: null, clientKey: key };
  history(request, order, 'Принято тестовое обращение. Реальные сообщения не отправляются.');
  order.requests.push(request);
  return request;
}
function autoSupport(order, ticket, problem) {
  return makeSupport(order, { ticketId: ticket.id, problem, clientKey: `auto-${ticket.id}-${problem}` });
}
function seedOrder(state, scenarioId) {
  const index = scenarioList.findIndex(scenario => scenario.id === scenarioId);
  if (index < 0) throw new Error('Такой демонстрационный сценарий не найден.');
  const order = createBase({ id: `demo-${scenarioId}`, number: `ДС-06${String(index + 1).padStart(2, '0')}`, trip: { price: 1500, seatMap: true }, count: scenarioId === 'group-mixed' ? 3 : 1, seats: scenarioId === 'group-mixed' ? [4, 5, 6] : [4], scenarioId, saveConsent: scenarioId === 'profile-error' });
  const unpaid = ['reserve-expired', 'sales-closed'].includes(scenarioId);
  if (!unpaid) {
    startAttempt(order);
    if (['payment-unknown', 'late-success', 'late-failure', 'cancelled-pending'].includes(scenarioId)) {
      if (scenarioId.startsWith('late-')) order.clock = order.reserveUntil + MINUTE;
    } else if (['payment-declined', 'payment-cancelled'].includes(scenarioId)) {
      order.payment.status = scenarioId === 'payment-declined' ? 'declined' : 'cancelled';
      order.payment.canRetry = true;
      history(order, order, order.payment.status === 'declined' ? 'Тестовый платёж отклонён.' : 'Покупатель отменил тестовую оплату.');
    } else confirmPayment(state, order);
  }
  if (scenarioId === 'reserve-expired') order.clock = order.reserveUntil + MINUTE;
  if (scenarioId === 'sales-closed') order.salesClosed = true;
  const ticket = order.tickets[0];
  if (scenarioId === 'group-mixed') {
    issue(order, ticket);
    const third = order.tickets[2];
    third.issueStatus = 'failed';
    newRefund(order, third, { reason: 'issue-failed', amountMinor: third.priceMinor });
  }
  if (scenarioId === 'receipt-error') ticket.receipt.status = 'error';
  if (scenarioId === 'delivery-error') ticket.delivery.status = 'error';
  if (scenarioId === 'refund-pending') newRefund(order, ticket, { reason: 'voluntary', amountMinor: 142500, withholdingMinor: 7500, status: 'unknown' });
  if (scenarioId === 'refund-rejected') newRefund(order, ticket, { reason: 'voluntary', amountMinor: 142500, withholdingMinor: 7500, status: 'rejected', canRetry: true });
  if (scenarioId === 'refund-ledger') {
    newRefund(order, ticket, { reason: 'difference', amountMinor: 30000, status: 'confirmed', cancelTravel: false });
    newRefund(order, ticket, { reason: 'adjustment', amountMinor: 20000, status: 'unknown', cancelTravel: false });
  }
  if (['cancelled', 'cancelled-pending'].includes(scenarioId) || scenarioId.startsWith('replacement-')) ticket.incident = incident(order, 'cancellation', true);
  if (scenarioId.startsWith('delay-')) {
    const actualAt = localTime(ticket.departure.date, ticket.departure.time, ticket.departure.timezone)
      + (scenarioId === 'delay-hour' ? 60 : 61) * MINUTE;
    order.clock = actualAt;
    ticket.incident = incident(order, 'delay', true, { actualAt });
  }
  if (scenarioId === 'no-seat') ticket.incident = incident(order, 'no-seat', false);
  if (scenarioId.startsWith('interruption')) {
    const confirmed = scenarioId !== 'interruption-disputed';
    order.clock = localTime(ticket.departure.date, ticket.departure.time, ticket.departure.timezone) + 120 * MINUTE;
    ticket.incident = incident(order, 'interruption', confirmed, { remainingKm: confirmed ? 200 : null, totalKm: confirmed ? 500 : null, actualAt: now(order) });
  }
  if (scenarioId.startsWith('replacement-') || scenarioId === 'interruption-transfer') {
    const transfer = scenarioId === 'interruption-transfer';
    ticket.replacement = {
      id: `${ticket.id}-replacement`,
      fromName: transfer ? ticket.incident.place : ticket.route.fromName,
      toName: ticket.route.toName,
      date: ticket.departure.date,
      time: transfer ? '14:30' : '13:30',
      station: transfer ? ticket.incident.place : 'Тестовый автовокзал замены',
      carrier: 'Демо-перевозчик «Новый рейс»',
      seat: 8,
      priceMinor: scenarioId === 'replacement-expensive' ? 180000 : 120000,
      extraMinor: 0,
      expiresAt: now(order) + (scenarioId === 'replacement-expired' ? -1 : 30 * MINUTE),
      status: scenarioId === 'replacement-expired' ? 'expired' : 'offered',
      decision: null,
    };
    history(ticket, order, 'Предложен тестовый вариант замены; требуется явное решение пассажира.');
    if (scenarioId === 'replacement-expired') autoSupport(order, ticket, 'replacement');
  }
  if (scenarioId === 'refund-85') order.clock = localTime(ticket.departure.date, ticket.departure.time, ticket.departure.timezone) - 60 * MINUTE;
  if (scenarioId === 'refund-75') order.clock = localTime(ticket.departure.date, ticket.departure.time, ticket.departure.timezone) + 30 * MINUTE;
  if (scenarioId === 'tariff-flex') order.refundPolicy = { ...order.refundPolicy, earlyPercent: 100, beforePercent: 100, latePercent: 100, source: 'Более выгодный гибкий демонстрационный тариф' };
  order.updatedAt = now(order);
  return order;
}
export function createOrder({ trip = {}, count = 1, seats = [], scenarioId = 'success', saveConsent = false, clientKey } = {}) {
  const state = readState();
  const key = clientKey ? hash(clientKey) : null;
  if (key && state.keys[key] && state.orders[state.keys[key]]) {
    const existing = state.orders[state.keys[key]];
    grantAccess(existing.id);
    return clone(existing);
  }
  state.sequence += 1;
  const id = `checkout-${state.sequence}`;
  const order = createBase({ id, number: `ТС-${String(state.sequence).padStart(6, '0')}`, trip, count, seats, scenarioId, saveConsent });
  state.orders[id] = order;
  if (key) state.keys[key] = id;
  writeState(state);
  grantAccess(id);
  return clone(order);
}
export function seedScenario(id, { reset = false } = {}) {
  const state = readState();
  const key = `demo-${id}`;
  if (!reset && state.orders[key]) return clone(state.orders[key]);
  const order = seedOrder(state, id);
  state.orders[key] = order;
  delete state.challenges[key];
  writeState(state);
  logout(key);
  return clone(order);
}
export function listOrders() {
  return Object.values(readState().orders).map(({ id, number }) => ({ id, number }));
}
// The UI checks hasAccess before calling this. All persisted data is explicitly fictional.
export function getOrder(idOrNumber) {
  const order = clone(findOrder(readState(), idOrNumber));
  order?.tickets.forEach(ticket => {
    if (ticket.issuer === 'Тестовая касса «Туда-сюда»') ticket.issuer = 'Тестовая касса «Приветбилет»';
  });
  return order;
}
export function grantAccess(id) {
  const order = requiredOrder(readState(), id);
  const auth = readSession();
  auth.access[order.id] = Date.now() + ACCESS_TTL;
  writeSession(auth);
  return true;
}
export function hasAccess(id) {
  const order = findOrder(readState(), id);
  if (!order) return false;
  const auth = readSession();
  const expiresAt = Number(auth.access[order.id] || 0);
  if (expiresAt > Date.now()) return true;
  if (auth.access[order.id]) { delete auth.access[order.id]; writeSession(auth); }
  return false;
}
export function logout(id) {
  const auth = readSession();
  if (id) {
    const order = findOrder(readState(), id);
    delete auth.access[order?.id || id];
  } else { auth.access = {}; auth.profileUntil = 0; }
  writeSession(auth);
}
export function requestAccess(id, mode = 'success') {
  const state = readState();
  const order = requiredOrder(state, id);
  const expiresAt = Date.now() + CHALLENGE_TTL;
  const status = mode === 'delayed' ? 'delayed' : mode === 'error' ? 'error' : 'sent';
  state.challenges[order.id] = { status, expiresAt: mode === 'expired' ? Date.now() - 1 : expiresAt, used: false };
  writeState(state);
  return { status, maskedContact: order.contact.masked, expiresAt: state.challenges[order.id].expiresAt };
}
export function confirmAccess(id, code) {
  const state = readState();
  const order = findOrder(state, id);
  if (!order) return { ok: false, error: 'missing' };
  const challenge = state.challenges[order.id];
  if (!challenge || challenge.status !== 'sent' || challenge.used) return { ok: false, error: 'missing' };
  if (challenge.expiresAt <= Date.now()) return { ok: false, error: 'expired' };
  if (String(code).trim() !== '123456') return { ok: false, error: 'wrong' };
  challenge.used = true;
  writeState(state);
  grantAccess(order.id);
  return { ok: true };
}
export function balance(ticket) {
  const paidMinor = ticket.paidMinor ?? ticket.priceMinor;
  const returnedMinor = ticket.refunds.filter(refund => refund.status === 'confirmed').reduce((sum, refund) => sum + refund.amountMinor, 0);
  const pendingMinor = ticket.refunds.filter(refund => ['review', 'sent', 'unknown'].includes(refund.status)).reduce((sum, refund) => sum + refund.amountMinor, 0);
  return { paidMinor, returnedMinor, pendingMinor, availableMinor: Math.max(0, paidMinor - returnedMinor - pendingMinor) };
}
export function quoteRefund(order, ticketId, reason = 'voluntary') {
  const ticket = ticketFor(order, ticketId);
  const reasons = ['voluntary', 'late', 'illness', 'cancellation', 'delay', 'no-seat', 'interruption'];
  if (!reasons.includes(reason)) throw new Error('Выберите основание возврата из списка.');
  const receivedAt = now(order);
  const departureAt = localTime(ticket.departure.date, ticket.departure.time, ticket.departure.timezone);
  const minutesUntil = (departureAt - receivedAt) / MINUTE;
  const ledger = balance(ticket);
  const baseMinor = ledger.availableMinor;
  const policy = order.refundPolicy;
  let policyPercent = minutesUntil > policy.earlyMinutes ? policy.earlyPercent : minutesUntil >= 0 ? policy.beforePercent : policy.latePercent;
  let available = order.payment.status === 'confirmed' && ticket.travelStatus === 'active' && baseMinor > 0;
  let manual = false;
  let explanation = `Демонстрационные условия сценария: ${policyPercent}% от доступной стоимости. ${policy.source}.`;
  const event = ticket.incident;
  if (reason === 'voluntary') {
    if (order.sourcePolicy) {
      const source = order.sourcePolicy;
      policyPercent = minutesUntil >= source.earlyHours * 60 ? source.earlyPercent : minutesUntil >= source.cutoffMinutes ? source.latePercent : 0;
      available &&= policyPercent > 0;
      explanation = `Сохранённые демонстрационные условия выбранного тарифа: ${source.earlyPercent}% не позднее чем за ${source.earlyHours} ч, затем ${source.latePercent}% до ${source.cutoffMinutes} мин перед местным отправлением. Текущий расчёт — ${policyPercent}%.`;
      if (!policyPercent) explanation = 'Срок автоматического возврата по сохранённым условиям выбранного тарифа закончился. Обратитесь в тестовую поддержку.';
    } else {
      if (minutesUntil < -policy.lateMinutes) { available = false; explanation = 'Срок автоматического добровольного возврата в этом сценарии закончился. Обратитесь в тестовую поддержку.'; }
      if (order.scenarioId === 'refund-changed' && order.quoteRevision > 1) policyPercent = 85;
    }
  } else if (reason === 'late') {
    policyPercent = policy.latePercent;
    available &&= minutesUntil <= 0 && minutesUntil >= -policy.lateMinutes;
    explanation = `Демонстрационное опоздание: ${policyPercent}% при обращении в пределах ${policy.lateMinutes} минут после местного отправления.`;
  } else if (reason === 'illness') {
    manual = true;
    policyPercent = 100;
    explanation = 'Проверяем подтверждение болезни и время обращения. Билет действует до согласованного решения; итог определяется сценарием.';
  } else if (reason === 'cancellation') {
    manual = !(event?.type === 'cancellation' && event.confirmed);
    policyPercent = 100;
    explanation = manual ? 'Нужно подтвердить отмену у тестового перевозчика. До решения билет действует.' : 'Тестовый перевозчик подтвердил отмену: возврат доступной стоимости без удержания по этому сценарию.';
  } else if (reason === 'delay') {
    const delay = event?.actualAt && event?.plannedAt ? (event.actualAt - event.plannedAt) / MINUTE : null;
    manual = !(event?.type === 'delay' && event.confirmed && delay > 60);
    policyPercent = 100;
    explanation = manual ? `Задержка ${delay ?? 'неизвестно'} мин. Для ровно 60 минут или неподтверждённых обстоятельств этот сценарий требует ручной проверки.` : `Подтверждённая задержка ${delay} мин — более часа. По условиям этого сценария возвращается доступная стоимость.`;
  } else if (reason === 'no-seat') {
    manual = !(event?.type === 'no-seat' && event.confirmed);
    policyPercent = 100;
    explanation = manual ? 'Непредоставление места пока сообщено пассажиром. Сначала проверяем обстоятельства, билет не аннулируем.' : 'Тестовый перевозчик подтвердил непредоставление места: доступная стоимость без удержания.';
  } else if (reason === 'interruption') {
    manual = !(event?.type === 'interruption' && event.confirmed && event.totalKm > 0 && event.remainingKm >= 0);
    policyPercent = manual ? 0 : Math.min(100, event.remainingKm / event.totalKm * 100);
    explanation = manual ? 'Проверяем причину прерывания и расстояние. До решения автоматический итог неизвестен, билет действует.' : `Демонстрационный расчёт: ${formatMoney(ticket.paidMinor ?? ticket.priceMinor)} × ${event.remainingKm} / ${event.totalKm} км непройденной части.`;
  }
  // A manual claim reserves only the amount already calculable; an unknown distance reserves 0.
  const amountMinor = reason === 'interruption' && !manual
    ? Math.min(baseMinor, Math.round((ticket.paidMinor ?? ticket.priceMinor) * event.remainingKm / event.totalKm))
    : Math.min(baseMinor, Math.round(baseMinor * policyPercent / 100));
  const withholdingMinor = Math.max(0, baseMinor - amountMinor);
  if (reason === 'voluntary' && order.scenarioId === 'refund-changed' && order.quoteRevision > 1) explanation = 'Расчёт обновлён: по демонстрационным условиям возвращается 85% доступной стоимости. Требуется новое согласие.';
  if (order.payment.status !== 'confirmed') explanation = 'Сначала нужно получить подтверждённый результат исходной оплаты.';
  if (ticket.travelStatus === 'pending') explanation = 'Билет ещё оформляется. Проверьте выпуск или передайте обращение на ручную проверку.';
  else if (ticket.travelStatus !== 'active') explanation = 'Билет уже аннулирован или заменён. Откройте существующую заявку и историю денег.';
  if (ticket.replacement?.status === 'checking') { available = false; explanation = 'Сначала завершите проверку согласованной замены или обратитесь в поддержку.'; }
  if (['waiting', 'approved'].includes(ticket.revival?.status)) {
    available = false;
    explanation = ticket.revival.status === 'waiting'
      ? 'Уже согласуется возобновление билета. Дождитесь решения; для смены решения на возврат обратитесь в тестовую поддержку.'
      : 'Возобновление билета уже одобрено. Проверьте согласованную доплату и следующий шаг; для возврата после возобновления обратитесь в тестовую поддержку.';
  }
  const fingerprint = [order.quoteRevision, reason, baseMinor, amountMinor, manual, available, policyPercent, Math.floor(receivedAt / (5 * MINUTE))].join('|');
  const version = hash(fingerprint);
  return { id: `quote-${ticket.id}-${reason}`, version, ticketId, reason, receivedAt, baseMinor, withholdingMinor, amountMinor, expiresAt: (Math.floor(receivedAt / (5 * MINUTE)) + 1) * 5 * MINUTE, available, manual, explanation, revivalAvailable: ['late', 'illness'].includes(reason) && (reason !== 'late' || minutesUntil <= 0) && ticket.issueStatus === 'issued' && minutesUntil >= -policy.lateMinutes && ledger.returnedMinor === 0 && ledger.pendingMinor === 0, policyPercent };
}
function resolveCircumstances(order, ticket, refund = null) {
  if (ticket.incident) {
    ticket.incident.confirmed = true;
    ticket.incident.source = 'Решение тестового перевозчика после ручной проверки';
    if (ticket.incident.type === 'interruption') { ticket.incident.remainingKm = 200; ticket.incident.totalKm = 500; }
  }
  if (!refund || refund.status !== 'review') return;
  const available = balance(ticket).availableMinor + refund.amountMinor;
  const desired = refund.reason === 'interruption' ? Math.round((ticket.paidMinor ?? ticket.priceMinor) * 200 / 500) : ticket.paidMinor ?? ticket.priceMinor;
  refund.amountMinor = Math.min(available, desired);
  refund.withholdingMinor = Math.max(0, (ticket.paidMinor ?? ticket.priceMinor) - refund.amountMinor);
  refund.status = 'sent';
  refund.updatedAt = now(order);
  if (refund.cancelTravel) ticket.travelStatus = 'cancelled';
  history(refund, order, 'Обстоятельства подтверждены по сценарию; принято решение и аннулировано право проезда.');
  history(refund, order, 'Согласованная сумма отправлена в тестовую Платёжку. Зачисление ещё не подтверждено.');
}
export function perform(id, action, payload = {}) {
  const state = readState();
  const order = requiredOrder(state, id);
  if (action === 'expire-access') { logout(order.id); return clone(order); }
  if (action === 'request-access-expired') {
    if (state.challenges[order.id]) state.challenges[order.id].expiresAt = Date.now() - 1;
    writeState(state);
    return clone(order);
  }
  if (!hasAccess(order.id)) throw new Error('Подтвердите доступ к тестовому заказу перед выполнением операции.');
  const before = JSON.stringify(order);
  let ticket;
  let refund;
  switch (action) {
    case 'start-payment':
      if (order.payment.status === 'confirmed' || order.payment.status === 'pending') break;
      if (now(order) >= order.reserveUntil) throw new Error('Резерв истёк. Выберите актуальный рейс перед новой оплатой.');
      if (order.salesClosed) throw new Error('Продажи этого рейса закрыты. Выберите актуальный вариант.');
      startAttempt(order);
      order.lastError = null;
      break;
    case 'payment-result': {
      if (order.payment.status !== 'pending' || !order.payment.id) break;
      if (payload.attemptId && payload.attemptId !== order.payment.id) break;
      if (payload.outcome === 'success') confirmPayment(state, order);
      else if (payload.outcome === 'declined' || payload.outcome === 'cancelled') {
        order.payment.status = payload.outcome;
        order.payment.updatedAt = now(order);
        order.payment.canRetry = now(order) < order.reserveUntil && !order.salesClosed;
        history(order, order, payload.outcome === 'declined' ? 'Тестовая Платёжка подтвердила отказ.' : 'Тестовая оплата отменена покупателем.');
      } else if (payload.outcome === 'unknown') {
        if (!order.payment.unknownRecorded) {
          order.payment.unknownRecorded = true;
          history(order, order, 'Ответ тестовой Платёжки не получен. Проверяем исходную попытку; повторное списание недоступно.');
        }
      } else throw new Error('Выберите тестовый результат оплаты.');
      break;
    }
    case 'check-payment':
      if (order.payment.status !== 'pending') break;
      if (step(order.payment, 'status') === 1) {
        order.lastError = null;
        history(order, order, 'Тестовая Платёжка ещё проверяет исходную попытку.');
      } else if (order.payment.checks.status === 2) {
        order.lastError = 'Временная ошибка связи: ответ об оплате не получен. Повторите проверку той же попытки.';
        history(order, order, order.lastError);
      } else confirmPayment(state, order);
      break;
    case 'check-issue':
      ticket = ticketFor(order, payload.ticketId);
      if (order.payment.status !== 'confirmed' || ticket.issueStatus !== 'waiting') break;
      if (step(ticket, 'issue') === 1) history(ticket, order, 'Билет ещё проверяется; подтверждённая оплата сохраняется.');
      else if (ticket.checks.issue === 2) {
        const request = autoSupport(order, ticket, 'issue');
        history(ticket, order, `Долгое ожидание выпуска передано менеджеру, обращение ${request.number}.`);
      } else if (order.scenarioId === 'late-failure') {
        ticket.issueStatus = 'failed';
        history(ticket, order, 'Тестовый перевозчик подтвердил невозможность выпуска.');
        if (!ticket.refunds.some(item => item.reason === 'issue-failed')) newRefund(order, ticket, { reason: 'issue-failed', amountMinor: balance(ticket).availableMinor });
      } else issue(order, ticket);
      break;
    case 'check-receipt': {
      ticket = ticketFor(order, payload.ticketId);
      const target = payload.refundId ? refundFor(ticket, payload.refundId) : ticket;
      if (target.receipt.status === 'ready') break;
      if (payload.refundId ? target.status !== 'confirmed' : ticket.issueStatus !== 'issued') {
        order.lastError = payload.refundId ? 'Чек возврата ожидает подтверждения денежной операции.' : 'Чек продажи ожидает подтверждения выпуска.';
        break;
      }
      const count = step(target, 'receipt');
      if (count < 2) {
        target.receipt.status = order.scenarioId === 'receipt-error' ? 'error' : 'waiting';
        order.lastError = target.receipt.status === 'error' ? 'Касса временно не ответила. Тестовый билет остаётся доступен.' : null;
      } else { target.receipt.status = 'ready'; order.lastError = null; history(target, order, 'Отдельный тестовый чек сформирован.'); }
      break;
    }
    case 'resend': {
      ticket = ticketFor(order, payload.ticketId);
      const target = payload.refundId ? refundFor(ticket, payload.refundId) : ticket;
      if (target.delivery.status === 'sent') break;
      if (payload.refundId ? target.status !== 'confirmed' : ticket.issueStatus !== 'issued') {
        order.lastError = 'Сначала дождитесь результата исходной операции. Повторная доставка не меняет её статус.';
        break;
      }
      const count = step(target, 'delivery');
      if (order.scenarioId === 'delivery-error' && count === 1) {
        target.delivery.status = 'error';
        order.lastError = 'Тестовая почта снова не приняла письмо. Повторите отправку; билет доступен в заказе.';
      } else if (order.scenarioId === 'delivery-wait' && count === 1) {
        target.delivery.status = 'waiting';
        order.lastError = null;
        history(target, order, 'Тестовая почта ещё обрабатывает отправку. Билет доступен в заказе.');
      } else { target.delivery.status = 'sent'; order.lastError = null; history(target, order, 'Демонстрационное письмо отправлено повторно. Реальная почта не используется.'); }
      break;
    }
    case 'refund': {
      ticket = ticketFor(order, payload.ticketId);
      const reason = payload.reason || 'voluntary';
      const existing = ticket.refunds.find(item => item.reason === reason && item.status !== 'rejected');
      if (existing) break;
      if (!payload.agree) throw new Error('Подтвердите согласие с расчётом и условиями возврата.');
      if (order.scenarioId === 'refund-changed' && order.quoteRevision === 1) {
        order.quoteRevision = 2;
        order.updatedAt = now(order);
        history(ticket, order, 'Расчёт возврата обновлён до подтверждения. Билет продолжает действовать.');
        writeState(state);
        throw new Error('Расчёт изменился. Проверьте новую сумму и подтвердите согласие ещё раз.');
      }
      const quote = quoteRefund(order, ticket.id, reason);
      if (payload.quoteId !== quote.id || String(payload.quoteVersion) !== String(quote.version)) throw new Error('Расчёт изменился или срок его действия истёк. Обновите сумму и подтвердите согласие ещё раз.');
      if (!quote.available) throw new Error(quote.explanation || 'Автоматический возврат недоступен. Обратитесь в поддержку.');
      refund = newRefund(order, ticket, { reason, amountMinor: quote.amountMinor, withholdingMinor: quote.withholdingMinor, receivedAt: quote.receivedAt, status: quote.manual ? 'review' : 'sent' });
      if (quote.manual) {
        history(refund, order, 'Проверяем обстоятельства. До подтверждения решения билет остаётся действующим.');
        autoSupport(order, ticket, reason === 'illness' ? 'refund' : reason);
      }
      break;
    }
    case 'check-refund':
      ticket = ticketFor(order, payload.ticketId);
      refund = refundFor(ticket, payload.refundId);
      if (refund.status === 'review') {
        if (step(refund, 'review') === 1) history(refund, order, 'Запрошено уточнение обстоятельств у пассажира и тестового перевозчика. Решение ещё не принято.');
        else resolveCircumstances(order, ticket, refund);
      } else if (refund.status === 'sent') {
        if (step(refund, 'sent') === 1) {
          refund.status = 'unknown';
          refund.updatedAt = now(order);
          history(refund, order, 'Ответ о зачислении ещё не получен. Проверяем исходную денежную операцию.');
        }
      } else if (refund.status === 'unknown') {
        const checks = step(refund, 'unknown');
        const terminal = order.scenarioId === 'refund-pending' ? 3 : 2;
        if (checks < terminal) {
          order.lastError = checks === 1 ? 'Тестовая Платёжка пока не подтвердила возврат. Повторного списания или возврата не создаём.' : 'Временная ошибка связи при проверке исходного возврата.';
          history(refund, order, order.lastError);
        } else {
          refund.status = order.scenarioId === 'refund-ledger' && refund.reason === 'adjustment' ? 'rejected' : 'confirmed';
          refund.credited = refund.status === 'confirmed';
          refund.canRetry = refund.status === 'rejected';
          refund.updatedAt = now(order);
          refund.receipt.status = refund.credited ? 'waiting' : 'waiting';
          order.lastError = null;
          history(refund, order, refund.credited ? 'Тестовая Платёжка подтвердила зачисление возврата.' : 'Тестовая Платёжка подтвердила отказ операции. Сумма освобождена в доступном остатке.');
        }
      }
      break;
    case 'retry-refund':
      ticket = ticketFor(order, payload.ticketId);
      refund = refundFor(ticket, payload.refundId);
      if (refund.status !== 'rejected') break;
      if (['waiting', 'approved'].includes(ticket.revival?.status)) throw new Error('Уже запрошено возобновление билета. Повтор возврата недоступен; для смены решения обратитесь в тестовую поддержку.');
      if (!refund.canRetry) throw new Error('Повтор этой денежной операции пока не разрешён. Обратитесь в поддержку.');
      if (refund.amountMinor > balance(ticket).availableMinor) throw new Error('Доступный остаток изменился. Требуется проверка суммы возврата.');
      refund.status = 'sent';
      refund.canRetry = false;
      refund.credited = false;
      refund.updatedAt = now(order);
      refund.checks = {};
      history(refund, order, 'После подтверждённого отказа разрешена повторная отправка той же заявки.');
      break;
    case 'revive': {
      ticket = ticketFor(order, payload.ticketId);
      if (ticket.revival) break;
      const quote = quoteRefund(order, ticket.id, payload.reason === 'illness' ? 'illness' : 'late');
      if (!quote.revivalAvailable || order.payment.status !== 'confirmed') throw new Error('Возобновление по этому сценарию недоступно. Нужна ручная проверка.');
      ticket.revival = { status: 'waiting', requestedAt: now(order), supplementMinor: 0, history: [] };
      history(ticket.revival, order, 'Отправлен запрос возобновления. Требуется согласование перевозчика.');
      break;
    }
    case 'check-revival':
      ticket = ticketFor(order, payload.ticketId);
      if (!ticket.revival) break;
      if (ticket.refunds.some(item => item.status !== 'rejected')) {
        if (ticket.revival.status !== 'rejected') {
          ticket.revival.status = 'rejected';
          ticket.revival.supplementMinor = 0;
          ticket.revival.supplementExplanation = 'По билету уже оформлен возврат. Возобновление и доплата не подтверждаются. Проверьте исходную заявку; для нового решения обратитесь в тестовую поддержку.';
          history(ticket.revival, order, ticket.revival.supplementExplanation);
        }
        if (ticket.refunds.some(item => item.cancelTravel && ['sent', 'unknown', 'confirmed'].includes(item.status))) ticket.travelStatus = 'cancelled';
        break;
      }
      if (ticket.revival.status !== 'waiting') break;
      if (step(ticket.revival, 'status') === 1) history(ticket.revival, order, 'Тестовый перевозчик ещё проверяет возможность возобновления.');
      else {
        ticket.revival.status = 'approved';
        ticket.revival.supplementMinor = Math.round((ticket.paidMinor ?? ticket.priceMinor) * 0.25);
        ticket.revival.supplementExplanation = 'Демонстрационная доплата согласована: 25% исходной стоимости. Для реального оформления нужен следующий шаг оплаты у перевозчика.';
        ticket.travelStatus = 'active';
        history(ticket.revival, order, 'Возобновление одобрено по тестовому сценарию. Указаны условия возможной доплаты.');
      }
      break;
    case 'replacement-decision':
      ticket = ticketFor(order, payload.ticketId);
      if (!ticket.replacement) throw new Error('Для этого билета нет предложения замены.');
      if (ticket.travelStatus !== 'active' || ticket.refunds.some(item => item.cancelTravel && item.status !== 'rejected')) break;
      if (ticket.replacement.status !== 'offered') break;
      if (now(order) >= ticket.replacement.expiresAt) {
        ticket.replacement.status = 'expired';
        history(ticket, order, 'Срок предложения замены истёк без подтверждения пассажира.');
        autoSupport(order, ticket, 'replacement');
        break;
      }
      if (!['accept', 'decline'].includes(payload.decision)) throw new Error('Явно выберите согласие на замену или отказ.');
      ticket.replacement.decision = payload.decision;
      ticket.replacement.status = payload.decision === 'accept' ? 'checking' : 'declined';
      history(ticket, order, payload.decision === 'accept' ? 'Пассажир согласился на замену. Проверяем место; прежний билет ещё не изменён.' : 'Пассажир отказался от предложенной замены. Доступен расчёт возврата по отмене.');
      break;
    case 'check-replacement': {
      ticket = ticketFor(order, payload.ticketId);
      const replacement = ticket.replacement;
      if (!replacement || !['offered', 'checking'].includes(replacement.status)) break;
      if (ticket.travelStatus !== 'active' || ticket.refunds.some(item => item.cancelTravel && item.status !== 'rejected')) break;
      if (now(order) >= replacement.expiresAt) {
        replacement.status = 'expired';
        history(ticket, order, 'Срок предложения закончился. Место не подтверждено; обращение передано менеджеру.');
        autoSupport(order, ticket, 'replacement');
        break;
      }
      if (replacement.status !== 'checking') break;
      if (step(replacement, 'seat') === 1) { history(ticket, order, 'Тестовый перевозчик ещё проверяет место замены.'); break; }
      if (order.scenarioId === 'replacement-lost') {
        replacement.status = 'lost';
        history(ticket, order, 'Место замены потеряно при подтверждении. Новый билет не выпущен.');
        autoSupport(order, ticket, 'replacement');
        break;
      }
      ticket.original = { number: ticket.number, route: clone(ticket.route), departure: clone(ticket.departure), arrival: clone(ticket.arrival), carrier: ticket.carrier, seat: ticket.seat, priceMinor: ticket.priceMinor, boardingCode: ticket.boardingCode };
      ticket.paidMinor = ticket.paidMinor ?? ticket.priceMinor;
      const difference = Math.max(0, ticket.priceMinor - replacement.priceMinor);
      ticket.number += '-З';
      ticket.route = { fromName: replacement.fromName, toName: replacement.toName };
      ticket.departure = { date: replacement.date, time: replacement.time, timezone: ticket.departure.timezone, station: replacement.station };
      ticket.carrier = replacement.carrier;
      ticket.seat = replacement.seat;
      ticket.priceMinor = replacement.priceMinor;
      ticket.boardingCode += '-R';
      ticket.travelStatus = 'active';
      ticket.issueStatus = 'issued';
      replacement.status = 'accepted';
      history(ticket, order, 'Место замены подтверждено. Доступен обновлённый тестовый билет, доплата покупателя 0 ₽.');
      if (difference > 0 && !ticket.refunds.some(item => item.reason === 'difference')) newRefund(order, ticket, { reason: 'difference', amountMinor: Math.min(difference, balance(ticket).availableMinor), cancelTravel: false });
      break;
    }
    case 'support':
      if (payload.simulateError) throw new Error('Не удалось отправить тестовое обращение. Текст остаётся в форме; повторите отправку.');
      if (payload.ticketId) ticketFor(order, payload.ticketId);
      makeSupport(order, payload);
      break;
    case 'check-support': {
      const request = order.requests.find(item => item.id === payload.requestId);
      if (!request) throw new Error('Тестовое обращение не найдено в этом заказе.');
      if (request.status === 'resolved') break;
      if (request.status === 'received') { request.status = 'needs-info'; history(request, order, 'Для проверки нужны дополнительные сведения от пассажира.'); }
      else if (request.status === 'needs-info') { request.status = 'carrier-review'; history(request, order, 'Уточнение получено в демонстрационном сценарии. Проверяем с перевозчиком.'); }
      else {
        request.status = 'resolved';
        request.decision = 'Тестовый перевозчик подтвердил обстоятельства. Связанные билет и возврат обновлены.';
        history(request, order, request.decision);
        if (request.ticketId) {
          ticket = ticketFor(order, request.ticketId);
          resolveCircumstances(order, ticket);
          ticket.refunds.filter(item => item.status === 'review').forEach(item => resolveCircumstances(order, ticket, item));
          if (request.problem === 'issue' && ticket.issueStatus === 'waiting') {
            if (order.scenarioId === 'late-failure') {
              ticket.issueStatus = 'failed';
              if (!ticket.refunds.some(item => item.reason === 'issue-failed')) newRefund(order, ticket, { reason: 'issue-failed', amountMinor: balance(ticket).availableMinor });
            } else issue(order, ticket);
          }
        }
      }
      break;
    }
    case 'support-reply': {
      const request = order.requests.find(item => item.id === payload.requestId);
      if (!request) throw new Error('Тестовое обращение не найдено в этом заказе.');
      if (!['received', 'needs-info'].includes(request.status)) break;
      request.status = 'carrier-review';
      history(request, order, 'Получено демонстрационное уточнение. Свободный текст не сохраняется. Проверяем с перевозчиком.');
      break;
    }
    case 'advance-clock': {
      const minutes = Number(payload.minutes);
      if (!Number.isFinite(minutes) || minutes < 0 || minutes > 525600) throw new Error('Укажите от 0 до 525600 минут продвижения тестового времени.');
      order.clock += Math.round(minutes * MINUTE);
      order.tickets.forEach(item => {
        if (item.replacement?.status === 'offered' && now(order) >= item.replacement.expiresAt) {
          item.replacement.status = 'expired';
          history(item, order, 'Срок ответа на замену закончился без решения пассажира.');
          autoSupport(order, item, 'replacement');
        }
      });
      if (now(order) >= order.reserveUntil) order.payment.canRetry = false;
      history(order, order, `Тестовое время продвинуто на ${minutes} мин. Время доступа к данным не изменилось.`);
      break;
    }
    default: throw new Error('Неизвестное действие тестового сценария.');
  }
  if (JSON.stringify(order) !== before) {
    order.updatedAt = now(order);
    state.orders[order.id] = order;
    writeState(state);
  }
  return clone(order);
}
function migrateLegacyProfile() {
  const state = readState();
  if (state.profile || state.profileMigrationDone) return;
  let legacy;
  try { legacy = session.getItem(sitePath('tuda-suda-demo-profile')); } catch { return; }
  if (!['eligible', 'active'].includes(legacy)) return;
  state.profile = {
    consent: true,
    status: 'eligible',
    orderId: null,
    passengers: [clone(samples[0])],
    contacts: sampleContact(),
  };
  state.profileMigrationDone = true;
  writeState(state);
  const auth = readSession();
  auth.profileUntil = 0;
  writeSession(auth);
  try { session.removeItem(sitePath('tuda-suda-demo-profile')); } catch { /* The persisted marker prevents a second migration. */ }
}
export function getProfile() {
  migrateLegacyProfile();
  const profile = readState().profile;
  if (!profile?.consent) return { consent: false, status: 'empty', passengers: [], contacts: {} };
  const active = Number(readSession().profileUntil || 0) > Date.now() && profile.status !== 'error';
  return { consent: true, status: profile.status === 'error' ? 'error' : active ? 'active' : 'eligible', passengers: active ? clone(profile.passengers) : [], contacts: active ? clone(profile.contacts) : {} };
}
export function setProfile(action) {
  migrateLegacyProfile();
  const state = readState();
  const auth = readSession();
  if (action === 'confirm') {
    if (!state.profile?.consent || state.profile.status === 'error') throw new Error('Нет сохранённых тестовых данных для подтверждения. Сначала завершите покупку с добровольным согласием.');
    auth.profileUntil = Date.now() + ACCESS_TTL;
  } else if (action === 'logout') auth.profileUntil = 0;
  else if (action === 'delete') {
    const source = state.profile?.orderId;
    state.profile = null;
    state.profileMigrationDone = true;
    if (source && state.orders[source]) { state.orders[source].profileStatus = 'empty'; state.orders[source].saveConsent = false; }
    auth.profileUntil = 0;
    writeState(state);
  } else throw new Error('Неизвестное действие с сохранёнными тестовыми данными.');
  writeSession(auth);
  return getProfile();
}

/** Import a prior prototype's fictional booking once, preserving its public identity and money state. */
export function importLegacyOrder({ trip = {}, booking } = {}) {
  if (!booking?.orderId || !/^[\p{L}\d\s\-‑–—]{1,40}$/u.test(String(booking.orderId))) throw new Error('Для переноса нужен публичный номер прежнего тестового заказа.');
  const state = readState();
  const id = 'legacy-' + hash(booking.orderId);
  if (state.orders[id]) { grantAccess(id); return clone(state.orders[id]); }
  const status = booking.status || 'pending';
  const scenarioId = ['pending', 'processing'].includes(status) ? 'payment-unknown' : status === 'issuing' ? 'issue-wait' : status === 'declined' ? 'payment-declined' : 'success';
  const passengers = Array.isArray(booking.passengers) && booking.passengers.length ? booking.passengers : [{}];
  const order = createBase({ id, number: String(booking.orderId), trip: { ...trip, price: booking.price ?? trip.price }, count: passengers.length, seats: passengers.map(person => person.seat), scenarioId, saveConsent: Boolean(booking.profileOffered) });
  startAttempt(order);
  if (booking.returnStatus || ['issued', 'issuing'].includes(status)) confirmPayment(state, order);
  else if (status === 'declined' || status === 'cancelled') {
    order.payment.status = status;
    order.payment.canRetry = true;
  }
  if (booking.returnStatus) {
    // A legacy quote was for the whole group. Allocate kopecks without dropping a remainder.
    const quoted = booking.refundQuote?.refund;
    const quotedMinor = quoted == null ? order.totalMinor : Math.round(Number(quoted) * 100);
    const totalRefundMinor = Number.isSafeInteger(quotedMinor) ? Math.max(0, Math.min(order.totalMinor, quotedMinor)) : order.totalMinor;
    let allocated = 0;
    order.tickets.forEach((ticket, index) => {
      const amountMinor = index === order.tickets.length - 1 ? totalRefundMinor - allocated : Math.floor(totalRefundMinor * ticket.priceMinor / order.totalMinor);
      allocated += amountMinor;
      newRefund(order, ticket, { reason: 'voluntary', amountMinor, withholdingMinor: ticket.priceMinor - amountMinor, status: booking.returnStatus === 'complete' ? 'confirmed' : 'unknown' });
    });
  }
  history(order, order, 'Восстановлен вымышленный заказ прежней версии. Публичный номер и состояние возврата сохранены.');
  state.orders[id] = order;
  writeState(state);
  grantAccess(id);
  return clone(order);
}
