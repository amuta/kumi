const __kumiInputContract = {"items":{"kind":"array","element":{"kind":"hash","fields":{"price":{"kind":"float"},"quantity":{"kind":"integer"},"category":{"kind":"string"}}}},"tax_rate":{"kind":"float"}};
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
export function _subtotals(input) {
  let t8 = input["items"];
  let arr13 = [];
  for (let items_i10 = 0; items_i10 < t8.length; items_i10++) {
    let items_el9 = t8[items_i10];
    let t11 = items_el9["price"];
    let t12 = items_el9["quantity"];
    let t7 = t11 * t12;
    arr13.push(t7);
  }
  return arr13;
}

export function _discounted_price(input) {
  let t14 = input["items"];
  let arr19 = [];
  for (let items_i16 = 0; items_i16 < t14.length; items_i16++) {
    let items_el15 = t14[items_i16];
    let t17 = items_el15["price"];
    let t18 = 0.9;
    let t13 = t17 * t18;
    arr19.push(t13);
  }
  return arr19;
}

export function _is_valid_quantity(input) {
  let t20 = input["items"];
  let arr25 = [];
  for (let items_i22 = 0; items_i22 < t20.length; items_i22++) {
    let items_el21 = t20[items_i22];
    let t23 = items_el21["quantity"];
    let t24 = 0;
    let t19 = t23 > t24;
    arr25.push(t19);
  }
  return arr25;
}

export function _expensive_items(input) {
  let t26 = input["items"];
  let arr31 = [];
  for (let items_i28 = 0; items_i28 < t26.length; items_i28++) {
    let items_el27 = t26[items_i28];
    let t29 = items_el27["price"];
    let t30 = 100.0;
    let t25 = t29 > t30;
    arr31.push(t25);
  }
  return arr31;
}

export function _electronics(input) {
  let t32 = input["items"];
  let arr37 = [];
  for (let items_i34 = 0; items_i34 < t32.length; items_i34++) {
    let items_el33 = t32[items_i34];
    let t35 = items_el33["category"];
    let t36 = "electronics";
    let t31 = t35 === t36;
    arr37.push(t31);
  }
  return arr37;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t20 = input["items"];
  let arr27 = [];
  let arr28 = [];
  let arr29 = [];
  for (let items_i22 = 0; items_i22 < t20.length; items_i22++) {
    let items_el21 = t20[items_i22];
    let t23 = items_el21["price"];
    let t24 = items_el21["quantity"];
    let t7 = t23 * t24;
    arr27.push(t7);
    let t25 = 0.9;
    let t13 = t23 * t25;
    arr28.push(t13);
    let t26 = 0;
    let t19 = t24 > t26;
    arr29.push(t19);
  }
  let joint_result = { "subtotals": arr27, "discounted_price": arr28, "is_valid_quantity": arr29 };
  return joint_result;
}

