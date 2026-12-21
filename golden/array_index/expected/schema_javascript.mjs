const __kumiInputContract = {"x":{"kind":"array","element":{"kind":"array","element":{"kind":"integer"}}}};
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
export function _W(input) {
  let t4 = input["x"];
  let arr7 = [];
  for (let x_i6 = 0; x_i6 < t4.length; x_i6++) {
    let x_el5 = t4[x_i6];
    let t3 = x_el5.length;
    arr7.push(t3);
  }
  return arr7;
}

export function _box(input) {
  let t13 = input["x"];
  let arr18 = [];
  for (let x_i15 = 0; x_i15 < t13.length; x_i15++) {
    let x_el14 = t13[x_i15];
    let t12 = x_el14.length;
    let t6 = x_i15 * t12;
    let arr19 = [];
    for (let y_i17 = 0; y_i17 < x_el14.length; y_i17++) {
      let y_el16 = x_el14[y_i17];
      let t9 = t6 + y_i17;
      arr19.push(t9);
    }
    arr18.push(arr19);
  }
  return arr18;
}

export function _col_major(input) {
  let t18 = input["x"];
  let t12 = t18.length;
  let t19 = input["x"];
  let arr24 = [];
  for (let x_i21 = 0; x_i21 < t19.length; x_i21++) {
    let x_el20 = t19[x_i21];
    let arr25 = [];
    for (let y_i23 = 0; y_i23 < x_el20.length; y_i23++) {
      let y_el22 = x_el20[y_i23];
      let t14 = y_i23 * t12;
      let t17 = t14 + x_i21;
      arr25.push(t17);
    }
    arr24.push(arr25);
  }
  return arr24;
}

export function _sum_ij(input) {
  let t22 = input["x"];
  let arr27 = [];
  for (let x_i24 = 0; x_i24 < t22.length; x_i24++) {
    let x_el23 = t22[x_i24];
    let arr28 = [];
    for (let y_i26 = 0; y_i26 < x_el23.length; y_i26++) {
      let y_el25 = x_el23[y_i26];
      let t21 = x_i24 + y_i26;
      arr28.push(t21);
    }
    arr27.push(arr28);
  }
  return arr27;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t21 = input["x"];
  let arr31 = [];
  let t26 = input["x"];
  let t11 = t26.length;
  let arr33 = [];
  let arr35 = [];
  for (let x_i23 = 0; x_i23 < t21.length; x_i23++) {
    let x_el22 = t21[x_i23];
    let t4 = x_el22.length;
    let t5 = x_i23 * t4;
    let arr32 = [];
    for (let y_i25 = 0; y_i25 < x_el22.length; y_i25++) {
      let y_el24 = x_el22[y_i25];
      let t8 = t5 + y_i25;
      arr32.push(t8);
    }
    arr31.push(arr32);
    let arr34 = [];
    let arr36 = [];
    for (let y_i30 = 0; y_i30 < x_el22.length; y_i30++) {
      let y_el29 = x_el22[y_i30];
      let t13 = y_i30 * t11;
      let t16 = t13 + x_i23;
      arr34.push(t16);
      let t20 = x_i23 + y_i30;
      arr36.push(t20);
    }
    arr35.push(arr36);
    arr33.push(arr34);
  }
  let joint_result = { "box": arr31, "col_major": arr33, "sum_ij": arr35 };
  return joint_result;
}

