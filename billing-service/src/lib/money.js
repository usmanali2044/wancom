/** Money helpers using integer paisa to avoid float drift. Amounts are PKR with 2 decimals. */

export function toPaisa(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromPaisa(paisa) {
  return Number((paisa / 100).toFixed(2));
}

export function money(value) {
  return fromPaisa(toPaisa(value));
}

export function addMoney(...values) {
  return fromPaisa(values.reduce((sum, v) => sum + toPaisa(v), 0));
}

export function subMoney(a, b) {
  return fromPaisa(toPaisa(a) - toPaisa(b));
}

export function mulMoney(a, factor) {
  return fromPaisa(Math.round(toPaisa(a) * Number(factor)));
}

export function minMoney(a, b) {
  return fromPaisa(Math.min(toPaisa(a), toPaisa(b)));
}

export function maxMoney(a, b) {
  return fromPaisa(Math.max(toPaisa(a), toPaisa(b)));
}

export function discountAmount(packagePrice, discount) {
  if (!discount) return 0;
  const price = money(packagePrice);
  if (discount.type === 'percentage') {
    return minMoney(price, mulMoney(price, Number(discount.value) / 100));
  }
  return minMoney(price, discount.value);
}

export function asDecimalString(value) {
  return money(value).toFixed(2);
}
