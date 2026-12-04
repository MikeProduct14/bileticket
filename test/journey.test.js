import assert from 'node:assert/strict';
import { test } from 'node:test';

let run = 0;
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key), clear: () => values.clear(), values };
};
async function model({ persistent = storage(), session = storage() } = {}) {
  globalThis.localStorage = persistent;
  globalThis.sessionStorage = session;
  const api = await import('../src/journey.js?test=' + ++run);
  return { ...api, persistent, session };
}
function open(m, scenario = 'success') {
  const order = m.seedScenario(scenario, { reset: true });
  m.grantAccess(order.id);
  return m.getOrder(order.id);
}
function sendRefund(m, order, reason = 'voluntary', ticketId = order.tickets[0].id) {
  const quote = m.quoteRefund(order, ticketId, reason);
  return m.perform(order.id, 'refund', { ticketId, reason, quoteId: quote.id, quoteVersion: quote.version, agree: true });
}

test('checkout preserves integer ticket prices, one order per key and fictional data only', async () => {
  const m = await model();
  const input = { trip: { price: 1500.05, date: '2026-12-10', departure: '23:30', arrivalDate: '2026-12-11', arrival: '04:00', timezone: '+03:00', route: { from: 'Москва', to: 'Тверь' } }, count: 2, seats: [4, 5], clientKey: 'checkout-1', passengers: [{ firstName: 'SECRET' }] };
  const order = m.createOrder(input);
  assert.equal(order.totalMinor, 300010);
  assert.equal(order.tickets[0].priceMinor, 150005);
  assert.equal(order.tickets[1].seat, 5);
  assert.equal(order.tickets[0].arrival.date, '2026-12-11');
  assert.equal(order.tickets[0].departure.timezone, '+03:00');
  assert.equal(m.createOrder(input).id, order.id);
  assert.equal(m.hasAccess(order.id), true);
  assert.equal(JSON.stringify([...m.persistent.values]).includes('SECRET'), false);
  assert.match(m.formatMoney(150005), /1.500,05/);
  order.tickets[0].priceMinor = 1;
  assert.equal(m.getOrder(order.id).tickets[0].priceMinor, 150005);
});

test('public order index, new session, challenge errors and reset keep access isolated', async () => {
  const m = await model();
  const order = m.seedScenario('success', { reset: true });
  assert.equal(m.hasAccess(order.id), false);
  assert.deepEqual(Object.keys(m.listOrders()[0]).sort(), ['id', 'number']);
  assert.throws(() => m.perform(order.id, 'start-payment'), /доступ/i);
  assert.equal(m.requestAccess(order.id, 'delayed').status, 'delayed');
  assert.deepEqual(m.confirmAccess(order.id, '123456'), { ok: false, error: 'missing' });
  assert.equal(m.requestAccess(order.id, 'error').status, 'error');
  assert.equal(m.requestAccess(order.id).maskedContact, 'p•••@example.com');
  assert.deepEqual(m.confirmAccess(order.id, '000000'), { ok: false, error: 'wrong' });
  m.perform(order.id, 'request-access-expired');
  assert.deepEqual(m.confirmAccess(order.id, '123456'), { ok: false, error: 'expired' });
  m.requestAccess(order.id);
  assert.deepEqual(m.confirmAccess(order.id, '123456'), { ok: true });
  const reopened = await model({ persistent: m.persistent });
  assert.equal(reopened.hasAccess(order.id), false);
  assert.equal(reopened.seedScenario('success').id, order.id);
  reopened.grantAccess(order.id);
  reopened.seedScenario('success', { reset: true });
  assert.equal(reopened.hasAccess(order.id), false);
});

test('session permissions expire against wall clock independently of the scenario clock', async () => {
  const m = await model();
  const order = open(m);
  m.perform(order.id, 'advance-clock', { minutes: 100000 });
  assert.equal(m.hasAccess(order.id), true);
  const original = Date.now;
  Date.now = () => original() + 2 * 24 * 60 * 60 * 1000;
  try { assert.equal(m.hasAccess(order.id), false); } finally { Date.now = original; }
});

test('payment return replays cannot duplicate an attempt or reverse confirmed payment', async () => {
  const m = await model();
  const order = m.createOrder({ trip: { price: 1500 } });
  const started = m.perform(order.id, 'start-payment');
  const replay = m.perform(order.id, 'start-payment');
  assert.equal(replay.payment.id, started.payment.id);
  assert.equal(replay.payment.attempt, 1);
  const paid = m.perform(order.id, 'payment-result', { outcome: 'success', attemptId: started.payment.id });
  const again = m.perform(order.id, 'payment-result', { outcome: 'declined', attemptId: started.payment.id });
  assert.equal(again.payment.status, 'confirmed');
  assert.equal(again.history.length, paid.history.length);
  assert.equal(again.totalMinor, started.payment.amountMinor);
});

test('unknown payment blocks retry and follows waiting, temporary error, confirmed script', async () => {
  const m = await model();
  let order = open(m, 'payment-unknown');
  const attempt = order.payment.id;
  assert.equal(order.payment.status, 'pending');
  assert.equal(m.perform(order.id, 'start-payment').payment.id, attempt);
  order = m.perform(order.id, 'check-payment');
  assert.equal(order.payment.status, 'pending');
  order = m.perform(order.id, 'check-payment');
  assert.match(order.lastError, /связ|ответ/i);
  order = m.perform(order.id, 'check-payment');
  assert.equal(order.payment.status, 'confirmed');
  assert.equal(order.payment.id, attempt);
});

test('a stale declined attempt cannot settle a newer attempt and expired reserve cannot start one', async () => {
  const m = await model();
  let order = open(m, 'payment-declined');
  const oldId = order.payment.id;
  order = m.perform(order.id, 'start-payment');
  assert.notEqual(order.payment.id, oldId);
  order = m.perform(order.id, 'payment-result', { outcome: 'success', attemptId: oldId });
  assert.equal(order.payment.status, 'pending');
  order = m.perform(order.id, 'payment-result', { outcome: 'success', attemptId: order.payment.id });
  assert.equal(order.payment.status, 'confirmed');
  order = open(m, 'reserve-expired');
  assert.throws(() => m.perform(order.id, 'start-payment'), /резерв/i);
  order = open(m, 'sales-closed');
  assert.throws(() => m.perform(order.id, 'start-payment'), /продаж/i);
});

test('late payment confirms the original attempt after reserve and failed issue opens one full refund', async () => {
  const m = await model();
  let order = open(m, 'late-failure');
  const attempt = order.payment.id;
  order = m.perform(order.id, 'check-payment');
  order = m.perform(order.id, 'check-payment');
  order = m.perform(order.id, 'check-payment');
  assert.equal(order.payment.status, 'confirmed');
  assert.equal(order.payment.id, attempt);
  assert.equal(order.tickets[0].issueStatus, 'waiting');
  for (let i = 0; i < 4; i++) order = m.perform(order.id, 'check-issue', { ticketId: order.tickets[0].id });
  assert.equal(order.tickets[0].issueStatus, 'failed');
  assert.equal(order.tickets[0].refunds.length, 1);
  assert.equal(order.tickets[0].refunds[0].amountMinor, 150000);
});

test('group issue and per-ticket refund preserve the other passengers', async () => {
  const m = await model();
  let order = open(m, 'group-mixed');
  assert.deepEqual(order.tickets.map(t => t.issueStatus), ['issued', 'waiting', 'failed']);
  assert.equal(order.tickets[2].refunds.length, 1);
  const first = structuredClone(order.tickets[0]);
  order = m.perform(order.id, 'check-issue', { ticketId: order.tickets[1].id });
  assert.deepEqual(order.tickets[0], first);
  const fresh = m.createOrder({ trip: { price: 1500 }, count: 2 });
  m.perform(fresh.id, 'start-payment');
  order = m.perform(fresh.id, 'payment-result', { outcome: 'success' });
  order = sendRefund(m, order, 'voluntary', order.tickets[1].id);
  assert.equal(order.tickets[0].travelStatus, 'active');
  assert.equal(order.tickets[1].travelStatus, 'cancelled');
  assert.equal(order.tickets[1].refunds.length, 1);
  order = sendRefund(m, order, 'voluntary', order.tickets[1].id);
  assert.equal(order.tickets[1].refunds.length, 1);
});

test('demo voluntary policies use 95, 85, 75 percent with coherent integer rounding', async () => {
  const m = await model();
  for (const [id, amount] of [['success', 142500], ['refund-85', 127500], ['refund-75', 112500], ['tariff-flex', 150000]]) {
    const order = open(m, id);
    const quote = m.quoteRefund(order, order.tickets[0].id, 'voluntary');
    assert.equal(quote.amountMinor, amount, id);
    assert.equal(quote.amountMinor + quote.withholdingMinor, quote.baseMinor);
    assert.match(quote.explanation, /сценари|тариф/i);
  }
  const fractional = m.createOrder({ trip: { price: 1500.01 } });
  m.perform(fractional.id, 'start-payment');
  const order = m.perform(fractional.id, 'payment-result', { outcome: 'success' });
  const q = m.quoteRefund(order, order.tickets[0].id, 'voluntary');
  assert.equal(q.amountMinor, 142501);
  assert.equal(q.amountMinor + q.withholdingMinor, 150001);
});

test('refund quote expiry and changed calculation require renewed consent without cancelling travel', async () => {
  const m = await model();
  let order = open(m, 'refund-changed');
  const t = order.tickets[0].id;
  const old = m.quoteRefund(order, t, 'voluntary');
  assert.throws(() => m.perform(order.id, 'refund', { ticketId: t, reason: 'voluntary', quoteId: old.id, quoteVersion: old.version, agree: true }), /расчёт измен/i);
  order = m.getOrder(order.id);
  assert.equal(order.tickets[0].travelStatus, 'active');
  const updated = m.quoteRefund(order, t, 'voluntary');
  assert.notEqual(updated.version, old.version);
  assert.notEqual(updated.amountMinor, old.amountMinor);
  assert.throws(() => m.perform(order.id, 'refund', { ticketId: t, reason: 'voluntary', quoteId: updated.id, quoteVersion: updated.version, agree: false }), /соглас/i);
  order = sendRefund(m, order);
  assert.equal(order.tickets[0].refunds.length, 1);
});

test('refund ledger reserves unknown amounts and releases only confirmed rejection', async () => {
  const m = await model();
  let order = open(m, 'refund-ledger');
  let ticket = order.tickets[0];
  assert.deepEqual(m.balance(ticket), { paidMinor: 150000, returnedMinor: 30000, pendingMinor: 20000, availableMinor: 100000 });
  order = m.perform(order.id, 'check-refund', { ticketId: ticket.id, refundId: ticket.refunds[1].id });
  assert.equal(m.balance(order.tickets[0]).availableMinor, 100000);
  order = m.perform(order.id, 'check-refund', { ticketId: ticket.id, refundId: ticket.refunds[1].id });
  assert.deepEqual(m.balance(order.tickets[0]), { paidMinor: 150000, returnedMinor: 30000, pendingMinor: 0, availableMinor: 120000 });
  const reloaded = await model({ persistent: m.persistent, session: m.session });
  assert.equal(reloaded.getOrder(order.id).tickets[0].refunds[1].status, 'rejected');
});

test('manual disputed refunds preserve travel until decision and keep original received time', async () => {
  const m = await model();
  let order = open(m, 'interruption-disputed');
  const q = m.quoteRefund(order, order.tickets[0].id, 'interruption');
  assert.equal(q.manual, true);
  order = sendRefund(m, order, 'interruption');
  const ticketId = order.tickets[0].id;
  const refundId = order.tickets[0].refunds[0].id;
  const receivedAt = order.tickets[0].refunds[0].receivedAt;
  assert.equal(order.tickets[0].travelStatus, 'active');
  order = m.perform(order.id, 'advance-clock', { minutes: 90 });
  order = m.perform(order.id, 'check-refund', { ticketId, refundId });
  assert.equal(order.tickets[0].refunds[0].status, 'review');
  order = m.perform(order.id, 'check-refund', { ticketId, refundId });
  assert.equal(order.tickets[0].refunds[0].amountMinor, 60000);
  assert.equal(order.tickets[0].refunds[0].receivedAt, receivedAt);
  assert.equal(order.tickets[0].travelStatus, 'cancelled');
});

test('interruption is 200 of 500km and delay exactly one hour differs from more than one hour', async () => {
  const m = await model();
  let order = open(m, 'interruption');
  assert.equal(m.quoteRefund(order, order.tickets[0].id, 'interruption').amountMinor, 60000);
  order = open(m, 'delay-hour');
  assert.equal(m.quoteRefund(order, order.tickets[0].id, 'delay').manual, true);
  order = open(m, 'delay-over-hour');
  const quote = m.quoteRefund(order, order.tickets[0].id, 'delay');
  assert.equal(quote.manual, false);
  assert.equal(quote.amountMinor, 150000);
});

test('replacement acceptance checks seats before changing ticket and cheap difference preserves travel', async () => {
  const m = await model();
  let order = open(m, 'replacement-cheap');
  const ticketId = order.tickets[0].id;
  const originalDeparture = structuredClone(order.tickets[0].departure);
  order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'accept' });
  assert.equal(order.tickets[0].replacement.status, 'checking');
  assert.deepEqual(order.tickets[0].departure, originalDeparture);
  order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'decline' });
  assert.equal(order.tickets[0].replacement.decision, 'accept');
  order = m.perform(order.id, 'check-replacement', { ticketId });
  order = m.perform(order.id, 'check-replacement', { ticketId });
  assert.equal(order.tickets[0].replacement.status, 'accepted');
  assert.equal(order.tickets[0].travelStatus, 'active');
  assert.equal(order.tickets[0].refunds.length, 1);
  assert.equal(order.tickets[0].refunds[0].amountMinor, 30000);
  assert.equal(order.tickets[0].refunds[0].cancelTravel, false);
  assert.deepEqual(order.tickets[0].original.departure, originalDeparture);
  assert.equal(m.balance(order.tickets[0]).paidMinor, 150000);
});

test('expensive replacement adds no charge and lost or expired replacement never issues a new ticket', async () => {
  const m = await model();
  for (const [scenario, expected] of [['replacement-expensive', 'accepted'], ['replacement-lost', 'lost'], ['replacement-expired', 'expired']]) {
    let order = open(m, scenario);
    const ticketId = order.tickets[0].id;
    order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'accept' });
    order = m.perform(order.id, 'check-replacement', { ticketId });
    order = m.perform(order.id, 'check-replacement', { ticketId });
    assert.equal(order.tickets[0].replacement.status, expected);
    assert.equal(order.tickets[0].replacement.extraMinor, 0);
    if (expected === 'accepted') assert.equal(order.tickets[0].refunds.length, 0);
    else assert.ok(order.requests.length);
  }
});

test('rejected money operation needs explicit permitted retry and never revives travel', async () => {
  const m = await model();
  let order = open(m, 'refund-rejected');
  const t = order.tickets[0];
  assert.equal(t.travelStatus, 'cancelled');
  assert.equal(t.refunds[0].status, 'rejected');
  const history = t.refunds[0].history.length;
  order = m.perform(order.id, 'retry-refund', { ticketId: t.id, refundId: t.refunds[0].id });
  order = m.perform(order.id, 'retry-refund', { ticketId: t.id, refundId: t.refunds[0].id });
  assert.equal(order.tickets[0].refunds.length, 1);
  assert.equal(order.tickets[0].refunds[0].status, 'sent');
  assert.ok(order.tickets[0].refunds[0].history.length > history);
  assert.equal(order.tickets[0].travelStatus, 'cancelled');
});

test('late or illness revival waits for agreement and exposes supplementary payment', async () => {
  const m = await model();
  let order = open(m, 'refund-75');
  const ticketId = order.tickets[0].id;
  assert.equal(m.quoteRefund(order, ticketId, 'late').revivalAvailable, true);
  order = m.perform(order.id, 'revive', { ticketId });
  assert.equal(order.tickets[0].revival.status, 'waiting');
  order = m.perform(order.id, 'check-revival', { ticketId });
  assert.equal(order.tickets[0].revival.status, 'waiting');
  order = m.perform(order.id, 'check-revival', { ticketId });
  assert.equal(order.tickets[0].revival.status, 'approved');
  assert.equal(order.tickets[0].travelStatus, 'active');
  assert.ok(Number.isInteger(order.tickets[0].revival.supplementMinor));
});

test('receipt and delivery retries are independent and preserve issued boarding data', async () => {
  const m = await model();
  let order = open(m, 'receipt-error');
  const t = order.tickets[0];
  assert.equal(t.issueStatus, 'issued');
  order = m.perform(order.id, 'check-receipt', { ticketId: t.id });
  assert.equal(order.tickets[0].receipt.status, 'error');
  order = m.perform(order.id, 'check-receipt', { ticketId: t.id });
  assert.equal(order.tickets[0].receipt.status, 'ready');
  order = open(m, 'delivery-error');
  const code = order.tickets[0].boardingCode;
  order = m.perform(order.id, 'resend', { ticketId: order.tickets[0].id });
  assert.equal(order.tickets[0].delivery.status, 'error');
  order = m.perform(order.id, 'resend', { ticketId: order.tickets[0].id });
  assert.equal(order.tickets[0].delivery.status, 'sent');
  assert.equal(order.tickets[0].boardingCode, code);
});

test('support failure is atomic, replay is one request and free text never persists', async () => {
  const m = await model();
  let order = open(m, 'no-seat');
  const ticketId = order.tickets[0].id;
  assert.throws(() => m.perform(order.id, 'support', { ticketId, problem: 'no-seat', message: 'PRIVATE-SECRET', clientKey: 'support-1', simulateError: true }), /отправ/i);
  assert.equal(m.getOrder(order.id).requests.length, 0);
  order = m.perform(order.id, 'support', { ticketId, problem: 'no-seat', message: 'PRIVATE-SECRET', clientKey: 'support-1' });
  order = m.perform(order.id, 'support', { ticketId, problem: 'no-seat', message: 'PRIVATE-SECRET', clientKey: 'support-1' });
  assert.equal(order.requests.length, 1);
  assert.equal(order.requests[0].ticketId, ticketId);
  assert.equal(JSON.stringify([...m.persistent.values]).includes('PRIVATE-SECRET'), false);
  const requestId = order.requests[0].id;
  order = m.perform(order.id, 'check-support', { requestId });
  assert.equal(order.requests[0].status, 'needs-info');
  order = m.perform(order.id, 'support-reply', { requestId, message: 'PRIVATE-REPLY' });
  assert.equal(order.requests[0].status, 'carrier-review');
  order = m.perform(order.id, 'check-support', { requestId });
  assert.equal(order.requests[0].status, 'resolved');
  assert.equal(order.tickets[0].incident.confirmed, true);
  assert.equal(JSON.stringify([...m.persistent.values]).includes('PRIVATE-REPLY'), false);
});

test('saved sample data requires consent and session confirmation, logout and deletion preserve orders', async () => {
  const m = await model();
  let order = m.createOrder({ trip: { price: 1500 }, saveConsent: true });
  m.perform(order.id, 'start-payment');
  order = m.perform(order.id, 'payment-result', { outcome: 'success' });
  assert.equal(m.getProfile().status, 'eligible');
  assert.deepEqual(m.getProfile().passengers, []);
  m.setProfile('confirm');
  assert.equal(m.getProfile().status, 'active');
  assert.ok(m.getProfile().passengers.length);
  const nextSession = await model({ persistent: m.persistent });
  assert.equal(nextSession.getProfile().status, 'eligible');
  assert.deepEqual(nextSession.getProfile().contacts, {});
  nextSession.setProfile('confirm');
  nextSession.setProfile('logout');
  assert.deepEqual(nextSession.getProfile().passengers, []);
  nextSession.setProfile('delete');
  assert.equal(nextSession.getProfile().status, 'empty');
  assert.ok(nextSession.listOrders().some(entry => entry.id === order.id));
  order = open(m, 'profile-error');
  assert.equal(order.tickets[0].issueStatus, 'issued');
  assert.equal(m.getProfile().status, 'error');
});

test('all listed scenarios persist their progressed state until explicitly reset', async () => {
  const m = await model();
  assert.ok(m.scenarioList.length >= 25);
  for (const scenario of m.scenarioList) {
    let order = open(m, scenario.id);
    const clock = m.now(order);
    order = m.perform(order.id, 'advance-clock', { minutes: 7 });
    assert.equal(m.now(m.seedScenario(scenario.id)), clock + 7 * 60000, scenario.id);
    assert.ok(scenario.requirements.length);
    assert.ok(scenario.description);
    assert.ok(order.tickets.every(ticket => Number.isInteger(ticket.priceMinor)));
  }
});

test('refund and accepted replacement cannot both consume a cancelled ticket', async () => {
  const m = await model();
  let order = open(m, 'replacement-cheap');
  const ticketId = order.tickets[0].id;
  order = sendRefund(m, order, 'cancellation');
  const cancelled = structuredClone(order.tickets[0]);
  order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'accept' });
  order = m.perform(order.id, 'check-replacement', { ticketId });
  order = m.perform(order.id, 'check-replacement', { ticketId });
  assert.equal(order.tickets[0].travelStatus, 'cancelled');
  assert.equal(order.tickets[0].number, cancelled.number);
  assert.equal(order.tickets[0].refunds.length, 1);
});

test('a new cancellation cannot race an accepted replacement still checking its place', async () => {
  const m = await model();
  let order = open(m, 'replacement-cheap');
  const ticketId = order.tickets[0].id;
  order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'accept' });
  const quote = m.quoteRefund(order, ticketId, 'cancellation');
  assert.equal(quote.available, false);
  assert.match(quote.explanation, /замен/);
});

test('revival cannot be requested before departure under the late-arrival reason', async () => {
  const m = await model();
  const order = open(m, 'success');
  assert.equal(m.quoteRefund(order, order.tickets[0].id, 'late').revivalAvailable, false);
  assert.throws(() => m.perform(order.id, 'revive', { ticketId: order.tickets[0].id }), /недоступ/i);
});

test('normal checkout city identifiers display Russian names and keep assignment distinct from selection', async () => {
  const m = await model();
  let order = m.createOrder({ trip: { price: 1500, route: { from: 'moskva', to: 'stavropol' }, seatMap: false } });
  assert.deepEqual(order.tickets[0].route, { fromName: 'Москва', toName: 'Ставрополь' });
  assert.equal(order.tickets[0].seat, null);
  m.perform(order.id, 'start-payment');
  order = m.perform(order.id, 'payment-result', { outcome: 'success' });
  assert.equal(order.tickets[0].seatMode, 'assigned');
  assert.equal(order.tickets[0].seat, 10);
});

test('quote expiry rejects stale consent and manual verification never overruns the paid ledger', async () => {
  const m = await model();
  let order = open(m, 'success');
  const ticketId = order.tickets[0].id;
  const quote = m.quoteRefund(order, ticketId, 'voluntary');
  order = m.perform(order.id, 'advance-clock', { minutes: 6 });
  assert.throws(() => m.perform(order.id, 'refund', { ticketId, reason: 'voluntary', quoteId: quote.id, quoteVersion: quote.version, agree: true }), /изменился|истёк/);
  assert.equal(order.tickets[0].travelStatus, 'active');
  assert.equal(order.tickets[0].refunds.length, 0);
  order = open(m, 'interruption-disputed');
  order = sendRefund(m, order, 'interruption');
  order = sendRefund(m, order, 'illness');
  for (const refund of order.tickets[0].refunds) {
    order = m.perform(order.id, 'check-refund', { ticketId: order.tickets[0].id, refundId: refund.id });
    order = m.perform(order.id, 'check-refund', { ticketId: order.tickets[0].id, refundId: refund.id });
  }
  const ledger = m.balance(order.tickets[0]);
  assert.ok(ledger.pendingMinor + ledger.returnedMinor <= ledger.paidMinor);
});

test('checkout retains all twelve passengers and validates count instead of silently truncating', async () => {
  const m = await model();
  const order = m.createOrder({ trip: { price: 1500 }, count: 12 });
  assert.equal(order.tickets.length, 12);
  assert.equal(order.totalMinor, 1800000);
  assert.equal(new Set(order.tickets.map(ticket => ticket.id)).size, 12);
  for (const count of [0, -1, 1.5, 'bad']) assert.throws(() => m.createOrder({ trip: { price: 1500 }, count }), /пассажир/i);
});

test('legacy migration preserves public number and confirmed grouped refunds without restoring travel', async () => {
  const m = await model();
  const booking = { orderId: 'ТС‑123456', price: 1500, status: 'issued', passengers: [{ seat: 4, firstName: 'DO-NOT-STORE' }, { seat: 5 }], returnStatus: 'complete', refundQuote: { refund: 2550, withholding: 450 } };
  const order = m.importLegacyOrder({ trip: { price: 1500 }, booking });
  assert.equal(order.number, booking.orderId);
  assert.equal(order.totalMinor, 300000);
  assert.equal(order.payment.status, 'confirmed');
  assert.deepEqual(order.tickets.map(ticket => ticket.travelStatus), ['cancelled', 'cancelled']);
  assert.equal(order.tickets.reduce((sum, ticket) => sum + m.balance(ticket).returnedMinor, 0), 255000);
  assert.equal(order.tickets.reduce((sum, ticket) => sum + m.balance(ticket).pendingMinor, 0), 0);
  assert.equal(m.importLegacyOrder({ trip: { price: 1500 }, booking }).id, order.id);
  assert.equal(order.tickets[0].refunds.length, 1);
  assert.equal(JSON.stringify([...m.persistent.values]).includes('DO-NOT-STORE'), false);
  m.perform(order.id, 'payment-result', { outcome: 'success' });
  assert.equal(m.getOrder(order.id).tickets[0].travelStatus, 'cancelled');
});

test('legacy pending refund remains a separate unknown money operation with cancelled travel', async () => {
  const m = await model();
  const order = m.importLegacyOrder({ trip: { price: 1500 }, booking: { orderId: 'ТС‑222222', price: 1500, status: 'issued', passengers: [{}], returnStatus: 'pending', refundQuote: { refund: 1275 } } });
  assert.equal(order.tickets[0].travelStatus, 'cancelled');
  assert.equal(order.tickets[0].refunds[0].status, 'unknown');
  assert.equal(order.tickets[0].refunds[0].credited, false);
  assert.equal(m.balance(order.tickets[0]).pendingMinor, 127500);
});

test('normal checkout refunds preserve the displayed fare policy at inclusive time boundaries', async () => {
  const m = await model();
  const trip = { price: 1500, refundPolicy: { earlyHours: 2, earlyPercent: 95, latePercent: 75, cutoffMinutes: 15 } };
  let order = m.createOrder({ trip });
  m.perform(order.id, 'start-payment');
  order = m.perform(order.id, 'payment-result', { outcome: 'success' });
  const ticketId = order.tickets[0].id;
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').amountMinor, 142500);
  order = m.perform(order.id, 'advance-clock', { minutes: 60 });
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').amountMinor, 142500);
  order = m.perform(order.id, 'advance-clock', { minutes: 1 });
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').amountMinor, 112500);
  order = m.perform(order.id, 'advance-clock', { minutes: 104 });
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').amountMinor, 112500);
  order = m.perform(order.id, 'advance-clock', { minutes: 1 });
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').available, false);
  assert.equal(m.quoteRefund(order, ticketId, 'voluntary').amountMinor, 0);
});

test('fare-policy snapshot cannot be changed through the caller trip object', async () => {
  const m = await model();
  const trip = { price: 1500, refundPolicy: { earlyHours: 3, earlyPercent: 100, latePercent: 85, cutoffMinutes: 15 } };
  let order = m.createOrder({ trip });
  trip.refundPolicy.earlyPercent = 1;
  m.perform(order.id, 'start-payment');
  order = m.perform(order.id, 'payment-result', { outcome: 'success' });
  assert.equal(m.quoteRefund(order, order.tickets[0].id, 'voluntary').amountMinor, 150000);
});

test('legacy consent flags migrate fictional samples but require new session confirmation', async () => {
  const legacySession = storage();
  legacySession.setItem('tuda-suda-demo-profile', 'active');
  const m = await model({ session: legacySession });
  assert.equal(m.getProfile().status, 'eligible');
  assert.deepEqual(m.getProfile().passengers, []);
  assert.deepEqual(m.getProfile().contacts, {});
  m.setProfile('confirm');
  assert.equal(m.getProfile().status, 'active');
  assert.equal(m.getProfile().passengers[0].firstName, 'Алексей');
  m.setProfile('delete');
  const reopened = await model({ persistent: m.persistent, session: legacySession });
  assert.equal(reopened.getProfile().status, 'empty');
});

test('known delay and interruption timestamps follow local departure and are not in scenario future', async () => {
  const m = await model();
  for (const scenario of ['delay-hour', 'delay-over-hour', 'interruption', 'interruption-disputed']) {
    const order = open(m, scenario);
    const incident = order.tickets[0].incident;
    assert.ok(incident.actualAt >= incident.plannedAt, scenario);
    assert.ok(incident.actualAt <= m.now(order), scenario);
    assert.ok(incident.at <= m.now(order), scenario);
  }
});

test('late refund cannot race a waiting revival or reactivate cancelled travel', async () => {
  const m = await model();
  let order = open(m, 'refund-75');
  const ticketId = order.tickets[0].id;
  order = m.perform(order.id, 'revive', { ticketId });
  const quote = m.quoteRefund(order, ticketId, 'late');
  assert.equal(quote.available, false);
  assert.match(quote.explanation, /возобновлен/);
  assert.throws(() => m.perform(order.id, 'refund', { ticketId, reason: 'late', quoteId: quote.id, quoteVersion: quote.version, agree: true }), /возобновлен/);
  assert.equal(m.getOrder(order.id).tickets[0].refunds.length, 0);
  order = m.perform(order.id, 'check-revival', { ticketId });
  order = m.perform(order.id, 'check-revival', { ticketId });
  assert.equal(order.tickets[0].revival.status, 'approved');
  assert.equal(m.quoteRefund(order, ticketId, 'late').available, false);
  const historyCount = order.tickets[0].revival.history.length;
  order = m.perform(order.id, 'check-revival', { ticketId });
  assert.equal(order.tickets[0].revival.history.length, historyCount);
});

test('stale persisted revival never approves a supplement after money refund was sent or confirmed', async () => {
  for (const refundStatus of ['sent', 'confirmed']) {
    const m = await model();
    let order = open(m, 'refund-75');
    const ticketId = order.tickets[0].id;
    order = sendRefund(m, order, 'late');
    const [key, serialized] = [...m.persistent.values].find(([key]) => key.startsWith('tuda-demo-journey-v6:'));
    const state = JSON.parse(serialized);
    const ticket = state.orders[order.id].tickets[0];
    ticket.refunds[0].status = refundStatus;
    ticket.refunds[0].credited = refundStatus === 'confirmed';
    ticket.revival = { status: 'waiting', requestedAt: order.clock, supplementMinor: 37500, history: [], checks: { status: 1 } };
    m.persistent.setItem(key, JSON.stringify(state));
    order = m.perform(order.id, 'check-revival', { ticketId });
    order = m.perform(order.id, 'check-revival', { ticketId });
    assert.equal(order.tickets[0].travelStatus, 'cancelled', refundStatus);
    assert.equal(order.tickets[0].revival.status, 'rejected', refundStatus);
    assert.equal(order.tickets[0].revival.supplementMinor, 0, refundStatus);
    assert.match(order.tickets[0].revival.supplementExplanation, /возврат/);
    assert.equal(order.tickets[0].refunds[0].status, refundStatus);
  }
});

test('refund retry cannot race a newly requested revival after a rejected money operation', async () => {
  const m = await model();
  let order = open(m, 'refund-rejected');
  const ticketId = order.tickets[0].id;
  order = m.perform(order.id, 'advance-clock', { minutes: 210 });
  order = m.perform(order.id, 'revive', { ticketId });
  const refundId = order.tickets[0].refunds[0].id;
  assert.throws(() => m.perform(order.id, 'retry-refund', { ticketId, refundId }), /возобновлен/);
  assert.equal(m.getOrder(order.id).tickets[0].refunds[0].status, 'rejected');
});

test('interruption transfer uses verified replacement and keeps difference money separate from active travel', async () => {
  const m = await model();
  let order = open(m, 'interruption-transfer');
  const ticketId = order.tickets[0].id;
  assert.equal(order.tickets[0].incident.type, 'interruption');
  assert.equal(order.tickets[0].incident.confirmed, true);
  assert.equal(order.tickets[0].replacement.status, 'offered');
  const original = structuredClone(order.tickets[0].departure);
  order = m.perform(order.id, 'replacement-decision', { ticketId, decision: 'accept' });
  assert.equal(order.tickets[0].replacement.status, 'checking');
  assert.deepEqual(order.tickets[0].departure, original);
  order = m.perform(order.id, 'check-replacement', { ticketId });
  order = m.perform(order.id, 'check-replacement', { ticketId });
  assert.equal(order.tickets[0].replacement.status, 'accepted');
  assert.equal(order.tickets[0].departure.time, '14:30');
  assert.equal(order.tickets[0].route.fromName, 'Тестовая остановка на маршруте');
  assert.equal(order.tickets[0].travelStatus, 'active');
  assert.equal(order.tickets[0].issueStatus, 'issued');
  assert.equal(order.tickets[0].refunds[0].amountMinor, 30000);
  assert.equal(order.tickets[0].refunds[0].cancelTravel, false);
  assert.equal(order.tickets[0].refunds[0].status, 'sent');
  assert.equal(order.tickets[0].incident.type, 'interruption');
});

test('issued boarding ticket remains usable while sale receipt or email is delayed', async () => {
  for (const scenario of ['receipt-wait', 'delivery-wait']) {
    const m = await model();
    let order = open(m, scenario);
    const ticket = order.tickets[0];
    const action = scenario === 'receipt-wait' ? 'check-receipt' : 'resend';
    const field = scenario === 'receipt-wait' ? 'receipt' : 'delivery';
    const finalStatus = scenario === 'receipt-wait' ? 'ready' : 'sent';
    assert.equal(ticket.issueStatus, 'issued');
    assert.equal(ticket[field].status, 'waiting');
    order = m.perform(order.id, action, { ticketId: ticket.id });
    assert.equal(order.tickets[0][field].status, 'waiting');
    order = m.perform(order.id, action, { ticketId: ticket.id });
    assert.equal(order.tickets[0][field].status, finalStatus);
    assert.equal(order.tickets[0].boardingCode, ticket.boardingCode);
    assert.equal(order.tickets[0].travelStatus, 'active');
  }
});

test('cancellation during unknown payment refunds the same confirmed attempt without issuing travel', async () => {
  const m = await model();
  let order = open(m, 'cancelled-pending');
  const attemptId = order.payment.id;
  assert.equal(order.payment.status, 'pending');
  assert.equal(order.tickets[0].incident.type, 'cancellation');
  assert.equal(order.tickets[0].issueStatus, 'waiting');
  order = m.perform(order.id, 'start-payment');
  assert.equal(order.payment.attempt, 1);
  for (let count = 0; count < 3; count++) order = m.perform(order.id, 'check-payment');
  const ticket = order.tickets[0];
  assert.equal(order.payment.status, 'confirmed');
  assert.equal(order.payment.id, attemptId);
  assert.equal(ticket.issueStatus, 'failed');
  assert.equal(ticket.travelStatus, 'cancelled');
  assert.equal(ticket.refunds[0].amountMinor, 150000);
  order = m.perform(order.id, 'payment-result', { outcome: 'success', attemptId });
  assert.equal(order.tickets[0].refunds.length, 1);
});

test('a waiting or unpaid ticket becomes valid for travel only after actual issue', async () => {
  const m = await model();
  let order = m.createOrder({trip:{price:1500}});
  assert.equal(order.tickets[0].travelStatus, 'pending');
  order = m.perform(order.id, 'start-payment');
  assert.equal(order.tickets[0].travelStatus, 'pending');
  order = m.perform(order.id, 'payment-result', {outcome:'success'});
  assert.equal(order.tickets[0].travelStatus, 'active');
  order = open(m, 'group-mixed');
  assert.deepEqual(order.tickets.map(ticket => ticket.travelStatus), ['active','pending','cancelled']);
});
