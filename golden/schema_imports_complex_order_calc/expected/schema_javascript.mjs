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
  let t30 = input["orders"];
  let arr42 = [];
  for (let orders_i32 = 0; orders_i32 < t30.length; orders_i32++) {
    let orders_el31 = t30[orders_i32];
    let t33 = orders_el31["items"];
    let acc38 = 0;
    for (let items_i35 = 0; items_i35 < t33.length; items_i35++) {
      let items_el34 = t33[items_i35];
      let t36 = items_el34["quantity"];
      let t37 = items_el34["unit_price"];
      let t25 = t36 * t37;
      acc38 += t25;
    }
    let t39 = __kumiDecimal(orders_el31["shipping_cost"]);
    let t21 = __kumiDecimalOp("core.add", acc38, t39);
    let t40 = 1.0;
    let t41 = __kumiDecimal(input["global_discount_rate"]);
    let t28 = __kumiDecimalOp("core.sub", t40, t41);
    let t29 = __kumiDecimalOp("core.mul:numeric", t21, t28);
    arr42.push(t29);
  }
  return __kumiSerialize(arr42);
}

export function _order_tax(input) {
  let t37 = input["orders"];
  let arr50 = [];
  for (let orders_i39 = 0; orders_i39 < t37.length; orders_i39++) {
    let orders_el38 = t37[orders_i39];
    let t40 = orders_el38["items"];
    let acc45 = 0;
    for (let items_i42 = 0; items_i42 < t40.length; items_i42++) {
      let items_el41 = t40[items_i42];
      let t43 = items_el41["quantity"];
      let t44 = items_el41["unit_price"];
      let t30 = t43 * t44;
      acc45 += t30;
    }
    let t46 = __kumiDecimal(orders_el38["shipping_cost"]);
    let t23 = __kumiDecimalOp("core.add", acc45, t46);
    let t47 = 1.0;
    let t48 = __kumiDecimal(input["global_discount_rate"]);
    let t33 = __kumiDecimalOp("core.sub", t47, t48);
    let t34 = __kumiDecimalOp("core.mul:numeric", t23, t33);
    let t49 = 0.15;
    let t36 = __kumiDecimalOp("core.mul:numeric", t34, t49);
    arr50.push(t36);
  }
  return __kumiSerialize(arr50);
}

export function _order_totals(input) {
  let t41 = input["orders"];
  let arr54 = [];
  for (let orders_i43 = 0; orders_i43 < t41.length; orders_i43++) {
    let orders_el42 = t41[orders_i43];
    let t44 = orders_el42["items"];
    let acc49 = 0;
    for (let items_i46 = 0; items_i46 < t44.length; items_i46++) {
      let items_el45 = t44[items_i46];
      let t47 = items_el45["quantity"];
      let t48 = items_el45["unit_price"];
      let t34 = t47 * t48;
      acc49 += t34;
    }
    let t50 = __kumiDecimal(orders_el42["shipping_cost"]);
    let t26 = __kumiDecimalOp("core.add", acc49, t50);
    let t51 = 1.0;
    let t52 = __kumiDecimal(input["global_discount_rate"]);
    let t37 = __kumiDecimalOp("core.sub", t51, t52);
    let t38 = __kumiDecimalOp("core.mul:numeric", t26, t37);
    let t53 = 0.15;
    let t40 = __kumiDecimalOp("core.mul:numeric", t38, t53);
    let t18 = __kumiDecimalOp("core.add", t38, t40);
    arr54.push(t18);
  }
  return __kumiSerialize(arr54);
}

export function _discount_per_order(input) {
  let t41 = input["orders"];
  let arr53 = [];
  for (let orders_i43 = 0; orders_i43 < t41.length; orders_i43++) {
    let orders_el42 = t41[orders_i43];
    let t44 = orders_el42["items"];
    let acc49 = 0;
    for (let items_i46 = 0; items_i46 < t44.length; items_i46++) {
      let items_el45 = t44[items_i46];
      let t47 = items_el45["quantity"];
      let t48 = items_el45["unit_price"];
      let t36 = t47 * t48;
      acc49 += t36;
    }
    let t50 = __kumiDecimal(orders_el42["shipping_cost"]);
    let t29 = __kumiDecimalOp("core.add", acc49, t50);
    let t51 = 1.0;
    let t52 = __kumiDecimal(input["global_discount_rate"]);
    let t39 = __kumiDecimalOp("core.sub", t51, t52);
    let t40 = __kumiDecimalOp("core.mul:numeric", t29, t39);
    let t21 = __kumiDecimalOp("core.sub", t29, t40);
    arr53.push(t21);
  }
  return __kumiSerialize(arr53);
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
  let t51 = input["orders"];
  let acc64 = __kumiDecimal(0);
  for (let orders_i53 = 0; orders_i53 < t51.length; orders_i53++) {
    let orders_el52 = t51[orders_i53];
    let t54 = orders_el52["items"];
    let acc59 = 0;
    for (let items_i56 = 0; items_i56 < t54.length; items_i56++) {
      let items_el55 = t54[items_i56];
      let t57 = items_el55["quantity"];
      let t58 = items_el55["unit_price"];
      let t44 = t57 * t58;
      acc59 += t44;
    }
    let t60 = __kumiDecimal(orders_el52["shipping_cost"]);
    let t35 = __kumiDecimalOp("core.add", acc59, t60);
    let t61 = 1.0;
    let t62 = __kumiDecimal(input["global_discount_rate"]);
    let t47 = __kumiDecimalOp("core.sub", t61, t62);
    let t48 = __kumiDecimalOp("core.mul:numeric", t35, t47);
    let t63 = 0.15;
    let t50 = __kumiDecimalOp("core.mul:numeric", t48, t63);
    let t40 = __kumiDecimalOp("core.add", t48, t50);
    acc64 = __kumiDecimalOp("agg.sum", acc64, t40);
  }
  return __kumiSerialize(acc64);
}

export function _total_tax_collected(input) {
  let t52 = input["orders"];
  let acc65 = __kumiDecimal(0);
  for (let orders_i54 = 0; orders_i54 < t52.length; orders_i54++) {
    let orders_el53 = t52[orders_i54];
    let t55 = orders_el53["items"];
    let acc60 = 0;
    for (let items_i57 = 0; items_i57 < t55.length; items_i57++) {
      let items_el56 = t55[items_i57];
      let t58 = items_el56["quantity"];
      let t59 = items_el56["unit_price"];
      let t45 = t58 * t59;
      acc60 += t45;
    }
    let t61 = __kumiDecimal(orders_el53["shipping_cost"]);
    let t37 = __kumiDecimalOp("core.add", acc60, t61);
    let t62 = 1.0;
    let t63 = __kumiDecimal(input["global_discount_rate"]);
    let t48 = __kumiDecimalOp("core.sub", t62, t63);
    let t49 = __kumiDecimalOp("core.mul:numeric", t37, t48);
    let t64 = 0.15;
    let t51 = __kumiDecimalOp("core.mul:numeric", t49, t64);
    acc65 = __kumiDecimalOp("agg.sum", acc65, t51);
  }
  return __kumiSerialize(acc65);
}

export function _total_discount_given(input) {
  let t52 = input["orders"];
  let acc64 = __kumiDecimal(0);
  for (let orders_i54 = 0; orders_i54 < t52.length; orders_i54++) {
    let orders_el53 = t52[orders_i54];
    let t55 = orders_el53["items"];
    let acc60 = 0;
    for (let items_i57 = 0; items_i57 < t55.length; items_i57++) {
      let items_el56 = t55[items_i57];
      let t58 = items_el56["quantity"];
      let t59 = items_el56["unit_price"];
      let t47 = t58 * t59;
      acc60 += t47;
    }
    let t61 = __kumiDecimal(orders_el53["shipping_cost"]);
    let t39 = __kumiDecimalOp("core.add", acc60, t61);
    let t62 = 1.0;
    let t63 = __kumiDecimal(input["global_discount_rate"]);
    let t50 = __kumiDecimalOp("core.sub", t62, t63);
    let t51 = __kumiDecimalOp("core.mul:numeric", t39, t50);
    let t43 = __kumiDecimalOp("core.sub", t39, t51);
    acc64 = __kumiDecimalOp("agg.sum", acc64, t43);
  }
  return __kumiSerialize(acc64);
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t32 = input["orders"];
  let acc46 = 0;
  let acc47 = __kumiDecimal(0);
  let acc48 = __kumiDecimal(0);
  let acc49 = __kumiDecimal(0);
  let arr50 = [];
  let arr51 = [];
  let arr52 = [];
  let arr53 = [];
  let arr54 = [];
  let arr55 = [];
  for (let orders_i34 = 0; orders_i34 < t32.length; orders_i34++) {
    let orders_el33 = t32[orders_i34];
    let t35 = orders_el33["items"];
    let acc40 = 0;
    for (let items_i37 = 0; items_i37 < t35.length; items_i37++) {
      let items_el36 = t35[items_i37];
      let t38 = items_el36["quantity"];
      let t39 = items_el36["unit_price"];
      let t25 = t38 * t39;
      acc40 += t25;
    }
    arr50.push(acc40);
    let t41 = __kumiDecimal(orders_el33["shipping_cost"]);
    let t8 = __kumiDecimalOp("core.add", acc40, t41);
    arr51.push(t8);
    let t42 = 1.0;
    let t43 = __kumiDecimal(input["global_discount_rate"]);
    let t28 = __kumiDecimalOp("core.sub", t42, t43);
    let t29 = __kumiDecimalOp("core.mul:numeric", t8, t28);
    arr52.push(t29);
    let t44 = 0.15;
    let t31 = __kumiDecimalOp("core.mul:numeric", t29, t44);
    arr53.push(t31);
    let t13 = __kumiDecimalOp("core.add", t29, t31);
    arr54.push(t13);
    let t14 = __kumiDecimalOp("core.sub", t8, t29);
    arr55.push(t14);
    let t45 = orders_el33["id"];
    acc46 += 1;
    acc47 = __kumiDecimalOp("agg.sum", acc47, t13);
    acc48 = __kumiDecimalOp("agg.sum", acc48, t31);
    acc49 = __kumiDecimalOp("agg.sum", acc49, t14);
  }
  let joint_result = { "order_subtotals": arr50, "order_with_shipping": arr51, "order_discounted": arr52, "order_tax": arr53, "order_totals": arr54, "discount_per_order": arr55, "total_orders": acc46, "total_revenue": acc47, "total_tax_collected": acc48, "total_discount_given": acc49 };
  return __kumiSerialize(joint_result);
}

