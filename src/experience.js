import { sitePath } from './data.js';
import { escapeHTML, icon } from './views.js';
import {
  scenarioList, seedScenario, listOrders, getOrder, grantAccess, hasAccess, logout,
  requestAccess, confirmAccess, perform, quoteRefund, balance, getProfile, setProfile,
  now, formatMoney
} from './journey.js';

const paths = { order: '/zakaz/', payment: '/oplata/', ticket: '/bilet/', receipt: '/chek/', refund: '/vozvrat/', support: '/obrashchenie/', profile: '/profil/', scenarios: '/scenarii/' };
const names = { order: 'Мой заказ', payment: 'Оплата', ticket: 'Билет', receipt: 'Кассовый чек', refund: 'Возврат билета', support: 'Обращение в поддержку', profile: 'Данные для следующей покупки', scenarios: 'Демонстрационные сценарии' };
const reasons = { voluntary: 'Отказ от поездки', late: 'Опоздание', illness: 'Болезнь', cancellation: 'Отмена рейса', delay: 'Задержка отправления', 'no-seat': 'Место не предоставлено', interruption: 'Поездка прервана' };
const reasonLabel = value => ({ difference: 'Частичный возврат стоимости', adjustment: 'Уточнение суммы возврата', 'issue-failed': 'Невозможность выпуска билета', ...reasons }[value] || value);
const problems = { payment: 'Результат оплаты', issue: 'Билет не выдан', refund: 'Возврат денег', cancellation: 'Отмена рейса', delay: 'Задержка отправления', 'no-seat': 'Место не предоставлено', interruption: 'Прерывание поездки', replacement: 'Замена рейса', receipt: 'Кассовый чек', delivery: 'Доставка письма', access: 'Доступ к заказу', other: 'Другой вопрос' };
const problemType = value => {
  if (problems[value]) return value;
  const text = String(value).toLowerCase();
  return Object.entries({ payment: 'оплат', refund: 'возврат', replacement: 'замен', cancellation: 'отмен', delay: 'задерж', interruption: 'прер', 'no-seat': 'мест', receipt: 'чек', delivery: 'письм', issue: 'билет', access: 'доступ' }).find(([, term]) => text.includes(term))?.[0] || 'other';
};
const paymentNames = { new: 'Ожидает оплаты', pending: 'Проверяем оплату', confirmed: 'Оплата подтверждена', declined: 'В оплате отказано', cancelled: 'Оплата отменена покупателем' };
const issueNames = { waiting: 'Проверяем билет', issued: 'Билет выдан', failed: 'Возврат оформляется' };
const travelNames = { active: 'Действует для поездки', cancelled: 'Право проезда прекращено', pending: 'Право проезда проверяется', replaced: 'Действует поездка по замене' };
const receiptNames = { waiting: 'Чек формируется', ready: 'Чек готов', error: 'Ошибка формирования чека' };
const deliveryNames = { waiting: 'Письмо ожидает отправки', sent: 'Письмо отправлено', error: 'Письмо не доставлено' };
const refundNames = { review: 'Проверяем обстоятельства', sent: 'Возврат отправлен', unknown: 'Проверяем возврат', confirmed: 'Возврат подтверждён', rejected: 'Возврат отклонён' };
const supportNames = { received: 'Обращение принято', 'needs-info': 'Нужно уточнение пассажира', 'carrier-review': 'Проверяем с перевозчиком', resolved: 'Получено решение' };
const replacementNames = { offered: 'Предложена замена', checking: 'Проверяем место', accepted: 'Замена подтверждена', declined: 'Вы отказались от замены', expired: 'Срок ответа истёк', lost: 'Место на замену потеряно' };
const e = value => escapeHTML(value ?? '');
const money = amount => e(formatMoney(Number(amount) || 0));
const personName = ticket => [ticket.passenger?.lastName, ticket.passenger?.firstName, ticket.passenger?.middleName].filter(Boolean).join(' ');
const stamp = (value, timezone = 'Europe/Moscow') => {
  if (!value) return 'Время не указано';
  let date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const fixedOffset = /^([+-])(\d{2}):?(\d{2})$/.exec(timezone || '');
  if (fixedOffset) {
    const minutes = (Number(fixedOffset[2]) * 60 + Number(fixedOffset[3])) * (fixedOffset[1] === '-' ? -1 : 1);
    date = new Date(date.getTime() + minutes * 60000);
    timezone = 'UTC';
  }
  try { return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(date); }
  catch { return date.toLocaleString('ru-RU'); }
};
const badge = (text, tone = '') => '<span class="ex-badge ' + e(tone) + '">' + e(text) + '</span>';
const button = (label, action, attrs = '', variant = 'secondary') => '<button type="button" class="button ' + variant + '" data-ex-action="' + e(action) + '" ' + attrs + '>' + e(label) + '</button>';
const fieldError = (id, text = '') => '<p class="ex-field-error" id="' + id + '"' + (text ? '' : ' hidden') + '>' + e(text) + '</p>';
const row = (label, value) => '<div><dt>' + e(label) + '</dt><dd>' + value + '</dd></div>';
const notice = (title, body, tone = '') => '<section class="ex-notice ' + e(tone) + '"><h2>' + e(title) + '</h2><p>' + body + '</p></section>';
const historyView = (items = [], title = 'История операции') => items.length ? '<details class="ex-history"><summary>' + e(title) + '</summary><ol>' + items.map(item => '<li><time>' + e(stamp(item.at)) + '</time><span>' + e(item.text || item.title || item.event || 'Статус обновлён') + '</span></li>').join('') + '</ol></details>' : '';
const testQR = () => '<svg class="ex-qr" viewBox="0 0 84 84" role="img" aria-label="Демонстрационный QR-код, недействителен для проверки чека"><rect width="84" height="84" fill="white"/><g fill="currentColor"><path d="M5 5h24v24H5zm4 4v16h16V9zM55 5h24v24H55zm4 4v16h16V9zM5 55h24v24H5zm4 4v16h16V59z" fill-rule="evenodd"/><path d="M13 13h8v8h-8zm50 0h8v8h-8zM13 63h8v8h-8zM35 5h8v8h-8zm0 16h16v8H35zm0 14h8v16h-8zm14 0h16v8H49zm22 0h8v16h-8zM5 35h22v8H5zm8 10h8v5h-8zm16 0h6v20h-6zm14 10h14v8H43zm20-8h8v18h-8zm8 24h8v8h-8zm-28 0h18v8H43zm-8-8h8v8h-8z"/></g></svg>';

export function initExperience({ host, sheet, openDocument }) {
  if (!host) return;
  // The static loading placeholder uses the article layout; the experience owns its wrap.
  host.classList.remove('wrap', 'content-page');
  host.classList.add('experience-host');
  const screen = host.dataset.screen || 'order';
  const params = new URLSearchParams(location.search);
  let orderId = params.get('order') || '';
  let selectedTicket = params.get('ticket') || '';
  let reason = params.get('reason') || 'voluntary';
  if (!reasons[reason]) reason = 'voluntary';
  let quote = null;
  let challenge = null;
  let authMode = 'success';
  let authCode = '';
  let error = '';
  let message = '';
  let busy = false;
  let formAgreement = false;
  let supportDraft = '';
  let supportProblem = problemType(params.get('problem') || 'issue');
  let supportKey = 'support-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  let supportFail = false;
  let supportFailUsed = false;
  let replyDraft = {};
  let accessExpired = params.has('expired');
  let linkState = ['expired', 'invalid'].includes(params.get('link')) ? params.get('link') : '';
  let loadFailed = params.get('load') === 'error';
  let profileMessage = '';
  let activeOrder = null;
  const href = (target, ticketId, extra = {}) => {
    const query = new URLSearchParams();
    if (orderId) query.set('order', orderId);
    if (ticketId) query.set('ticket', ticketId);
    for (const [key, value] of Object.entries(extra || {})) if (value != null) query.set(key, value);
    return sitePath(paths[target]) + (query.size ? '?' + query : '');
  };
  const link = (target, label, ticketId, extra, variant = 'secondary') => '<a class="button ' + variant + '" href="' + e(href(target, ticketId, extra)) + '">' + e(label) + '</a>';
  const supportLink = (ticket, problem) => link('support', 'Связаться по этой операции', ticket?.id, { problem });
  const currentTicket = order => order.tickets.find(ticket => ticket.id === selectedTicket);
  const focusMain = () => {
    const heading = host.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  };
  const updateURL = () => {
    const url = new URL(location.href);
    if (orderId) url.searchParams.set('order', orderId); else url.searchParams.delete('order');
    if (selectedTicket) url.searchParams.set('ticket', selectedTicket); else url.searchParams.delete('ticket');
    if (screen === 'refund') url.searchParams.set('reason', reason);
    history.replaceState(history.state, '', url);
  };
  const resolveOrderId = input => {
    const found = listOrders().find(item => item.id === input || item.number.toLocaleLowerCase() === input.trim().toLocaleLowerCase());
    return found?.id || '';
  };
  // Never read the private order object until session access has been checked.
  const readOrder = () => !loadFailed && orderId && hasAccess(orderId) ? getOrder(orderId) : null;
  const render = ({ focus = false } = {}) => {
    activeOrder = readOrder();
    if (!activeOrder) quote = null;
    const isPublic = ['scenarios', 'profile'].includes(screen);
    const title = !activeOrder && !isPublic ? 'Доступ к заказу' : names[screen] || names.order;
    let content;
    if (screen === 'scenarios') content = scenariosView();
    else if (screen === 'profile') content = profileView();
    else if (loadFailed) content = '<div class="ex-narrow">' + notice('Временно не удалось загрузить заказ', 'Связь с тестовым источником прервана. Повторите загрузку этой страницы; новый заказ и новая оплата не создаются.') + button('Повторить загрузку заказа', 'retry-load', '', 'primary') + '<p class="ex-hint">Резервный тестовый контакт: support@example.invalid.</p></div>';
    else if (!activeOrder) content = accessView();
    else content = ({ order: orderView, payment: paymentView, ticket: ticketView, receipt: receiptView, refund: refundView, support: supportView }[screen] || orderView)(activeOrder);
    host.innerHTML = '<div class="wrap ex-wrap"><header class="ex-page-header"><div><p class="ex-eyebrow">Приветбилет · демонстрационный путь</p><h1>' + e(title) + '</h1></div><a class="text-link" href="' + e(sitePath(paths.scenarios)) + '">' + icon('sliders') + 'Сценарии</a></header>' +
      (activeOrder ? '<nav class="ex-nav" aria-label="Разделы заказа">' + [['order', 'Заказ'], ['payment', 'Оплата'], ['refund', 'Возврат'], ['support', 'Поддержка']].map(([target, label]) => '<a href="' + e(href(target, selectedTicket)) + '"' + (screen === target ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + button('Выйти из заказа', 'logout', '', 'text-link') + '</nav>' : '') +
      '<div class="ex-announcement" role="status" aria-live="polite" aria-atomic="true">' + (message ? '<p class="ex-feedback">' + e(message) + '</p>' : '') + '</div>' +
      (error ? '<p class="ex-error" id="ex-operation-error" role="alert">' + e(error) + '</p>' : '') + content + (activeOrder ? demoPanel(activeOrder) : '') + '</div>';
    if (busy) host.setAttribute('aria-busy', 'true');
    else host.removeAttribute('aria-busy');
    if (focus) focusMain();
  };
  function accessView() {
    return '<div class="ex-narrow">' + notice(linkState === 'expired' ? 'Срок ссылки истёк' : linkState === 'invalid' ? 'Ссылка недействительна' : accessExpired ? 'Сессия завершена' : 'Подтвердите доступ к контакту покупателя', linkState ? 'Содержимое заказа закрыто. Проверьте номер и получите новый демонстрационный код для подтверждения контакта покупателя.' : accessExpired ? 'Персональное содержимое закрыто. Введите номер заказа и получите новый демонстрационный код. Введённые ранее свободные поля потребуется заполнить заново.' : 'Билет, контакты и операции откроются после подтверждения. Номер заказа можно найти в демонстрационном письме.') +
      '<form class="ex-card ex-form" data-ex-form="find" novalidate><div class="ex-field"><label for="ex-order-number">Номер заказа</label><input id="ex-order-number" name="number" autocomplete="off" required value="' + e(orderId ? (listOrders().find(item => item.id === orderId)?.number || orderId) : '') + '" aria-describedby="ex-find-hint ex-find-error"><p class="ex-hint" id="ex-find-hint">Используйте номер созданного тестового заказа.</p>' + fieldError('ex-find-error') + '</div><button class="button primary" type="submit">' + (challenge ? 'Отправить новый код' : 'Найти заказ и получить код') + '</button>' +
      '<details class="ex-demo-controls"><summary>Демонстрация подтверждения</summary><label for="ex-auth-mode">Ответ отправки кода</label><select id="ex-auth-mode" name="authMode"><option value="success"' + (authMode === 'success' ? ' selected' : '') + '>Код отправлен</option><option value="delayed"' + (authMode === 'delayed' ? ' selected' : '') + '>Задержка отправки</option><option value="error"' + (authMode === 'error' ? ' selected' : '') + '>Ошибка отправки</option></select><p class="ex-hint">Для проверки доступен тестовый код <strong>123456</strong>. Он не отправляется реальному человеку.</p></details></form>' +
      (challenge ? '<section class="ex-card"><h2>' + ({ sent: 'Код отправлен', delayed: 'Отправка задерживается', error: 'Не удалось отправить код' }[challenge.status] || 'Проверка доступа') + '</h2><p class="ex-muted">Контакт покупателя: ' + e(challenge.maskedContact) + '</p>' + (challenge.status !== 'error' ? '<form class="ex-form" data-ex-form="confirm" novalidate><div class="ex-field"><label for="ex-access-code">Демонстрационный код</label><input id="ex-access-code" name="code" value="' + e(authCode) + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-describedby="ex-code-hint ex-code-error"><p class="ex-hint" id="ex-code-hint">Введите 123456. Код действует до ' + e(stamp(challenge.expiresAt)) + '.</p>' + fieldError('ex-code-error') + '</div><button class="button primary" type="submit">Подтвердить доступ</button>' + button('Сделать код истёкшим', 'expire-code', '', 'text-link') + '</form>' : '<p>Сохраните номер заказа и повторите отправку.</p>') + '</section>' : '') +
      '<section class="ex-card"><h2>Нужна помощь с доступом?</h2><p>Тестовая резервная почта: <a href="mailto:support@example.invalid">support@example.invalid</a>. Канал показан для демонстрации; реальные обращения не отправляются.</p><a class="text-link" href="' + e(sitePath(paths.scenarios)) + '">Открыть тестовый пример ' + icon('arrow') + '</a></section></div>';
  }
  function orderSummary(order) {
    const issued = order.tickets.filter(ticket => ticket.issueStatus === 'issued').length;
    const waiting = order.tickets.filter(ticket => ticket.issueStatus === 'waiting').length;
    const failed = order.tickets.filter(ticket => ticket.issueStatus === 'failed').length;
    const summary = [issued && 'Выдано: ' + issued, waiting && 'Проверяются: ' + waiting, failed && 'Возврат оформляется: ' + failed].filter(Boolean).join(' · ');
    return '<section class="ex-card ex-order-summary"><div><p class="ex-eyebrow">Заказ ' + e(order.number) + '</p><h2>' + e(order.tickets[0]?.route?.fromName) + ' — ' + e(order.tickets[0]?.route?.toName) + '</h2><p>' + e(summary) + '</p><p class="ex-hint">Обновлено ' + e(stamp(order.updatedAt)) + ' · местное время остановки</p></div><div class="ex-order-total"><span>Итого за ' + order.tickets.length + ' бил.</span><strong>' + money(order.totalMinor) + '</strong>' + badge(paymentNames[order.payment.status], order.payment.status === 'confirmed' ? 'good' : 'wait') + '</div></section>';
  }
  function orderView(order) {
    return orderSummary(order) + paymentNotice(order) + '<div class="ex-columns"><div class="ex-stack"><section aria-labelledby="ex-tickets-heading"><h2 class="ex-section-title" id="ex-tickets-heading">Билеты пассажиров</h2><div class="ex-stack">' + order.tickets.map(ticket => ticketCard(order, ticket)).join('') + '</div></section>' +
      (order.requests.length ? '<section class="ex-card"><h2>Обращения по заказу</h2>' + order.requests.map(request => requestView(order, request, false)).join('') + '</section>' : '') + historyView(order.history, 'История заказа') + '</div><aside class="ex-stack"><section class="ex-card"><h2>Контакты покупателя</h2><dl class="ex-data">' + row('Почта', e(order.contact.email)) + row('Телефон', e(order.contact.phone)) + '</dl><p class="ex-hint">В заказе используются вымышленные данные. Билет доступен здесь независимо от доставки письма.</p></section>' +
      '<section class="ex-card"><h2>Демонстрационное письмо</h2><p>Заказ ' + e(order.number) + '. Билеты, чеки и актуальные операции находятся по защищённой ссылке.</p>' + link('order', 'Открыть заказ из письма') + '<p class="ex-hint">Тестовая поддержка: support@example.invalid</p></section>' + profilePurchase(order) + '</aside></div>';
  }
  function profilePurchase(order) {
    if (!order.saveConsent) return '<section class="ex-card"><h2>Следующая покупка</h2><p>Согласие на сохранение данных не дано. В новом заказе поля заполняются заново.</p><a class="text-link" href="' + e(sitePath('/')) + '">Найти новый рейс</a></section>';
    return '<section class="ex-card"><h2>Данные для следующей покупки</h2><p>' + (order.profileStatus === 'error' || order.scenarioId === 'profile-error' ? 'Не удалось сохранить тестовые данные. Выданные билеты доступны в этом заказе.' : order.payment.status === 'confirmed' ? 'Покупка завершена. Подтвердите доступ к сохранённым вымышленным данным в демопрофиле.' : 'После подтверждённой покупки вы сможете подтвердить доступ к сохранённым примерам.') + '</p><a class="text-link" href="' + e(sitePath(paths.profile)) + '">Открыть демопрофиль</a></section>';
  }
  function paymentNotice(order) {
    if (order.payment.status === 'confirmed') return '';
    return '<section class="ex-notice ' + (order.payment.status === 'pending' ? 'wait' : '') + '"><h2>' + e(paymentNames[order.payment.status]) + '</h2><p>' + (order.payment.status === 'pending' ? 'Уточняем результат исходной попытки. Повторная оплата недоступна, пока результат неизвестен.' : 'Перейдите к оплате, чтобы проверить сумму, резерв и доступное действие.') + '</p><div class="ex-actions">' + link('payment', 'Открыть оплату') + supportLink(null, 'Проверка оплаты') + '</div></section>';
  }
  function localTrip(ticket) {
    const point = (label, value) => '<div class="ex-trip-point"><span>' + label + '</span><strong>' + e(value.time) + '</strong><p>' + e(value.date) + '</p><p>' + e(value.station) + '</p><small>' + e(value.timezone || 'Europe/Moscow') + '</small></div>';
    return '<div class="ex-trip">' + point('Отправление', ticket.departure) + '<span class="ex-trip-arrow" aria-hidden="true">' + icon('arrow') + '</span>' + point('Прибытие', ticket.arrival) + '</div>';
  }
  function ticketCard(order, ticket) {
    const available = ticket.issueStatus === 'issued';
    return '<article class="ex-card ex-ticket-card" id="ticket-' + e(ticket.id) + '"><header class="ex-card-header"><div><p class="ex-eyebrow">Билет ' + e(ticket.number) + '</p><h3>' + e(personName(ticket)) + '</h3></div><strong class="ex-price">' + money(ticket.priceMinor) + '</strong></header><div class="ex-badges">' + badge(issueNames[ticket.issueStatus], available ? 'good' : 'wait') + badge(travelNames[ticket.travelStatus], ticket.travelStatus === 'cancelled' ? 'bad' : '') + '</div>' + localTrip(ticket) +
      '<p>Место: <strong>' + (ticket.seat == null ? 'назначает перевозчик' : e(ticket.seat)) + '</strong></p>' + (ticket.seat == null ? '<p class="ex-hint">Номер появится после назначения перевозчиком. Уточнение доступно в заказе и у представителя на посадке.</p>' : '') +
      '<ul class="ex-independent"><li>' + icon('doc') + e(receiptNames[ticket.receipt.status]) + '</li><li>' + icon('mail') + e(deliveryNames[ticket.delivery.status]) + '</li></ul>' +
      (ticket.issueStatus === 'waiting' ? '<p class="ex-hint">Оплата и выпуск проверяются отдельно. Последнее обновление: ' + e(stamp(order.updatedAt)) + '.</p>' : '') +
      '<div class="ex-actions">' + (available ? link('ticket', 'Открыть билет', ticket.id, null, 'primary') : ticket.issueStatus === 'waiting' && order.payment.status === 'confirmed' ? button('Проверить билет', 'check-issue', 'data-ticket-id="' + e(ticket.id) + '"') : '') + link('receipt', 'Чек', ticket.id) + link('refund', 'Возврат / обращение', ticket.id) + '</div>' +
      (ticket.delivery.status !== 'sent' ? '<div class="ex-actions">' + button('Отправить письмо повторно', 'resend', 'data-ticket-id="' + e(ticket.id) + '"', 'text-link') + '</div>' : '') + incidentView(ticket) + replacementView(ticket) +
      (ticket.refunds.length ? '<div class="ex-mini-refunds">' + ticket.refunds.map(refund => '<p>' + e(refund.number) + ' · ' + e(refundNames[refund.status]) + ' · <strong>' + money(refund.amountMinor) + '</strong></p>').join('') + '</div>' : '') +
      (ticket.issueStatus !== 'issued' ? '<div class="ex-actions">' + supportLink(ticket, 'Билет не выдан') + '</div>' : '') + '</article>';
  }
  function paymentView(order) {
    const status = order.payment.status;
    const expired = now(order) >= order.reserveUntil;
    const gateway = status === 'pending' && params.get('gateway') === '1';
    let body = '';
    if (status === 'new' || status === 'declined' || status === 'cancelled') {
      body = '<p>' + (status === 'new' ? 'Проверьте заказ перед переходом к тестовой Платежке.' : status === 'declined' ? 'Получен подтверждённый отказ. Проверьте резерв перед новой попыткой.' : 'Вы отменили оплату. Проверьте резерв перед новой попыткой.') + '</p>' +
        '<dl class="ex-data">' + row('Сумма', money(order.totalMinor)) + row('Почта', e(order.contact.email)) + row('Телефон', e(order.contact.phone)) + row('Способ оплаты', 'Тестовая банковская карта') + row('Резерв до', e(stamp(order.reserveUntil))) + '</dl>' +
        (expired || order.salesClosed ? notice(expired ? 'Резерв истёк' : 'Продажи закрыты', 'Выберите актуальный рейс. Свободный ввод завершённой сессии потребуется заполнить заново.') + '<a class="button primary" href="' + e(sitePath('/')) + '">Выбрать рейс</a>' : '<form class="ex-form" data-ex-form="pay"><label class="ex-checkbox"><input type="checkbox" name="agree"' + (formAgreement ? ' checked' : '') + ' aria-describedby="ex-pay-agree-error"><span>Согласен с условиями покупки и обработкой данных для выполнения заказа.</span></label>' + fieldError('ex-pay-agree-error') + '<div class="ex-actions">' + button('Прочитать условия', 'purchase-rules', '', 'text-link') + '</div><p class="ex-hint">Добровольное сохранение данных выбрано отдельно при оформлении: ' + (order.saveConsent ? 'да — только вымышленные контакты и разрешённые поля пассажира.' : 'нет.') + '</p><button type="submit" class="button primary">Оплатить ' + money(order.totalMinor) + '</button></form>');
    } else if (status === 'pending') {
      body = '<p>Уточняем результат одной исходной попытки. Повторная оплата закрыта до подтверждённого исхода. Не создавайте новый заказ из-за задержки ответа.</p><dl class="ex-data">' + row('Попытка', e(order.payment.id)) + row('Начата', e(stamp(order.payment.startedAt || order.payment.updatedAt))) + row('Сумма', money(order.payment.amountMinor)) + row('Последнее обновление', e(stamp(order.payment.updatedAt))) + '</dl><div class="ex-actions">' + button('Проверить оплату', 'check-payment', '', 'primary') + supportLink(null, 'Неизвестный результат оплаты') + '</div>' +
        (expired ? '<p class="ex-hint">Резерв закончился во время оплаты. Проверяем исходную попытку, затем выпуск билета или возврат по её результату.</p>' : '') +
        (gateway ? gatewayView(order) : '<details class="ex-demo-controls"><summary>Тестовая оплата: управление результатом</summary>' + gatewayView(order) + '</details>');
    } else body = '<p>Оплата ' + money(order.payment.amountMinor) + ' подтверждена. Выпуск каждого билета проверяется отдельно.</p><div class="ex-actions">' + link('order', 'К билетам заказа', null, null, 'primary') + '</div><div class="ex-stack">' + order.tickets.map(ticket => ticketCard(order, ticket)).join('') + '</div>';
    return orderSummary(order) + '<section class="ex-card ex-narrow"><p class="ex-eyebrow">Платёжная попытка · тестовые данные</p><h2>' + e(paymentNames[status]) + '</h2>' + body + '</section>';
  }
  function gatewayView(order) {
    return '<section class="ex-gateway"><p class="ex-eyebrow">Имитация Платежки · деньги не списываются</p><h2>Тестовая оплата</h2><p>Заказ ' + e(order.number) + '</p><strong class="ex-gateway-total">' + money(order.payment.amountMinor) + '</strong><p class="ex-hint">Выберите ответ тестовой Платежки. Это управление сценарием, отдельное от проверки статуса пассажиром.</p><div class="ex-actions">' + [['success', 'Подтвердить оплату'], ['declined', 'Отказ Платежки'], ['cancelled', 'Отменить оплату'], ['unknown', 'Вернуться без результата']].map(([outcome, label]) => button(label, 'payment-result', 'data-outcome="' + outcome + '"', outcome === 'success' ? 'primary' : 'secondary')).join('') + '</div></section>';
  }
  function ticketSelector(order, purpose) {
    return '<div class="ex-field ex-ticket-select"><label for="ex-ticket-select">' + e(purpose || 'Выберите билет') + '</label><select id="ex-ticket-select"><option value="">Выберите пассажира</option>' + order.tickets.map(ticket => '<option value="' + e(ticket.id) + '"' + (selectedTicket === ticket.id ? ' selected' : '') + '>' + e(personName(ticket)) + ' · ' + e(ticket.number) + '</option>').join('') + '</select></div>';
  }
  function ticketView(order) {
    const ticket = currentTicket(order);
    if (!ticket) return ticketSelector(order) + notice('Выберите билет пассажира', 'Каждый билет имеет собственные номер, место и статус.');
    if (ticket.issueStatus !== 'issued') return ticketSelector(order) + ticketCard(order, ticket);
    return ticketSelector(order) + '<article class="ex-card ex-ticket-document"><div class="ex-document-heading"><div><p class="ex-eyebrow">Демонстрационный билет · для поездки недействителен</p><h2>' + e(ticket.route.fromName) + ' — ' + e(ticket.route.toName) + '</h2></div>' + icon('ticket') + '</div><div class="ex-badges">' + badge(travelNames[ticket.travelStatus], ticket.travelStatus === 'cancelled' ? 'bad' : 'good') + badge(issueNames[ticket.issueStatus], 'good') + '</div><dl class="ex-data">' + row('Заказ', e(order.number)) + row('Номер билета', e(ticket.number)) + row('Пассажир', e(personName(ticket))) + row('Дата рождения', e(ticket.passenger.birth)) + row('Перевозчик', e(ticket.carrier)) + row('Выдавшая сторона', e(ticket.issuer)) + row('Место', ticket.seat == null ? 'Назначает перевозчик; уточните у представителя на посадке' : e(ticket.seat)) + row('Цена билета', money(ticket.priceMinor)) + '</dl>' + localTrip(ticket) +
      '<section class="ex-boarding"><h3>Код посадки</h3><p class="ex-boarding-code">' + e(ticket.boardingCode) + '</p><p class="ex-hint">Тестовый код посадки. Он не является кассовым чеком и не даёт права на реальную поездку.</p></section><div class="ex-actions">' + link('receipt', 'Открыть кассовый чек', ticket.id) + link('refund', 'Возврат по этому билету', ticket.id) + button('Сохранить тестовый билет', 'download-ticket', 'data-ticket-id="' + e(ticket.id) + '"') + '</div><p class="ex-hint">' + e(deliveryNames[ticket.delivery.status]) + '. Билет доступен здесь при задержке письма.</p>' + (ticket.delivery.status !== 'sent' ? button('Отправить письмо повторно', 'resend', 'data-ticket-id="' + e(ticket.id) + '"') : '') + '</article>' + incidentView(ticket) + replacementView(ticket) + historyView(ticket.history, 'История билета') + '<div class="ex-actions">' + link('order', 'Вернуться в заказ') + supportLink(ticket, 'Вопрос по билету') + '</div>';
  }
  function receiptView(order) {
    const ticket = currentTicket(order);
    if (!ticket) return ticketSelector(order, 'Чек какого билета открыть?');
    return ticketSelector(order, 'Чек какого билета открыть?') + receiptCard(order, ticket, null) + ticket.refunds.map(refund => receiptCard(order, ticket, refund)).join('') + '<div class="ex-actions">' + link('ticket', 'Вернуться к билету', ticket.id) + link('order', 'К заказу') + '</div>';
  }
  function receiptCard(order, ticket, refund) {
    const receipt = refund?.receipt || ticket.receipt;
    const delivery = refund?.delivery || ticket.delivery;
    const attrs = 'data-ticket-id="' + e(ticket.id) + '"' + (refund ? ' data-refund-id="' + e(refund.id) + '"' : '');
    return '<section class="ex-card ex-receipt"><p class="ex-eyebrow">Демонстрационный кассовый чек</p><h2>' + (refund ? 'Чек возврата' : 'Чек продажи') + '</h2>' + badge(receiptNames[receipt.status], receipt.status === 'ready' ? 'good' : 'wait') + '<dl class="ex-data">' + row('Заказ / билет', e(order.number) + ' / ' + e(ticket.number)) + row('Операция', refund ? 'Возврат · ' + e(refund.number) : 'Продажа билета') + (!refund && ticket.original ? row('Билет исходной продажи', e(ticket.original.number)) : '') + row('Сумма', money(refund ? refund.amountMinor : (ticket.paidMinor ?? ticket.priceMinor))) + row('Номер чека', receipt.id ? e(receipt.id) : 'Ожидается') + row('Доставка', e(deliveryNames[delivery.status])) + '</dl>' +
      (receipt.status === 'ready' ? '<div class="ex-qr-line">' + testQR() + '<p>Тестовый QR-код.<br>Фискальным документом не является.</p></div>' : '<p>Билет и результат денежной операции доступны независимо от формирования чека.</p><div class="ex-actions">' + button('Проверить чек', 'check-receipt', attrs, 'primary') + supportLink(ticket, 'Чек не сформирован') + '</div>') + '<div class="ex-actions">' + button('Отправить чек повторно', 'resend', attrs) + '</div></section>';
  }
  function incidentView(ticket) {
    const incident = ticket.incident;
    if (!incident) return '';
    return '<section class="ex-incident"><h3>' + e(incident.title || 'Изменение поездки') + '</h3>' + badge(incident.confirmed ? 'Обстоятельства подтверждены' : 'Проверяем обстоятельства', incident.confirmed ? '' : 'wait') + '<dl class="ex-data">' + row('Источник', e(incident.source)) + row('Сообщение получено', e(stamp(incident.at, ticket.departure.timezone))) + (incident.place || incident.station ? row('Место', e(incident.place || incident.station)) : '') + (incident.reason ? row('Причина', e(incident.reason)) : '') + (incident.plannedAt ? row('Отправление по плану', e(stamp(incident.plannedAt, ticket.departure.timezone))) : '') + (incident.actualAt ? row('Фактическое отправление', e(stamp(incident.actualAt, ticket.departure.timezone))) : '') + (incident.totalKm ? row('Непройденный путь', e(incident.remainingKm) + ' из ' + e(incident.totalKm) + ' км') : '') + '</dl>' +
      (incident.type === 'interruption' ? '<p class="ex-hint">При подтверждённом расстоянии расчёт учитывает непройденную часть маршрута. Если расстояние или причина неизвестны, требуется ручная проверка.</p>' : incident.type === 'delay' ? '<p class="ex-hint">Основание зависит от фактического отправления с остановки пассажира: ровно час и более часа рассматриваются отдельно в расчёте сценария.</p>' : '') +
      '<div class="ex-actions">' + link('refund', incident.confirmed ? 'Посмотреть расчёт' : 'Передать обстоятельства на проверку', ticket.id, { reason: incident.type === 'cancelled' || incident.type === 'cancellation' ? 'cancellation' : reasons[incident.type] ? incident.type : 'no-seat' }) + supportLink(ticket, incident.title || 'Изменение поездки') + '</div>' + (incident.type === 'cancellation' || incident.type === 'cancelled' ? '<p class="ex-hint">Демонстрационное письмо об отмене: событие, источник и действия доступны в этом заказе. Тестовая поддержка: support@example.invalid.</p>' : '') + '</section>';
  }
  function replacementView(ticket) {
    const replacement = ticket.replacement;
    if (!replacement) return '';
    const original = ticket.original || ticket;
    const expired = activeOrder && now(activeOrder) >= replacement.expiresAt;
    const offered = replacement.status === 'offered' && !expired;
    return '<section class="ex-replacement"><p class="ex-eyebrow">Предложение перевозчика</p><h3>' + e(replacementNames[replacement.status]) + '</h3><div class="ex-replacement-grid"><div><strong>Исходная поездка</strong><p>' + e(original.route?.fromName || ticket.route.fromName) + ' — ' + e(original.route?.toName || ticket.route.toName) + '</p><p>' + e(original.departure?.date || ticket.departure.date) + ' · ' + e(original.departure?.time || ticket.departure.time) + '</p><p>' + money(original.priceMinor ?? ticket.priceMinor) + '</p></div><div><strong>Предложенная поездка</strong><p>' + e(replacement.fromName) + ' — ' + e(replacement.toName) + '</p><p>' + e(replacement.date) + ' · ' + e(replacement.time) + '</p><p>' + e(replacement.station) + '</p><p>' + e(replacement.carrier) + ' · место ' + e(replacement.seat) + '</p><p>' + money(replacement.priceMinor) + '</p></div></div><p>Доплата: <strong>' + money(replacement.extraMinor) + '</strong>. ' + (replacement.priceMinor < (original.priceMinor ?? ticket.priceMinor) ? 'Разница ' + money((original.priceMinor ?? ticket.priceMinor) - replacement.priceMinor) + ' возвращается отдельной операцией с сохранением поездки.' : 'Условия рабочей модели предусматривают замену без доплаты.') + '</p><p class="ex-hint">Ответ до ' + e(stamp(replacement.expiresAt, ticket.departure.timezone)) + '. Решение принимается только вашим явным выбором.</p><div class="ex-actions">' +
      (offered ? button('Согласиться на замену', 'replacement-accept', 'data-ticket-id="' + e(ticket.id) + '"', 'primary') + button('Отказаться', 'replacement-decline', 'data-ticket-id="' + e(ticket.id) + '"') : replacement.status === 'checking' || replacement.status === 'offered' && expired ? button('Проверить замену', 'check-replacement', 'data-ticket-id="' + e(ticket.id) + '"', 'primary') : '') +
      (replacement.status === 'accepted' ? link('ticket', 'Открыть обновлённый билет', ticket.id) : ['declined', 'expired', 'lost'].includes(replacement.status) ? link('refund', 'Расчёт возврата', ticket.id, { reason: 'cancellation' }) + supportLink(ticket, 'Замена недоступна') : '') + '</div>' + (expired && replacement.status === 'offered' ? '<p class="ex-hint">Время ответа закончилось. Проверка предложения покажет следующий шаг.</p>' : '') + '</section>';
  }
  function refundView(order) {
    const ticket = currentTicket(order);
    const selector = ticketSelector(order, 'Какой билет вернуть или передать на проверку?');
    if (!ticket) return selector + notice('Возврат отдельного билета', 'Выберите пассажира. Просмотр расчёта сохраняет действующее право проезда; заявка создаётся после вашего подтверждения.');
    if (!quote || quote.ticketId !== ticket.id || quote.reason !== reason) quote = quoteRefund(order, ticket.id, reason);
    const funds = balance(ticket);
    const revivalWaiting = ['waiting', 'pending', 'review'].includes(ticket.revival?.status);
    return selector + '<div class="ex-columns"><div class="ex-stack"><section class="ex-card"><p class="ex-eyebrow">Билет ' + e(ticket.number) + '</p><h2>' + e(personName(ticket)) + '</h2><p>' + e(ticket.route.fromName) + ' — ' + e(ticket.route.toName) + '</p><p>' + e(ticket.departure.date) + ' · ' + e(ticket.departure.time) + ' · ' + e(ticket.departure.timezone) + '</p><div class="ex-badges">' + badge(travelNames[ticket.travelStatus], ticket.travelStatus === 'cancelled' ? 'bad' : 'good') + '</div><p>Стоимость: <strong>' + money(ticket.priceMinor) + '</strong></p></section>' +
      '<section class="ex-card"><h2>Основание и расчёт</h2>' + (revivalWaiting ? '<p class="ex-hint">Запрос возобновления рассматривается. Сначала получите решение; новая заявка на возврат временно недоступна.</p>' : '') + '<form class="ex-form" data-ex-form="refund" novalidate><div class="ex-field"><label for="ex-reason">Причина обращения</label><select id="ex-reason" name="reason"' + (revivalWaiting ? ' disabled' : '') + '>' + Object.entries(reasons).map(([value, label]) => '<option value="' + value + '"' + (reason === value ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></div><dl class="ex-data ex-calculation">' + row('База расчёта', money(quote.baseMinor)) + row('Удержание', money(quote.withholdingMinor)) + row(quote.manual ? 'Предварительная сумма' : 'К возврату', '<strong>' + money(quote.amountMinor) + '</strong>') + '</dl><p>' + e(quote.explanation) + '</p><p class="ex-hint">Расчёт № ' + e(quote.version) + ' от ' + e(stamp(quote.receivedAt, ticket.departure.timezone)) + '. Действует до ' + e(stamp(quote.expiresAt, ticket.departure.timezone)) + '. Это параметры тестового сценария.</p><div class="ex-actions">' + button('Прочитать условия возврата', 'refund-rules', '', 'text-link') + '</div>' +
      (quote.available && !revivalWaiting ? '<label class="ex-checkbox"><input type="checkbox" name="agree" aria-describedby="ex-refund-agree-error"><span>' + (quote.manual ? 'Прошу проверить обстоятельства и подтверждаю предварительный расчёт. Право проезда меняется только после решения.' : 'Подтверждаю основание и сумму ' + money(quote.amountMinor) + '. Отказываюсь от поездки по этому билету: после принятия требования право проезда прекращается, а возврат денег проверяется отдельно.') + '</span></label>' + fieldError('ex-refund-agree-error') + '<button class="button primary" type="submit">' + (quote.manual ? 'Передать на проверку' : 'Подтвердить возврат ' + money(quote.amountMinor)) + '</button>' : '<p class="ex-hint">Автоматическая операция недоступна. Обратитесь за ручной проверкой исходной операции.</p>' + supportLink(ticket, 'Недоступен расчёт возврата')) + '</form>' + revivalView(ticket, quote) + '</section>' +
      (ticket.refunds.length ? '<section class="ex-stack" aria-labelledby="ex-refunds-heading"><h2 id="ex-refunds-heading">Заявки и денежные операции</h2>' + ticket.refunds.map(refund => refundViewCard(order, ticket, refund)).join('') + '</section>' : '') + (order.requests.some(request => request.ticketId === ticket.id) ? '<section class="ex-card"><h2>Ручная проверка по билету</h2>' + order.requests.filter(request => request.ticketId === ticket.id).map(request => requestView(order, request, false)).join('') + '</section>' : '') + '</div><aside class="ex-stack"><section class="ex-card"><h2>Баланс билета</h2><dl class="ex-data">' + row('Исходная оплата', money(funds.paidMinor)) + row('Уже возвращено', money(funds.returnedMinor)) + row('В обработке', money(funds.pendingMinor)) + row('Доступный остаток', '<strong>' + money(funds.availableMinor) + '</strong>') + '</dl><p class="ex-hint">Суммы в обработке учитываются отдельно от подтверждённых. Отклонённая операция освобождает остаток после подтверждения отказа.</p></section>' + incidentView(ticket) + '<div class="ex-actions">' + link('order', 'Вернуться в заказ') + '</div></aside></div>';
  }
  function revivalView(ticket, currentQuote) {
    const revival = ticket.revival;
    if (!currentQuote.revivalAvailable && !revival) return '';
    return '<section class="ex-revival"><h3>Возобновление билета</h3><p>' + (!revival ? 'Для этого основания можно запросить возобновление вместо возврата. Доступность поездки и возможную доплату подтвердит перевозчик.' : ['waiting', 'pending', 'review'].includes(revival.status) ? 'Запрос передан на согласование. До решения ориентируйтесь на текущий статус права проезда.' : revival.status === 'approved' || revival.status === 'active' ? 'Возобновление согласовано. Доплата по решению: ' + money(revival.supplementMinor) + '. ' + e(revival.supplementExplanation || 'Уточните следующий шаг оплаты у перевозчика.') + ' Проверьте действующий билет.' : 'Получено решение по возобновлению. ' + e(revival.supplementExplanation || revival.decision || 'Уточните условия у поддержки.')) + '</p><div class="ex-actions">' + (!revival ? button('Запросить возобновление', 'revive', 'data-ticket-id="' + e(ticket.id) + '"') : ['waiting', 'pending', 'review'].includes(revival.status) ? button('Проверить возобновление', 'check-revival', 'data-ticket-id="' + e(ticket.id) + '"') : revival.status === 'rejected' ? supportLink(ticket, 'Возобновление билета отклонено') + link('ticket', 'Текущий статус билета', ticket.id) : link('ticket', 'Открыть билет', ticket.id)) + '</div>' + historyView(revival?.history) + '</section>';
  }
  function refundViewCard(order, ticket, refund) {
    const attrs = 'data-ticket-id="' + e(ticket.id) + '" data-refund-id="' + e(refund.id) + '"';
    return '<article class="ex-card ex-refund-operation"><p class="ex-eyebrow">Заявка ' + e(refund.number) + '</p><h3>' + e(refundNames[refund.status]) + '</h3><p>' + e(reasonLabel(refund.reason)) + ' · билет ' + e(ticket.number) + '</p><p class="ex-price">' + money(refund.amountMinor) + '</p><p>' + (refund.cancelTravel ? 'Операция связана с отказом от поездки. Текущее право проезда: ' + e(travelNames[ticket.travelStatus]) + '.' : 'Частичный возврат стоимости. Действующая поездка сохраняется.') + '</p><p>' + (refund.status === 'confirmed' ? refund.credited ? 'Зачисление подтверждено данными тестовой Платежки.' : 'Возврат подтверждён. Подтверждение зачисления пока не получено.' : refund.status === 'unknown' ? 'Проверяем исходную денежную операцию. Новая попытка пока недоступна.' : refund.status === 'rejected' ? 'Получен подтверждённый отказ денежной операции. Право проезда отображается отдельно.' : refund.status === 'review' ? 'Требование принято; обстоятельства и решение проверяются.' : 'Средства направлены в Платежку. Подтверждение результата ещё ожидается.') + '</p><dl class="ex-data">' + row('Получено', e(stamp(refund.receivedAt))) + row('Обновлено', e(stamp(refund.updatedAt))) + row('Удержание', money(refund.withholdingMinor)) + row('Чек', e(receiptNames[refund.receipt.status])) + row('Письмо', e(deliveryNames[refund.delivery.status])) + '</dl><div class="ex-actions">' + (['review', 'sent', 'unknown'].includes(refund.status) ? button('Проверить возврат', 'check-refund', attrs, 'primary') : refund.status === 'rejected' && refund.canRetry ? button('Повторить отклонённый возврат', 'retry-refund', attrs, 'primary') : '') + link('receipt', 'Чек возврата', ticket.id) + supportLink(ticket, 'Возврат ' + refund.number) + '</div>' + historyView(refund.history) + '</article>';
  }
  function supportView(order) {
    const ticket = currentTicket(order);
    return '<div class="ex-columns"><div class="ex-stack"><section class="ex-card"><h2>Опишите обстоятельства</h2><p>Заказ ' + e(order.number) + (ticket ? ' · билет ' + e(ticket.number) : '') + '. Обращение будет связано с этой операцией.</p><form class="ex-form" data-ex-form="support" novalidate>' + ticketSelector(order, 'Билет, к которому относится вопрос') + '<div class="ex-field"><label for="ex-support-problem">Тип проблемы</label><select id="ex-support-problem" name="problem">' + Object.entries(problems).map(([value, label]) => '<option value="' + value + '"' + (value === supportProblem ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></div><div class="ex-field"><label for="ex-support-message">Что произошло?</label><textarea id="ex-support-message" name="message" rows="5" maxlength="2000" aria-describedby="ex-support-hint ex-support-error">' + e(supportDraft) + '</textarea><p class="ex-hint" id="ex-support-hint">Введите тестовое описание без персональных данных. Свободный текст живёт в памяти формы. В историю сохраняется вымышленный пример сообщения.</p>' + fieldError('ex-support-error') + '</div><button type="submit" class="button primary">' + (supportFailUsed ? 'Повторить отправку' : 'Отправить обращение') + '</button><details class="ex-demo-controls"><summary>Демонстрация ошибки отправки</summary><label class="ex-checkbox"><input id="ex-support-fail" type="checkbox"' + (supportFail ? ' checked' : '') + '><span>Первая отправка возвращает ошибку, повтор сохраняет сообщение</span></label></details></form></section>' + (order.requests.length ? '<section class="ex-stack"><h2>Обращения и решения</h2>' + order.requests.map(request => requestView(order, request, true)).join('') + '</section>' : '') + '</div><aside class="ex-card"><h2>Тестовые каналы</h2><p><a href="mailto:support@example.invalid">support@example.invalid</a></p><p>Для восстановления доступа сохраните номер заказа и обращения. Письмо содержит тот же тестовый контакт.</p><p class="ex-hint">Это демонстрация. Сообщение не отправляется в реальную службу поддержки. Сроки ответа задаются сценарием.</p><div class="ex-actions">' + link('order', 'Вернуться в заказ') + '</div></aside></div>';
  }
  function requestView(order, request, detailed) {
    return '<article class="' + (detailed ? 'ex-card ' : '') + 'ex-request"><p class="ex-eyebrow">Обращение ' + e(request.number) + '</p><h3>' + e(supportNames[request.status]) + '</h3><p>' + e(problems[request.problem] || request.problem) + '</p><p class="ex-hint">Получено ' + e(stamp(request.at)) + ' · заказ ' + e(order.number) + (request.ticketId ? ' · билет ' + e(order.tickets.find(ticket => ticket.id === request.ticketId)?.number || request.ticketId) : '') + '</p>' + (request.decision ? '<p class="ex-decision">' + e(request.decision) + '</p>' : '') +
      (detailed ? '<div class="ex-actions">' + (request.status !== 'resolved' ? button('Проверить обращение', 'check-support', 'data-request-id="' + e(request.id) + '"') : '') + '</div>' + (request.status === 'needs-info' ? '<form class="ex-form" data-ex-form="reply" data-request-id="' + e(request.id) + '" novalidate><div class="ex-field"><label for="reply-' + e(request.id) + '">Уточнение по обращению</label><textarea id="reply-' + e(request.id) + '" name="message" data-reply-id="' + e(request.id) + '" rows="3" maxlength="2000" aria-describedby="reply-error-' + e(request.id) + '">' + e(replyDraft[request.id] || '') + '</textarea>' + fieldError('reply-error-' + e(request.id)) + '</div><button class="button primary" type="submit">Отправить уточнение</button></form>' : '') + historyView(request.history, 'История обращения') : '<a class="text-link" href="' + e(href('support', request.ticketId)) + '">Открыть обращение</a>') + '</article>';
  }
  function profileView() {
    const profile = getProfile();
    const active = profile.status === 'active';
    return '<div class="ex-narrow">' + (profileMessage ? '<p class="ex-feedback" role="status">' + e(profileMessage) + '</p>' : '') + '<section class="ex-card"><p class="ex-eyebrow">Демонстрационный профиль</p><h2>' + (active ? 'Доступ к данным подтверждён' : profile.status === 'eligible' ? 'Подтвердите доступ к сохранённым примерам' : profile.status === 'error' ? 'Данные не удалось сохранить' : 'Сохранённых данных пока нет') + '</h2><p>' + (active ? 'При следующей покупке можно подставить эти вымышленные данные, затем проверить и исправить каждое поле до оплаты.' : profile.status === 'eligible' ? 'Согласие получено при покупке. В прототипе подтверждение открывает только вымышленные контакты и разрешённые поля пассажира.' : profile.status === 'error' ? 'Выданный билет остаётся доступным в защищённом заказе. Для новой покупки введите данные в форму.' : 'Добровольное согласие на сохранение выбирается отдельно до оплаты. Без согласия данные для следующей покупки не сохраняются.') + '</p>' +
      (active ? '<dl class="ex-data">' + Object.entries(profile.contacts || {}).map(([key, value]) => row(key === 'email' ? 'Почта' : key === 'phone' ? 'Телефон' : key, e(value))).join('') + '</dl>' + (profile.passengers || []).map(person => '<p>' + e([person.lastName, person.firstName, person.middleName].filter(Boolean).join(' ')) + (person.birth ? ' · ' + e(person.birth) : '') + '</p>').join('') + '<div class="ex-actions"><a class="button primary" href="' + e(sitePath('/')) + '">Новая покупка с подстановкой</a>' + button('Выйти из профиля', 'profile-logout') + button('Отозвать согласие и удалить данные', 'profile-delete') + '</div>' : profile.status === 'eligible' ? '<div class="ex-actions">' + button('Подтвердить доступ к примерам', 'profile-confirm', '', 'primary') + button('Отозвать согласие и удалить данные', 'profile-delete') + '</div>' : '<a class="button primary" href="' + e(sitePath('/')) + '">Найти рейс</a>') + '</section><section class="ex-card"><h2>Согласие и сессия</h2><p>Сохраняются только вымышленные контакты и разрешённые поля пассажира из сценария. Свободный ввод документов не сохраняется. Выход закрывает подстановку; удаление отзывает согласие и убирает данные для повторной покупки.</p><p>Ранее оформленный заказ открывается по его номеру после собственного подтверждения доступа.</p>' + button('Завершить все демонстрационные сессии', 'all-logout') + '<a class="text-link" href="' + e(sitePath(paths.order)) + '">Найти прежний заказ</a></section></div>';
  }
  function scenariosView() {
    return notice('Управляемая демонстрация', 'Каждый пример создаёт отдельный тестовый заказ. «Открыть пример» явно предоставляет демонстрационный доступ в текущем сеансе. Платежи, чеки, письма и поддержка воспроизводятся без внешних сервисов.') + '<div class="ex-scenarios">' + scenarioList.map(scenario => '<article class="ex-card"><p class="ex-eyebrow">' + e(Array.isArray(scenario.requirements) ? scenario.requirements.join(' · ') : scenario.requirements) + '</p><h2>' + e(scenario.title) + '</h2><p>' + e(scenario.description) + '</p><div class="ex-actions">' + button('Открыть пример', 'open-scenario', 'data-scenario-id="' + e(scenario.id) + '"', 'primary') + button('Сбросить пример', 'reset-scenario', 'data-scenario-id="' + e(scenario.id) + '"') + '</div><a class="text-link" href="' + e(sitePath(paths.order) + '?scenario=' + encodeURIComponent(scenario.id)) + '">Ссылка с подтверждением доступа</a></article>').join('') + '</div>';
  }
  function demoPanel(order) {
    const scenario = scenarioList.find(item => item.id === order.scenarioId);
    return '<details class="ex-demo-panel"><summary>' + icon('sliders') + 'Демонстрационная панель</summary><div class="ex-stack"><p><strong>' + e(scenario?.title || order.scenarioId) + '</strong></p><p>' + e(scenario?.description || 'Состояния сохраняются в браузере.') + '</p><p>Время сценария: <strong>' + e(stamp(now(order), order.tickets[0]?.departure.timezone)) + '</strong></p><p class="ex-hint">Часы управляют резервом и расчётом возврата. Проверка статуса получает следующий ответ сценария и может оставить состояние прежним или вернуть ошибку.</p><div class="ex-actions">' + [1, 5, 30, 60, 120, 1440].map(minutes => button((minutes > 0 ? '+' : '−') + Math.abs(minutes) + ' мин', 'clock', 'data-minutes="' + minutes + '"')).join('') + '</div><div class="ex-actions">' + button('Сбросить текущий сценарий', 'reset-current') + button('Завершить сессию доступа', 'expire-access') + '<a class="button secondary" href="' + e(sitePath(paths.scenarios)) + '">Все сценарии</a></div></div></details>';
  }
  const paintBeforeWork = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  async function run(action, payload = {}, after) {
    if (busy || !hasAccess(orderId)) return;
    busy = true;
    error = '';
    message = 'Запрашиваем состояние операции…';
    host.setAttribute('aria-busy', 'true');
    host.querySelectorAll('button').forEach(control => { control.disabled = true; });
    const live = host.querySelector('.ex-announcement');
    if (live) live.textContent = message;
    await paintBeforeWork();
    try {
      const order = perform(orderId, action, payload);
      error = order.lastError || '';
      message = error ? '' : action === 'support' ? 'Обращение принято. Номер и история доступны ниже.' : action === 'refund' ? 'Заявка зарегистрирована. Право проезда и состояние денег показаны отдельно.' : 'Получено актуальное состояние операции.';
      if (action === 'refund' || action === 'advance-clock') quote = null;
      if (after) after(order);
    } catch (cause) {
      error = cause.message || 'Не удалось получить ответ. Повторите проверку этой операции.';
      message = '';
      if (action === 'refund' || action === 'advance-clock') quote = null;
      if (action === 'support') supportFailUsed = true;
    } finally {
      busy = false;
      render({ focus: true });
      if (error && action === 'refund') {
        const agreement = host.querySelector('[data-ex-form="refund"] [name="agree"]');
        agreement?.setAttribute('aria-describedby', 'ex-refund-agree-error ex-operation-error');
        agreement?.focus();
      } else if (error && action === 'support') {
        const description = host.querySelector('#ex-support-message');
        description?.setAttribute('aria-describedby', 'ex-support-hint ex-support-error ex-operation-error');
        description?.focus();
      }
    }
  }
  function invalidateAccess() {
    logout(orderId);
    accessExpired = true;
    const expiredURL = new URL(location.href); expiredURL.searchParams.set('expired', '1'); history.replaceState(history.state, '', expiredURL);
    activeOrder = null;
    quote = null;
    supportDraft = '';
    replyDraft = {};
    challenge = null;
    authCode = '';
    error = '';
    message = '';
    render({ focus: true });
  }
  const showFieldError = (input, id, text) => {
    const target = host.querySelector('#' + CSS.escape(id));
    if (target) { target.textContent = text; target.hidden = false; }
    input?.setAttribute('aria-invalid', 'true');
    input?.focus();
  };
  host.addEventListener('submit', async event => {
    const form = event.target.closest('[data-ex-form]');
    if (!form) return;
    event.preventDefault();
    if (busy) return;
    const type = form.dataset.exForm;
    const data = new FormData(form);
    if (type === 'find') {
      authMode = data.get('authMode') || 'success';
      const value = String(data.get('number') || '').trim();
      const resolved = resolveOrderId(value);
      if (!resolved) return showFieldError(form.elements.number, 'ex-find-error', 'Заказ не найден или ссылка недействительна. Проверьте номер либо откройте тестовый пример.');
      orderId = resolved;
      updateURL();
      try { challenge = requestAccess(orderId, authMode); error = ''; message = ''; }
      catch (cause) { error = cause.message; }
      render();
      (host.querySelector('#ex-access-code') || host.querySelector('h1'))?.focus();
      return;
    }
    if (type === 'confirm') {
      authCode = String(data.get('code') || '').trim();
      const result = confirmAccess(orderId, authCode);
      if (!result.ok) return showFieldError(form.elements.code, 'ex-code-error', result.error === 'expired' ? 'Код истёк. Получите новый код выше.' : result.error === 'missing' ? 'Сначала запросите новый код.' : 'Неверный код. Для демонстрации введите 123456.');
      challenge = null;
      accessExpired = false;
      linkState = '';
      const confirmedURL = new URL(location.href); confirmedURL.searchParams.delete('link'); confirmedURL.searchParams.delete('expired'); history.replaceState(history.state, '', confirmedURL);
      message = 'Доступ подтверждён для текущей сессии.';
      error = '';
      render({ focus: true });
      return;
    }
    if (!hasAccess(orderId)) return invalidateAccess();
    if (type === 'pay') {
      formAgreement = data.has('agree');
      if (!formAgreement) return showFieldError(form.elements.agree, 'ex-pay-agree-error', 'Подтвердите условия покупки перед оплатой.');
      return run('start-payment', {}, () => { location.href = href('payment', null, { gateway: '1' }); });
    }
    if (type === 'refund') {
      if (!data.has('agree')) return showFieldError(form.elements.agree, 'ex-refund-agree-error', 'Подтвердите основание, сумму и последствия операции.');
      return run('refund', { ticketId: selectedTicket, reason, quoteId: quote?.id, quoteVersion: quote?.version, agree: true });
    }
    if (type === 'support') {
      supportDraft = String(data.get('message') || '');
      supportProblem = problemType(data.get('problem') || 'other');
      if (supportDraft.trim().length < 8) return showFieldError(form.elements.message, 'ex-support-error', 'Опишите обстоятельства: минимум 8 символов.');
      return run('support', { ticketId: selectedTicket || undefined, problem: supportProblem, message: supportDraft, clientKey: supportKey, simulateError: supportFail && !supportFailUsed }, () => { supportDraft = ''; supportFailUsed = false; supportKey = 'support-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); });
    }
    if (type === 'reply') {
      const requestId = form.dataset.requestId;
      const value = String(data.get('message') || '');
      if (value.trim().length < 8) return showFieldError(form.elements.message, 'reply-error-' + requestId, 'Добавьте уточнение: минимум 8 символов.');
      return run('support-reply', { requestId, message: value }, () => { delete replyDraft[requestId]; });
    }
  });
  host.addEventListener('input', event => {
    if (event.target.id === 'ex-support-message') supportDraft = event.target.value;
    else if (event.target.id === 'ex-support-problem') supportProblem = event.target.value;
    else if (event.target.dataset.replyId) replyDraft[event.target.dataset.replyId] = event.target.value;
    else if (event.target.id === 'ex-access-code') authCode = event.target.value;
    if (event.target.getAttribute('aria-invalid') === 'true') event.target.removeAttribute('aria-invalid');
  });
  host.addEventListener('change', event => {
    const control = event.target;
    if (control.id === 'ex-ticket-select') {
      selectedTicket = control.value;
      quote = null;
      updateURL();
      render({ focus: true });
    } else if (control.id === 'ex-reason') {
      reason = control.value;
      quote = null;
      updateURL();
      render();
      host.querySelector('#ex-reason')?.focus();
    } else if (control.id === 'ex-support-fail') supportFail = control.checked;
    else if (control.id === 'ex-auth-mode') authMode = control.value;
    else if (control.name === 'agree' && screen === 'payment') formAgreement = control.checked;
  });
  host.addEventListener('click', async event => {
    const control = event.target.closest('[data-ex-action]');
    if (!control || control.disabled || busy) return;
    const action = control.dataset.exAction;
    const ticketId = control.dataset.ticketId;
    const refundId = control.dataset.refundId;
    const requestId = control.dataset.requestId;
    if (action === 'retry-load') { loadFailed = false; const retryURL = new URL(location.href); retryURL.searchParams.delete('load'); history.replaceState(history.state, '', retryURL); error = ''; message = 'Связь с тестовым источником восстановлена.'; return render({ focus: true }); }
    if (action === 'open-scenario' || action === 'reset-scenario') {
      const order = seedScenario(control.dataset.scenarioId, { reset: action === 'reset-scenario' });
      if (action === 'reset-scenario') { message = 'Пример сброшен к исходным тестовым данным.'; error = ''; render(); return; }
      grantAccess(order.id);
      orderId = order.id;
      location.href = href('order');
      return;
    }
    if (action.startsWith('profile-')) {
      try {
        setProfile(action.replace('profile-', ''));
        profileMessage = action === 'profile-delete' ? 'Согласие отозвано. Данные для повторной покупки удалены.' : action === 'profile-logout' ? 'Вы вышли. Подстановка данных закрыта до нового подтверждения.' : 'Доступ к вымышленным данным подтверждён в этой сессии.';
        error = '';
      } catch (cause) { error = cause.message; }
      return render({ focus: true });
    }
    if (action === 'all-logout') { logout(); setProfile('logout'); profileMessage = 'Демонстрационные сессии завершены. Для заказа и подстановки понадобится новое подтверждение.'; return render({ focus: true }); }
    if (action === 'expire-code') { perform(orderId, 'request-access-expired'); message = 'Срок текущего кода завершён. Новый код можно запросить выше.'; return render(); }
    if (!hasAccess(orderId)) return invalidateAccess();
    if (action === 'logout' || action === 'expire-access') return invalidateAccess();
    if (action === 'reset-current') {
      const order = seedScenario(activeOrder.scenarioId, { reset: true });
      grantAccess(order.id);
      orderId = order.id;
      selectedTicket = '';
      quote = null;
      updateURL();
      message = 'Сценарий сброшен к исходным данным.';
      error = '';
      return render({ focus: true });
    }
    if (action === 'purchase-rules') return openDocument('purchase');
    if (action === 'refund-rules') {
      const ticket = currentTicket(activeOrder);
      const amount = quote || quoteRefund(activeOrder, ticket.id, reason);
      sheet.open('Условия расчёта возврата', '<div class="ex-stack"><p>Тестовый сценарий · билет ' + e(ticket.number) + '</p><p>' + e(amount.explanation) + '</p><dl class="ex-data">' + row('Стоимость', money(ticket.priceMinor)) + row('Удержание', money(amount.withholdingMinor)) + row('К возврату', money(amount.amountMinor)) + '</dl><p>Местное отправление: ' + e(ticket.departure.date) + ' ' + e(ticket.departure.time) + ' · ' + e(ticket.departure.timezone) + '.</p><p>Просмотр условий не аннулирует билет. Заявка создаётся после отдельного подтверждения. Статусы права проезда, возврата денег, чека и письма показываются независимо.</p><p class="ex-hint">Параметры 95%, 85%, 75% и льготного тарифа принадлежат выбранным тестовым сценариям. Окончательные юридические условия подлежат согласованию.</p></div>', '', 'document-sheet');
      return;
    }
    if (action === 'download-ticket') {
      const ticket = activeOrder.tickets.find(item => item.id === ticketId);
      if (!ticket || ticket.issueStatus !== 'issued') return;
      const text = ['ДЕМОНСТРАЦИОННЫЙ БИЛЕТ. ДЛЯ ПОЕЗДКИ НЕДЕЙСТВИТЕЛЕН.', 'Заказ: ' + activeOrder.number, 'Билет: ' + ticket.number, personName(ticket), ticket.route.fromName + ' — ' + ticket.route.toName, ticket.departure.date + ' ' + ticket.departure.time + ' ' + ticket.departure.timezone, ticket.departure.station, 'Место: ' + (ticket.seat ?? 'назначает перевозчик'), 'Перевозчик: ' + ticket.carrier, 'Выдавшая сторона: ' + ticket.issuer, 'Цена: ' + formatMoney(ticket.priceMinor), 'Тестовый код посадки: ' + ticket.boardingCode, travelNames[ticket.travelStatus]].join('\n');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'demo-ticket-' + ticket.id + '.txt'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      message = 'Тестовый билет сохранён в текстовый файл.';
      return render({ focus: true });
    }
    if (action === 'payment-result') return run(action, { outcome: control.dataset.outcome, attemptId: activeOrder.payment.id }, () => { location.href = href('order'); });
    if (action === 'clock') return run('advance-clock', { minutes: Number(control.dataset.minutes) });
    if (action === 'replacement-accept' || action === 'replacement-decline') return run('replacement-decision', { ticketId, decision: action === 'replacement-accept' ? 'accept' : 'decline' });
    return run(action, { ticketId, refundId, requestId, reason });
  });
  if (params.get('scenario') && scenarioList.some(item => item.id === params.get('scenario')) && !orderId) orderId = seedScenario(params.get('scenario')).id;
  if (orderId) {
    const resolved = resolveOrderId(orderId);
    if (resolved) { orderId = resolved; updateURL(); }
  }
  if ((linkState || accessExpired) && orderId) logout(orderId);
  if (orderId && hasAccess(orderId) && !selectedTicket && ['ticket', 'receipt'].includes(screen)) {
    const order = getOrder(orderId);
    if (order?.tickets.length === 1) { selectedTicket = order.tickets[0].id; updateURL(); }
  }
  render();
  // Session expiry uses the real clock. Remove stale personal content without a click.
  const checkSession = () => {
    if (activeOrder && !hasAccess(orderId)) invalidateAccess();
    if (screen === 'profile' && host.querySelector('[data-ex-action="profile-logout"]') && getProfile().status !== 'active') {
      profileMessage = 'Сессия завершена. Данные для подстановки закрыты; подтвердите доступ заново.';
      render({ focus: true });
    }
  };
  let accessTimer = setInterval(checkSession, 1000);
  window.addEventListener('pagehide', () => clearInterval(accessTimer));
  window.addEventListener('pageshow', event => { if (event.persisted) { checkSession(); render(); clearInterval(accessTimer); accessTimer = setInterval(checkSession, 1000); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkSession(); });
  window.addEventListener('storage', () => render());
  return { refresh: render };
}
