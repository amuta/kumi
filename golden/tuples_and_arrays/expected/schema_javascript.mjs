const __kumiInputContract = {"points":{"kind":"array","element":{"kind":"hash","fields":{"x":{"kind":"integer"},"y":{"kind":"integer"}}}}};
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
export function _x_is_large(input) {
  let t7 = input["points"];
  let arr12 = [];
  for (let points_i9 = 0; points_i9 < t7.length; points_i9++) {
    let points_el8 = t7[points_i9];
    let t10 = points_el8["x"];
    let t11 = 100;
    let t6 = t10 > t11;
    arr12.push(t6);
  }
  return arr12;
}

export function _selected_value(input) {
  let t21 = input["points"];
  let arr27 = [];
  for (let points_i23 = 0; points_i23 < t21.length; points_i23++) {
    let points_el22 = t21[points_i23];
    let t24 = points_el22["x"];
    let t25 = 100;
    let t20 = t24 > t25;
    let t26 = points_el22["y"];
    let t14 = t20 ? t24 : t26;
    arr27.push(t14);
  }
  return arr27;
}

export function _final_value_per_point(input) {
  let t34 = input["points"];
  let arr40 = [];
  for (let points_i36 = 0; points_i36 < t34.length; points_i36++) {
    let points_el35 = t34[points_i36];
    let t37 = points_el35["x"];
    let t38 = 100;
    let t26 = t37 > t38;
    let t39 = points_el35["y"];
    let t33 = t26 ? t37 : t39;
    let acc0 = Math.max(t33, t37);
    arr40.push(acc0);
  }
  return arr40;
}

export function _grand_total(input) {
  let t36 = input["points"];
  let acc42 = 0;
  for (let points_i38 = 0; points_i38 < t36.length; points_i38++) {
    let points_el37 = t36[points_i38];
    let t39 = points_el37["x"];
    let t40 = 100;
    let t28 = t39 > t40;
    let t41 = points_el37["y"];
    let t35 = t28 ? t39 : t41;
    let acc0 = Math.max(t35, t39);
    acc42 += acc0;
  }
  return acc42;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t20 = input["points"];
  let acc26 = 0;
  let arr27 = [];
  let arr28 = [];
  for (let points_i22 = 0; points_i22 < t20.length; points_i22++) {
    let points_el21 = t20[points_i22];
    let t23 = points_el21["x"];
    let t24 = 100;
    let t6 = t23 > t24;
    let t25 = points_el21["y"];
    let t13 = t6 ? t23 : t25;
    arr27.push(t13);
    let acc0 = Math.max(t13, t23);
    arr28.push(acc0);
    acc26 += acc0;
  }
  let joint_result = { "selected_value": arr27, "final_value_per_point": arr28, "grand_total": acc26 };
  return joint_result;
}

