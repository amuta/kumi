const __kumiInputContract = {"items":{"kind":"array","element":{"kind":"hash","fields":{"price":{"kind":"float"},"qty":{"kind":"integer"}}}}};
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
export function _times_one(input) {
  let t7 = input["items"];
  let arr12 = [];
  for (let items_i9 = 0; items_i9 < t7.length; items_i9++) {
    let items_el8 = t7[items_i9];
    let t10 = items_el8["price"];
    let t11 = 1.0;
    let t6 = t10 * t11;
    arr12.push(t6);
  }
  return arr12;
}

export function _div_one(input) {
  let t13 = input["items"];
  let arr18 = [];
  for (let items_i15 = 0; items_i15 < t13.length; items_i15++) {
    let items_el14 = t13[items_i15];
    let t16 = items_el14["price"];
    let t17 = 1.0;
    let t12 = t16 / t17;
    arr18.push(t12);
  }
  return arr18;
}

export function _sub_zero(input) {
  let t19 = input["items"];
  let arr24 = [];
  for (let items_i21 = 0; items_i21 < t19.length; items_i21++) {
    let items_el20 = t19[items_i21];
    let t22 = items_el20["price"];
    let t23 = 0.0;
    let t18 = t22 - t23;
    arr24.push(t18);
  }
  return arr24;
}

export function _plus_zero(input) {
  let t25 = input["items"];
  let arr30 = [];
  for (let items_i27 = 0; items_i27 < t25.length; items_i27++) {
    let items_el26 = t25[items_i27];
    let t28 = items_el26["qty"];
    let t29 = 0;
    let t24 = t28 + t29;
    arr30.push(t24);
  }
  return arr30;
}

export function _mul_zero(input) {
  let t31 = input["items"];
  let arr36 = [];
  for (let items_i33 = 0; items_i33 < t31.length; items_i33++) {
    let items_el32 = t31[items_i33];
    let t34 = items_el32["qty"];
    let t35 = 0;
    let t30 = t34 * t35;
    arr36.push(t30);
  }
  return arr36;
}

export function _price_check(input) {
  let t40 = input["items"];
  let acc44 = 0.0;
  for (let items_i42 = 0; items_i42 < t40.length; items_i42++) {
    let items_el41 = t40[items_i42];
    let t43 = items_el41["price"];
    let t33 = t43 + t43;
    let t35 = t33 - t43;
    acc44 += t35;
  }
  return acc44;
}

export function _qty_check(input) {
  let t44 = input["items"];
  let acc48 = 0;
  for (let items_i46 = 0; items_i46 < t44.length; items_i46++) {
    let items_el45 = t44[items_i46];
    let t47 = items_el45["qty"];
    acc48 += t47;
  }
  return acc48;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t36 = input["items"];
  let acc40 = 0.0;
  let acc42 = 0;
  for (let items_i38 = 0; items_i38 < t36.length; items_i38++) {
    let items_el37 = t36[items_i38];
    let t39 = items_el37["price"];
    let t13 = t39 + t39;
    let t20 = t13 - t39;
    acc40 += t20;
    let t41 = items_el37["qty"];
    acc42 += t41;
  }
  let joint_result = { "price_check": acc40, "qty_check": acc42 };
  return joint_result;
}

