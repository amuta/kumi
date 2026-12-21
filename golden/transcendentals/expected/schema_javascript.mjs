const __kumiInputContract = {"xs":{"kind":"array","element":{"kind":"hash","fields":{"v":{"kind":"float"}}}}};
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
export function _e(input) {
  let t5 = input["xs"];
  let arr9 = [];
  for (let xs_i7 = 0; xs_i7 < t5.length; xs_i7++) {
    let xs_el6 = t5[xs_i7];
    let t8 = xs_el6["v"];
    let t4 = Math.exp(t8);
    arr9.push(t4);
  }
  return arr9;
}

export function _l(input) {
  let t9 = input["xs"];
  let arr13 = [];
  for (let xs_i11 = 0; xs_i11 < t9.length; xs_i11++) {
    let xs_el10 = t9[xs_i11];
    let t12 = xs_el10["v"];
    let t8 = Math.log(t12);
    arr13.push(t8);
  }
  return arr13;
}

export function _t(input) {
  let t13 = input["xs"];
  let arr17 = [];
  for (let xs_i15 = 0; xs_i15 < t13.length; xs_i15++) {
    let xs_el14 = t13[xs_i15];
    let t16 = xs_el14["v"];
    let t12 = Math.tanh(t16);
    arr17.push(t12);
  }
  return arr17;
}

export function _neg(input) {
  let t19 = input["xs"];
  let arr24 = [];
  for (let xs_i21 = 0; xs_i21 < t19.length; xs_i21++) {
    let xs_el20 = t19[xs_i21];
    let t22 = 0.0;
    let t23 = xs_el20["v"];
    let t18 = t22 - t23;
    arr24.push(t18);
  }
  return arr24;
}

export function _sigmoid(input) {
  let t33 = input["xs"];
  let arr39 = [];
  for (let xs_i35 = 0; xs_i35 < t33.length; xs_i35++) {
    let xs_el34 = t33[xs_i35];
    let t36 = 0.0;
    let t37 = xs_el34["v"];
    let t32 = t36 - t37;
    let t24 = Math.exp(t32);
    let t38 = 1.0;
    let t25 = t38 + t24;
    let t26 = t38 / t25;
    arr39.push(t26);
  }
  return arr39;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t26 = input["xs"];
  let arr32 = [];
  let arr33 = [];
  let arr34 = [];
  let arr35 = [];
  for (let xs_i28 = 0; xs_i28 < t26.length; xs_i28++) {
    let xs_el27 = t26[xs_i28];
    let t29 = xs_el27["v"];
    let t4 = Math.exp(t29);
    arr32.push(t4);
    let t8 = Math.log(t29);
    arr33.push(t8);
    let t12 = Math.tanh(t29);
    arr34.push(t12);
    let t30 = 0.0;
    let t22 = t30 - t29;
    let t23 = Math.exp(t22);
    let t31 = 1.0;
    let t24 = t31 + t23;
    let t25 = t31 / t24;
    arr35.push(t25);
  }
  let joint_result = { "e": arr32, "l": arr33, "t": arr34, "sigmoid": arr35 };
  return joint_result;
}

