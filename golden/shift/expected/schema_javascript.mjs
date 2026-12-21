const __kumiInputContract = {"cells":{"kind":"array","element":{"kind":"integer"}}};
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
export function _shift_right_zero(input) {
  let t4 = input["cells"];
  let arr12 = [];
  for (let cells_i6 = 0; cells_i6 < t4.length; cells_i6++) {
    let cells_el5 = t4[cells_i6];
    let t7 = input["cells"];
    let t8 = t7.length;
    let t9 = t7[Math.min(Math.max(cells_i6 - (1), 0), t8 - 1)];
    let t10_j = cells_i6 - (1);
    let t10 = t10_j >= 0 && t10_j < t8;
    let t11 = 0;
    let t1 = t10 ? t9 : t11;
    arr12.push(t1);
  }
  return arr12;
}

export function _shift_left_zero(input) {
  let t7 = input["cells"];
  let arr15 = [];
  for (let cells_i9 = 0; cells_i9 < t7.length; cells_i9++) {
    let cells_el8 = t7[cells_i9];
    let t10 = input["cells"];
    let t11 = t10.length;
    let t12 = t10[Math.min(Math.max(cells_i9 - (-1), 0), t11 - 1)];
    let t13_j = cells_i9 - (-1);
    let t13 = t13_j >= 0 && t13_j < t11;
    let t14 = 0;
    let t4 = t13 ? t12 : t14;
    arr15.push(t4);
  }
  return arr15;
}

export function _shift_right_clamp(input) {
  let t10 = input["cells"];
  let arr16 = [];
  for (let cells_i12 = 0; cells_i12 < t10.length; cells_i12++) {
    let cells_el11 = t10[cells_i12];
    let t13 = input["cells"];
    let t14 = t13.length;
    let t15 = t13[Math.min(Math.max(cells_i12 - (1), 0), t14 - 1)];
    arr16.push(t15);
  }
  return arr16;
}

export function _shift_left_clamp(input) {
  let t13 = input["cells"];
  let arr19 = [];
  for (let cells_i15 = 0; cells_i15 < t13.length; cells_i15++) {
    let cells_el14 = t13[cells_i15];
    let t16 = input["cells"];
    let t17 = t16.length;
    let t18 = t16[Math.min(Math.max(cells_i15 - (-1), 0), t17 - 1)];
    arr19.push(t18);
  }
  return arr19;
}

export function _shift_right_wrap(input) {
  let t16 = input["cells"];
  let arr22 = [];
  for (let cells_i18 = 0; cells_i18 < t16.length; cells_i18++) {
    let cells_el17 = t16[cells_i18];
    let t19 = input["cells"];
    let t20 = t19.length;
    let t21 = t19[(((cells_i18 - (1)) % t20) + t20) % t20];
    arr22.push(t21);
  }
  return arr22;
}

export function _shift_left_wrap(input) {
  let t19 = input["cells"];
  let arr25 = [];
  for (let cells_i21 = 0; cells_i21 < t19.length; cells_i21++) {
    let cells_el20 = t19[cells_i21];
    let t22 = input["cells"];
    let t23 = t22.length;
    let t24 = t22[(((cells_i21 - (-1)) % t23) + t23) % t23];
    arr25.push(t24);
  }
  return arr25;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t19 = input["cells"];
  let arr34 = [];
  let arr35 = [];
  let arr36 = [];
  let arr37 = [];
  let arr38 = [];
  let arr39 = [];
  for (let cells_i21 = 0; cells_i21 < t19.length; cells_i21++) {
    let cells_el20 = t19[cells_i21];
    let t22 = input["cells"];
    let t23 = t22.length;
    let t24 = t22[Math.min(Math.max(cells_i21 - (1), 0), t23 - 1)];
    let t25_j = cells_i21 - (1);
    let t25 = t25_j >= 0 && t25_j < t23;
    let t26 = 0;
    let t3 = t25 ? t24 : t26;
    arr34.push(t3);
    let t27 = t22[Math.min(Math.max(cells_i21 - (-1), 0), t23 - 1)];
    let t28_j = cells_i21 - (-1);
    let t28 = t28_j >= 0 && t28_j < t23;
    let t29 = 0;
    let t6 = t28 ? t27 : t29;
    arr35.push(t6);
    let t30 = t22[Math.min(Math.max(cells_i21 - (1), 0), t23 - 1)];
    arr36.push(t30);
    let t31 = t22[Math.min(Math.max(cells_i21 - (-1), 0), t23 - 1)];
    arr37.push(t31);
    let t32 = t22[(((cells_i21 - (1)) % t23) + t23) % t23];
    arr38.push(t32);
    let t33 = t22[(((cells_i21 - (-1)) % t23) + t23) % t23];
    arr39.push(t33);
  }
  let joint_result = { "shift_right_zero": arr34, "shift_left_zero": arr35, "shift_right_clamp": arr36, "shift_left_clamp": arr37, "shift_right_wrap": arr38, "shift_left_wrap": arr39 };
  return joint_result;
}

