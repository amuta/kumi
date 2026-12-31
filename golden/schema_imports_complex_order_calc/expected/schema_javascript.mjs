const __kumiInputContract = {"global_discount_rate":{"kind":"decimal"},"orders":{"kind":"array","element":{"kind":"hash","fields":{"id":{"kind":"string"},"items":{"kind":"array","element":{"kind":"hash","fields":{"quantity":{"kind":"integer"},"unit_price":{"kind":"integer"}}}},"shipping_cost":{"kind":"decimal"}}}}};
export class KumiInputError extends Error {
  constructor(violations) {
    super(violations.map((v) => v.message).join("\n"));
    this.name = "KumiInputError";
    this.violations = violations;
  }
}
const __kumiMissing = Symbol("missing");
const __kumiDecimalPattern = /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/;
function __kumiPath(path) {
  return path.map((part, index) => typeof part === "number" ? `[${part}]` : `${index ? "." : ""}${part}`).join("");
}
function __kumiActual(value) {
  if (value === __kumiMissing) return "missing";
  if (value === null) return "null";
  if (Array["isArray"](value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "float";
  if (typeof value === "object") return "object";
  return typeof value;
}
function __kumiActualValue(value) {
  if (typeof value === "string" || Array["isArray"](value) || (value && typeof value === "object")) return JSON.stringify(value);
  return String(value);
}
function __kumiViolation(path, code, expected, actual, message) {
  return { path, code, expected: String(expected), actual: String(actual), message };
}
function __kumiDomainValid(value, domain) {
  if (!domain) return true;
  if (domain.type === "enum") return domain.values.some((candidate) => candidate === value);
  if ((typeof domain.min === "number" || typeof domain.max === "number") && !Number.isFinite(value)) return false;
  if (domain.min !== null && value < domain.min) return false;
  return domain.max === null || (domain.exclusive_end ? value < domain.max : value <= domain.max);
}
function __kumiValidateNode(value, spec, path, out) {
  const address = __kumiPath(path);
  if (value === __kumiMissing) {
    out.push(__kumiViolation(path, "missing", spec.kind, "missing", `input ${address} is required`));
    return;
  }
  if (spec.kind === "array") {
    if (!Array["isArray"](value)) out.push(__kumiViolation(path, "type", "array", __kumiActual(value), `input ${address} must be array, got ${__kumiActual(value)}`));
    else {
      if (spec.element) value.forEach((item, index) => __kumiValidateNode(item, spec.element, path.concat(index), out));
      if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), JSON.stringify(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
    }
    return;
  }
  if (spec.kind === "hash" || spec.kind === "object") {
    if (!value || Array["isArray"](value) || typeof value !== "object") out.push(__kumiViolation(path, "type", "object", __kumiActual(value), `input ${address} must be object, got ${__kumiActual(value)}`));
    else Object.entries(spec.fields || {}).forEach(([name, child]) => __kumiValidateNode(Object.hasOwn(value, name) ? value[name] : __kumiMissing, child, path.concat(name), out));
    return;
  }
  if (spec.kind === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value)) out.push(__kumiViolation(path, "type", "integer", __kumiActual(value), `input ${address} must be integer, got ${__kumiActual(value)}`));
    else if (!Number.isSafeInteger(value)) out.push(__kumiViolation(path, "unsafe_integer", "safe integer", String(value), `input ${address} must be between -9007199254740991 and 9007199254740991`));
    else if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
    return;
  }
  if (spec.kind === "decimal") {
    const valid = (typeof value === "string" && __kumiDecimalPattern.test(value)) || (typeof value === "number" && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)));
    if (!valid) out.push(__kumiViolation(path, typeof value === "string" || typeof value === "number" ? "invalid_decimal" : "type", "decimal", __kumiActual(value), `input ${address} must be a canonical decimal`));
    else if (spec.domain && !__kumiDecimalDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
    return;
  }
  const matches = spec.kind === "any" || (spec.kind === "null" && value === null) ||
    (spec.kind === "float" && typeof value === "number" && Number.isFinite(value)) ||
    (spec.kind === "string" && typeof value === "string") ||
    (spec.kind === "boolean" && typeof value === "boolean");
  if (!matches) out.push(__kumiViolation(path, "type", spec.kind, __kumiActual(value), `input ${address} must be ${spec.kind}, got ${__kumiActual(value)}`));
  else if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
}
function __kumiValidate(input) {
  const out = [];
  if (!input || Array["isArray"](input) || typeof input !== "object") return [__kumiViolation([], "type", "object", __kumiActual(input), "input must be an object")];
  Object.entries(__kumiInputContract).forEach(([name, spec]) => __kumiValidateNode(Object.hasOwn(input, name) ? input[name] : __kumiMissing, spec, [name], out));
  return out;
}
export function validate(input) { return __kumiValidate(input); }
export class KumiDecimalError extends TypeError {
  constructor(message) { super(message); this.name = "KumiDecimalError"; }
}
function __kumiPow10(n) {
  if (!Number.isInteger(n) || n < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
  // Do not retain every intermediate power for high-precision inputs.
  return 10n ** BigInt(n);
}
function __kumiParts(value) {
  if (value instanceof __KumiDecimal) return [value.coefficient, value.scale];
  if (typeof value === "bigint") return [value, 0];
  let text;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new KumiDecimalError("decimal cannot be converted from a nonfinite float");
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) throw new KumiDecimalError("unsafe integer cannot be converted to decimal");
    text = String(value);
  } else if (typeof value === "string") {
    text = value;
  } else {
    throw new KumiDecimalError(`cannot convert ${value === null ? "null" : typeof value} to decimal`);
  }
  const match = text.match(/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
  if (!match) throw new KumiDecimalError(`invalid decimal ${JSON.stringify(text)}`);
  const fraction = match[3] || "";
  const exponent = Number(match[4] || 0);
  if (!Number.isSafeInteger(exponent)) throw new KumiDecimalError("decimal exponent is out of range");
  let coefficient = BigInt((match[1] || "") + match[2] + fraction);
  let scale = fraction.length - exponent;
  if (scale < 0) { coefficient *= __kumiPow10(-scale); scale = 0; }
  return [coefficient, scale];
}
class __KumiDecimal {
  constructor(coefficient, scale = 0) {
    coefficient = BigInt(coefficient);
    while (coefficient !== 0n && scale > 0 && coefficient % 10n === 0n) { coefficient /= 10n; scale--; }
    this.coefficient = coefficient === 0n ? 0n : coefficient;
    this.scale = coefficient === 0n ? 0 : scale;
    Object.freeze(this);
  }
  toString() {
    const negative = this.coefficient < 0n;
    let digits = (negative ? -this.coefficient : this.coefficient).toString();
    if (this.scale > 0) {
      digits = digits.padStart(this.scale + 1, "0");
      digits = digits.slice(0, -this.scale) + "." + digits.slice(-this.scale);
    }
    return (negative ? "-" : "") + digits;
  }
}
function __kumiDecimal(value) {
  if (value instanceof __KumiDecimal) return value;
  const [coefficient, scale] = __kumiParts(value);
  return new __KumiDecimal(coefficient, scale);
}
function __kumiAlign(a, b) {
  const scale = Math.max(a.scale, b.scale);
  return [a.coefficient * __kumiPow10(scale - a.scale), b.coefficient * __kumiPow10(scale - b.scale), scale];
}
function __kumiCompare(left, right) {
  const [a, b] = __kumiAlign(__kumiDecimal(left), __kumiDecimal(right));
  return a < b ? -1 : a > b ? 1 : 0;
}
function __kumiDecimalDomainValid(value, domain) {
  const decimal = __kumiDecimal(value);
  if (domain.type === "enum") return domain.values.some((candidate) => __kumiCompare(decimal, candidate) === 0);
  if (domain.min !== null && __kumiCompare(decimal, domain.min) < 0) return false;
  if (domain.max === null) return true;
  const upper = __kumiCompare(decimal, domain.max);
  return domain.exclusive_end ? upper < 0 : upper <= 0;
}
const __kumiModes = new Set(["half_even", "half_up", "down", "up", "floor", "ceiling"]);
function __kumiRoundQuotient(numerator, denominator, mode) {
  if (denominator === 0n) throw new KumiDecimalError("decimal division by zero");
  if (!__kumiModes.has(mode)) throw new KumiDecimalError(`invalid decimal rounding mode ${JSON.stringify(mode)}`);
  let q = numerator / denominator;
  const r = numerator % denominator;
  if (r === 0n || mode === "down") return q;
  const positive = (numerator < 0n) === (denominator < 0n);
  const away = positive ? 1n : -1n;
  if (mode === "up") return q + away;
  if (mode === "floor") return positive ? q : q - 1n;
  if (mode === "ceiling") return positive ? q + 1n : q;
  const ar = r < 0n ? -r : r;
  const ad = denominator < 0n ? -denominator : denominator;
  const twice = ar * 2n;
  if (twice > ad || (twice === ad && (mode === "half_up" || (q < 0n ? -q : q) % 2n === 1n))) q += away;
  return q;
}
function __kumiRoundDecimal(value, scale, mode) {
  if (!Number.isInteger(scale) || scale < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
  const decimal = __kumiDecimal(value);
  if (decimal.scale <= scale) return decimal;
  return new __KumiDecimal(__kumiRoundQuotient(decimal.coefficient, __kumiPow10(decimal.scale - scale), mode), scale);
}
function __kumiDecimalDiv(value, divisor, scale, mode) {
  if (!Number.isInteger(scale) || scale < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
  const a = __kumiDecimal(value), b = __kumiDecimal(divisor);
  const numerator = a.coefficient * __kumiPow10(b.scale + scale);
  const denominator = b.coefficient * __kumiPow10(a.scale);
  return new __KumiDecimal(__kumiRoundQuotient(numerator, denominator, mode), scale);
}
function __kumiDecimalOp(fn, ...args) {
  if (fn === "core.to_decimal") return __kumiDecimal(args[0]);
  if (fn === "core.round_decimal") return __kumiRoundDecimal(args[0], args[1], String(args[2]));
  if (fn === "core.decimal_div") return __kumiDecimalDiv(args[0], args[1], args[2], String(args[3]));
  if (["core.eq", "core.neq", "core.gt", "core.gte", "core.lt", "core.lte"].includes(fn)) {
    if (!(args[0] instanceof __KumiDecimal) && !(args[1] instanceof __KumiDecimal)) {
      if (fn === "core.eq") return args[0] === args[1];
      if (fn === "core.neq") return args[0] !== args[1];
      if (fn === "core.gt") return args[0] > args[1];
      if (fn === "core.gte") return args[0] >= args[1];
      if (fn === "core.lt") return args[0] < args[1];
      return args[0] <= args[1];
    }
    const comparison = __kumiCompare(args[0], args[1]);
    if (fn === "core.eq") return comparison === 0;
    if (fn === "core.neq") return comparison !== 0;
    if (fn === "core.gt") return comparison > 0;
    if (fn === "core.gte") return comparison >= 0;
    if (fn === "core.lt") return comparison < 0;
    return comparison <= 0;
  }
  if (fn === "core.div") return Number(args[0]) / Number(args[1]);
  const a = __kumiDecimal(args[0]);
  if (fn === "core.abs") return new __KumiDecimal(a.coefficient < 0n ? -a.coefficient : a.coefficient, a.scale);
  if (fn === "core.pow") {
    const exponent = args[1] instanceof __KumiDecimal ? Number(args[1].toString()) : Number(args[1]);
    if (!Number.isInteger(exponent) || exponent < 0) throw new KumiDecimalError("decimal power requires a nonnegative integer exponent; use decimal_div for negative powers");
    return new __KumiDecimal(a.coefficient ** BigInt(exponent), a.scale * exponent);
  }
  if (fn === "core.clamp") {
    const lo = __kumiDecimal(args[1]), hi = __kumiDecimal(args[2]);
    return __kumiCompare(a, lo) < 0 ? lo : (__kumiCompare(a, hi) > 0 ? hi : a);
  }
  const b = __kumiDecimal(args[1]);
  if (fn === "core.mul:numeric") return new __KumiDecimal(a.coefficient * b.coefficient, a.scale + b.scale);
  if (fn === "core.max" || fn === "agg.max") return __kumiCompare(a, b) >= 0 ? a : b;
  if (fn === "core.min" || fn === "agg.min") return __kumiCompare(a, b) <= 0 ? a : b;
  const [ac, bc, scale] = __kumiAlign(a, b);
  if (fn === "core.add" || fn === "agg.sum") return new __KumiDecimal(ac + bc, scale);
  if (fn === "core.sub") return new __KumiDecimal(ac - bc, scale);
  if (fn === "core.mod") return new __KumiDecimal(((ac % bc) + bc) % bc, scale);
  throw new KumiDecimalError(`unsupported decimal operation ${fn}`);
}
function __kumiSerialize(value, reuse = false) {
  if (value instanceof __KumiDecimal) return value.toString();
  if (!value || typeof value !== "object") return value;
  if (!reuse) {
    if (Array["isArray"](value)) return value.map(item => __kumiSerialize(item));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, __kumiSerialize(v)]));
  }
  // Preserve streaming buffers and record identities across calls.
  for (const key of Object.keys(value)) {
    const item = value[key];
    const serialized = __kumiSerialize(item, true);
    if (serialized !== item) value[key] = serialized;
  }
  return value;
}
export function _order_subtotals(input) {
  let t10 = input["orders"];
  let arr19 = [];
  for (let orders_i12 = 0; orders_i12 < t10.length; orders_i12++) {
    let orders_el11 = t10[orders_i12];
    let t13 = orders_el11["items"];
    let acc18 = 0;
    for (let items_i15 = 0; items_i15 < t13.length; items_i15++) {
      let items_el14 = t13[items_i15];
      let t16 = items_el14["quantity"];
      let t17 = items_el14["unit_price"];
      let t8 = t16 * t17;
      acc18 += t8;
    }
    arr19.push(acc18);
  }
  return __kumiSerialize(arr19);
}

export function _order_with_shipping(input) {
  let t19 = input["orders"];
  let arr29 = [];
  for (let orders_i21 = 0; orders_i21 < t19.length; orders_i21++) {
    let orders_el20 = t19[orders_i21];
    let t22 = orders_el20["items"];
    let acc27 = 0;
    for (let items_i24 = 0; items_i24 < t22.length; items_i24++) {
      let items_el23 = t22[items_i24];
      let t25 = items_el23["quantity"];
      let t26 = items_el23["unit_price"];
      let t17 = t25 * t26;
      acc27 += t17;
    }
    let t28 = __kumiDecimal(orders_el20["shipping_cost"]);
    let t9 = __kumiDecimalOp("core.add", acc27, t28);
    arr29.push(t9);
  }
  return __kumiSerialize(arr29);
}

export function _order_discounted(input) {
  let t31 = input["orders"];
  let arr43 = [];
  for (let orders_i33 = 0; orders_i33 < t31.length; orders_i33++) {
    let orders_el32 = t31[orders_i33];
    let t34 = orders_el32["items"];
    let acc39 = 0;
    for (let items_i36 = 0; items_i36 < t34.length; items_i36++) {
      let items_el35 = t34[items_i36];
      let t37 = items_el35["quantity"];
      let t38 = items_el35["unit_price"];
      let t25 = t37 * t38;
      acc39 += t25;
    }
    let t40 = __kumiDecimal(orders_el32["shipping_cost"]);
    let t21 = __kumiDecimalOp("core.add", acc39, t40);
    let t41 = 1.0;
    let t42 = __kumiDecimal(input["global_discount_rate"]);
    let t29 = __kumiDecimalOp("core.sub", t41, t42);
    let t30 = __kumiDecimalOp("core.mul:numeric", t21, t29);
    arr43.push(t30);
  }
  return __kumiSerialize(arr43);
}

export function _order_tax(input) {
  let t39 = input["orders"];
  let arr52 = [];
  for (let orders_i41 = 0; orders_i41 < t39.length; orders_i41++) {
    let orders_el40 = t39[orders_i41];
    let t42 = orders_el40["items"];
    let acc47 = 0;
    for (let items_i44 = 0; items_i44 < t42.length; items_i44++) {
      let items_el43 = t42[items_i44];
      let t45 = items_el43["quantity"];
      let t46 = items_el43["unit_price"];
      let t30 = t45 * t46;
      acc47 += t30;
    }
    let t48 = __kumiDecimal(orders_el40["shipping_cost"]);
    let t23 = __kumiDecimalOp("core.add", acc47, t48);
    let t49 = 1.0;
    let t50 = __kumiDecimal(input["global_discount_rate"]);
    let t34 = __kumiDecimalOp("core.sub", t49, t50);
    let t35 = __kumiDecimalOp("core.mul:numeric", t23, t34);
    let t51 = 0.15;
    let t38 = __kumiDecimalOp("core.mul:numeric", t35, t51);
    arr52.push(t38);
  }
  return __kumiSerialize(arr52);
}

export function _order_totals(input) {
  let t43 = input["orders"];
  let arr56 = [];
  for (let orders_i45 = 0; orders_i45 < t43.length; orders_i45++) {
    let orders_el44 = t43[orders_i45];
    let t46 = orders_el44["items"];
    let acc51 = 0;
    for (let items_i48 = 0; items_i48 < t46.length; items_i48++) {
      let items_el47 = t46[items_i48];
      let t49 = items_el47["quantity"];
      let t50 = items_el47["unit_price"];
      let t34 = t49 * t50;
      acc51 += t34;
    }
    let t52 = __kumiDecimal(orders_el44["shipping_cost"]);
    let t26 = __kumiDecimalOp("core.add", acc51, t52);
    let t53 = 1.0;
    let t54 = __kumiDecimal(input["global_discount_rate"]);
    let t38 = __kumiDecimalOp("core.sub", t53, t54);
    let t39 = __kumiDecimalOp("core.mul:numeric", t26, t38);
    let t55 = 0.15;
    let t42 = __kumiDecimalOp("core.mul:numeric", t39, t55);
    let t18 = __kumiDecimalOp("core.add", t39, t42);
    arr56.push(t18);
  }
  return __kumiSerialize(arr56);
}

export function _discount_per_order(input) {
  let t42 = input["orders"];
  let arr54 = [];
  for (let orders_i44 = 0; orders_i44 < t42.length; orders_i44++) {
    let orders_el43 = t42[orders_i44];
    let t45 = orders_el43["items"];
    let acc50 = 0;
    for (let items_i47 = 0; items_i47 < t45.length; items_i47++) {
      let items_el46 = t45[items_i47];
      let t48 = items_el46["quantity"];
      let t49 = items_el46["unit_price"];
      let t36 = t48 * t49;
      acc50 += t36;
    }
    let t51 = __kumiDecimal(orders_el43["shipping_cost"]);
    let t29 = __kumiDecimalOp("core.add", acc50, t51);
    let t52 = 1.0;
    let t53 = __kumiDecimal(input["global_discount_rate"]);
    let t40 = __kumiDecimalOp("core.sub", t52, t53);
    let t41 = __kumiDecimalOp("core.mul:numeric", t29, t40);
    let t21 = __kumiDecimalOp("core.sub", t29, t41);
    arr54.push(t21);
  }
  return __kumiSerialize(arr54);
}

export function _total_orders(input) {
  let t26 = input["orders"];
  let acc30 = 0;
  for (let orders_i28 = 0; orders_i28 < t26.length; orders_i28++) {
    let orders_el27 = t26[orders_i28];
    let t29 = orders_el27["id"];
    acc30 += 1;
  }
  return __kumiSerialize(acc30);
}

export function _total_revenue(input) {
  let t53 = input["orders"];
  let acc66 = __kumiDecimal(0);
  for (let orders_i55 = 0; orders_i55 < t53.length; orders_i55++) {
    let orders_el54 = t53[orders_i55];
    let t56 = orders_el54["items"];
    let acc61 = 0;
    for (let items_i58 = 0; items_i58 < t56.length; items_i58++) {
      let items_el57 = t56[items_i58];
      let t59 = items_el57["quantity"];
      let t60 = items_el57["unit_price"];
      let t44 = t59 * t60;
      acc61 += t44;
    }
    let t62 = __kumiDecimal(orders_el54["shipping_cost"]);
    let t35 = __kumiDecimalOp("core.add", acc61, t62);
    let t63 = 1.0;
    let t64 = __kumiDecimal(input["global_discount_rate"]);
    let t48 = __kumiDecimalOp("core.sub", t63, t64);
    let t49 = __kumiDecimalOp("core.mul:numeric", t35, t48);
    let t65 = 0.15;
    let t52 = __kumiDecimalOp("core.mul:numeric", t49, t65);
    let t40 = __kumiDecimalOp("core.add", t49, t52);
    acc66 = __kumiDecimalOp("agg.sum", acc66, t40);
  }
  return __kumiSerialize(acc66);
}

export function _total_tax_collected(input) {
  let t54 = input["orders"];
  let acc67 = __kumiDecimal(0);
  for (let orders_i56 = 0; orders_i56 < t54.length; orders_i56++) {
    let orders_el55 = t54[orders_i56];
    let t57 = orders_el55["items"];
    let acc62 = 0;
    for (let items_i59 = 0; items_i59 < t57.length; items_i59++) {
      let items_el58 = t57[items_i59];
      let t60 = items_el58["quantity"];
      let t61 = items_el58["unit_price"];
      let t45 = t60 * t61;
      acc62 += t45;
    }
    let t63 = __kumiDecimal(orders_el55["shipping_cost"]);
    let t37 = __kumiDecimalOp("core.add", acc62, t63);
    let t64 = 1.0;
    let t65 = __kumiDecimal(input["global_discount_rate"]);
    let t49 = __kumiDecimalOp("core.sub", t64, t65);
    let t50 = __kumiDecimalOp("core.mul:numeric", t37, t49);
    let t66 = 0.15;
    let t53 = __kumiDecimalOp("core.mul:numeric", t50, t66);
    acc67 = __kumiDecimalOp("agg.sum", acc67, t53);
  }
  return __kumiSerialize(acc67);
}

export function _total_discount_given(input) {
  let t53 = input["orders"];
  let acc65 = __kumiDecimal(0);
  for (let orders_i55 = 0; orders_i55 < t53.length; orders_i55++) {
    let orders_el54 = t53[orders_i55];
    let t56 = orders_el54["items"];
    let acc61 = 0;
    for (let items_i58 = 0; items_i58 < t56.length; items_i58++) {
      let items_el57 = t56[items_i58];
      let t59 = items_el57["quantity"];
      let t60 = items_el57["unit_price"];
      let t47 = t59 * t60;
      acc61 += t47;
    }
    let t62 = __kumiDecimal(orders_el54["shipping_cost"]);
    let t39 = __kumiDecimalOp("core.add", acc61, t62);
    let t63 = 1.0;
    let t64 = __kumiDecimal(input["global_discount_rate"]);
    let t51 = __kumiDecimalOp("core.sub", t63, t64);
    let t52 = __kumiDecimalOp("core.mul:numeric", t39, t51);
    let t43 = __kumiDecimalOp("core.sub", t39, t52);
    acc65 = __kumiDecimalOp("agg.sum", acc65, t43);
  }
  return __kumiSerialize(acc65);
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t34 = input["orders"];
  let acc48 = 0;
  let acc49 = __kumiDecimal(0);
  let acc50 = __kumiDecimal(0);
  let acc51 = __kumiDecimal(0);
  let arr52 = [];
  let arr53 = [];
  let arr54 = [];
  let arr55 = [];
  let arr56 = [];
  let arr57 = [];
  for (let orders_i36 = 0; orders_i36 < t34.length; orders_i36++) {
    let orders_el35 = t34[orders_i36];
    let t37 = orders_el35["items"];
    let acc42 = 0;
    for (let items_i39 = 0; items_i39 < t37.length; items_i39++) {
      let items_el38 = t37[items_i39];
      let t40 = items_el38["quantity"];
      let t41 = items_el38["unit_price"];
      let t25 = t40 * t41;
      acc42 += t25;
    }
    arr52.push(acc42);
    let t43 = __kumiDecimal(orders_el35["shipping_cost"]);
    let t8 = __kumiDecimalOp("core.add", acc42, t43);
    arr53.push(t8);
    let t44 = 1.0;
    let t45 = __kumiDecimal(input["global_discount_rate"]);
    let t29 = __kumiDecimalOp("core.sub", t44, t45);
    let t30 = __kumiDecimalOp("core.mul:numeric", t8, t29);
    arr54.push(t30);
    let t46 = 0.15;
    let t33 = __kumiDecimalOp("core.mul:numeric", t30, t46);
    arr55.push(t33);
    let t13 = __kumiDecimalOp("core.add", t30, t33);
    arr56.push(t13);
    let t14 = __kumiDecimalOp("core.sub", t8, t30);
    arr57.push(t14);
    let t47 = orders_el35["id"];
    acc48 += 1;
    acc49 = __kumiDecimalOp("agg.sum", acc49, t13);
    acc50 = __kumiDecimalOp("agg.sum", acc50, t33);
    acc51 = __kumiDecimalOp("agg.sum", acc51, t14);
  }
  let joint_result = { "order_subtotals": arr52, "order_with_shipping": arr53, "order_discounted": arr54, "order_tax": arr55, "order_totals": arr56, "discount_per_order": arr57, "total_orders": acc48, "total_revenue": acc49, "total_tax_collected": acc50, "total_discount_given": acc51 };
  return __kumiSerialize(joint_result);
}

