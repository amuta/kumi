const __kumiInputContract = {"departments":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"},"employees":{"kind":"array","element":{"kind":"hash","fields":{"salary":{"kind":"integer"},"role":{"kind":"string"}}}}}}}};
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
export function _total_payroll(input) {
  let t7 = input["departments"];
  let arr15 = [];
  for (let departments_i9 = 0; departments_i9 < t7.length; departments_i9++) {
    let departments_el8 = t7[departments_i9];
    let t10 = departments_el8["employees"];
    let acc14 = 0;
    for (let employees_i12 = 0; employees_i12 < t10.length; employees_i12++) {
      let employees_el11 = t10[employees_i12];
      let t13 = employees_el11["salary"];
      acc14 += t13;
    }
    arr15.push(acc14);
  }
  return arr15;
}

export function _manager_count(input) {
  let t19 = input["departments"];
  let arr29 = [];
  for (let departments_i21 = 0; departments_i21 < t19.length; departments_i21++) {
    let departments_el20 = t19[departments_i21];
    let t22 = departments_el20["employees"];
    let acc28 = 0;
    for (let employees_i24 = 0; employees_i24 < t22.length; employees_i24++) {
      let employees_el23 = t22[employees_i24];
      let t25 = employees_el23["role"];
      let t26 = "manager";
      let t16 = t25 === t26;
      if (t16) {
        let t27 = 1;
        acc28 += 1;
      }
    }
    arr29.push(acc28);
  }
  return arr29;
}

export function _department_summary(input) {
  let t43 = input["departments"];
  let arr56 = [];
  for (let departments_i45 = 0; departments_i45 < t43.length; departments_i45++) {
    let departments_el44 = t43[departments_i45];
    let t46 = departments_el44["employees"];
    let acc50 = 0;
    let acc54 = 0;
    for (let employees_i48 = 0; employees_i48 < t46.length; employees_i48++) {
      let employees_el47 = t46[employees_i48];
      let t49 = employees_el47["salary"];
      acc50 += t49;
      let t51 = employees_el47["role"];
      let t52 = "manager";
      let t40 = t51 === t52;
      if (t40) {
        let t53 = 1;
        acc54 += 1;
      }
    }
    let t55 = departments_el44["name"];
    let t24 = { "name": t55, "total_payroll": acc50, "manager_count": acc54 };
    arr56.push(t24);
  }
  return arr56;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t23 = input["departments"];
  let arr36 = [];
  let arr37 = [];
  let arr38 = [];
  for (let departments_i25 = 0; departments_i25 < t23.length; departments_i25++) {
    let departments_el24 = t23[departments_i25];
    let t26 = departments_el24["employees"];
    let acc30 = 0;
    let acc34 = 0;
    for (let employees_i28 = 0; employees_i28 < t26.length; employees_i28++) {
      let employees_el27 = t26[employees_i28];
      let t29 = employees_el27["salary"];
      acc30 += t29;
      let t31 = employees_el27["role"];
      let t32 = "manager";
      let t16 = t31 === t32;
      if (t16) {
        let t33 = 1;
        acc34 += 1;
      }
    }
    arr36.push(acc30);
    arr37.push(acc34);
    let t35 = departments_el24["name"];
    let t22 = { "name": t35, "total_payroll": acc30, "manager_count": acc34 };
    arr38.push(t22);
  }
  let joint_result = { "total_payroll": arr36, "manager_count": arr37, "department_summary": arr38 };
  return joint_result;
}

