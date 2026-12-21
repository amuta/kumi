const __kumiInputContract = {"count":{"kind":"integer"},"weight":{"kind":"float"},"price_text":{"kind":"string"},"rate_text":{"kind":"string"},"amounts":{"kind":"array","element":{"kind":"hash","fields":{"value":{"kind":"string"}}}}};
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
export function _price(input) {
  let t3 = input["price_text"];
  let t2 = __kumiDecimalOp("core.to_decimal", t3);
  return __kumiSerialize(t2);
}

export function _rate(input) {
  let t5 = input["rate_text"];
  let t4 = __kumiDecimalOp("core.to_decimal", t5);
  return __kumiSerialize(t4);
}

export function _int_times_float(input) {
  let t8 = input["count"];
  let t9 = input["weight"];
  let t7 = t8 * t9;
  return __kumiSerialize(t7);
}

export function _decimal_times_int(input) {
  let t13 = input["price_text"];
  let t12 = __kumiDecimalOp("core.to_decimal", t13);
  let t14 = input["count"];
  let t10 = __kumiDecimalOp("core.mul:numeric", t12, t14);
  return __kumiSerialize(t10);
}

export function _decimal_plus_float(input) {
  let t16 = input["price_text"];
  let t15 = __kumiDecimalOp("core.to_decimal", t16);
  let t17 = input["weight"];
  let t13 = __kumiDecimalOp("core.add", t15, t17);
  return __kumiSerialize(t13);
}

export function _float_plus_int(input) {
  let t17 = input["weight"];
  let t18 = input["count"];
  let t16 = t17 + t18;
  return __kumiSerialize(t16);
}

export function _amount_values(input) {
  let t21 = input["amounts"];
  let arr25 = [];
  for (let amounts_i23 = 0; amounts_i23 < t21.length; amounts_i23++) {
    let amounts_el22 = t21[amounts_i23];
    let t24 = amounts_el22["value"];
    let t20 = __kumiDecimalOp("core.to_decimal", t24);
    arr25.push(t20);
  }
  return __kumiSerialize(arr25);
}

export function _scaled_amounts(input) {
  let t31 = input["amounts"];
  let t35 = input["rate_text"];
  let t30 = __kumiDecimalOp("core.to_decimal", t35);
  let arr40 = [];
  for (let amounts_i33 = 0; amounts_i33 < t31.length; amounts_i33++) {
    let amounts_el32 = t31[amounts_i33];
    let t34 = amounts_el32["value"];
    let t28 = __kumiDecimalOp("core.to_decimal", t34);
    let t24 = __kumiDecimalOp("core.mul:numeric", t28, t30);
    arr40.push(t24);
  }
  return __kumiSerialize(arr40);
}

export function _total_scaled(input) {
  let t35 = input["amounts"];
  let t39 = input["rate_text"];
  let t32 = __kumiDecimalOp("core.to_decimal", t39);
  let acc44 = __kumiDecimal(0);
  for (let amounts_i37 = 0; amounts_i37 < t35.length; amounts_i37++) {
    let amounts_el36 = t35[amounts_i37];
    let t38 = amounts_el36["value"];
    let t30 = __kumiDecimalOp("core.to_decimal", t38);
    let t34 = __kumiDecimalOp("core.mul:numeric", t30, t32);
    acc44 = __kumiDecimalOp("agg.sum", acc44, t34);
  }
  return __kumiSerialize(acc44);
}

export function _amount_count(input) {
  let t29 = input["amounts"];
  let t28 = t29.length;
  return __kumiSerialize(t28);
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t24 = input["count"];
  let t25 = input["weight"];
  let t3 = t24 * t25;
  let t26 = input["price_text"];
  let t5 = __kumiDecimalOp("core.to_decimal", t26);
  let t7 = __kumiDecimalOp("core.mul:numeric", t5, t24);
  let t9 = __kumiDecimalOp("core.add", t5, t25);
  let t12 = t25 + t24;
  let t27 = input["amounts"];
  let t31 = input["rate_text"];
  let t18 = __kumiDecimalOp("core.to_decimal", t31);
  let acc36 = __kumiDecimal(0);
  let arr38 = [];
  for (let amounts_i29 = 0; amounts_i29 < t27.length; amounts_i29++) {
    let amounts_el28 = t27[amounts_i29];
    let t30 = amounts_el28["value"];
    let t16 = __kumiDecimalOp("core.to_decimal", t30);
    let t20 = __kumiDecimalOp("core.mul:numeric", t16, t18);
    arr38.push(t20);
    acc36 = __kumiDecimalOp("agg.sum", acc36, t20);
  }
  let t37 = input["amounts"];
  let t23 = t37.length;
  let joint_result = { "int_times_float": t3, "decimal_times_int": t7, "decimal_plus_float": t9, "float_plus_int": t12, "scaled_amounts": arr38, "total_scaled": acc36, "amount_count": t23 };
  return __kumiSerialize(joint_result);
}

