const __kumiInputContract = {"items":{"kind":"array","element":{"kind":"hash","fields":{"value":{"kind":"integer"}}}}};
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
export function _total_value(input) {
  let t5 = input["items"];
  let acc9 = 0;
  for (let items_i7 = 0; items_i7 < t5.length; items_i7++) {
    let items_el6 = t5[items_i7];
    let t8 = items_el6["value"];
    acc9 += t8;
  }
  return acc9;
}

export function _half_total(input) {
  let t12 = input["items"];
  let acc16 = 0;
  for (let items_i14 = 0; items_i14 < t12.length; items_i14++) {
    let items_el13 = t12[items_i14];
    let t15 = items_el13["value"];
    acc16 += t15;
  }
  let t17 = 0.5;
  let t7 = acc16 * t17;
  return t7;
}

export function _high_value_sum(input) {
  let t27 = input["items"];
  let acc31 = 0;
  for (let items_i29 = 0; items_i29 < t27.length; items_i29++) {
    let items_el28 = t27[items_i29];
    let t30 = items_el28["value"];
    acc31 += t30;
  }
  let t32 = 0.5;
  let t26 = acc31 * t32;
  let acc37 = 0;
  for (let items_i34 = 0; items_i34 < t27.length; items_i34++) {
    let items_el33 = t27[items_i34];
    let t35 = items_el33["value"];
    let t13 = t35 > t26;
    let t36 = 0;
    let t19 = t13 ? t35 : t36;
    acc37 += t19;
  }
  return acc37;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t19 = input["items"];
  let acc23 = 0;
  for (let items_i21 = 0; items_i21 < t19.length; items_i21++) {
    let items_el20 = t19[items_i21];
    let t22 = items_el20["value"];
    acc23 += t22;
  }
  let t24 = 0.5;
  let t6 = acc23 * t24;
  let acc29 = 0;
  for (let items_i26 = 0; items_i26 < t19.length; items_i26++) {
    let items_el25 = t19[items_i26];
    let t27 = items_el25["value"];
    let t11 = t27 > t6;
    let t28 = 0;
    let t17 = t11 ? t27 : t28;
    acc29 += t17;
  }
  let joint_result = { "total_value": acc23, "half_total": t6, "high_value_sum": acc29 };
  return joint_result;
}

