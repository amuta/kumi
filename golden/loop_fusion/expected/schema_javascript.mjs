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
  let t21 = input["departments"];
  let arr32 = [];
  for (let departments_i23 = 0; departments_i23 < t21.length; departments_i23++) {
    let departments_el22 = t21[departments_i23];
    let t24 = departments_el22["employees"];
    let acc31 = 0;
    for (let employees_i26 = 0; employees_i26 < t24.length; employees_i26++) {
      let employees_el25 = t24[employees_i26];
      let t27 = employees_el25["role"];
      let t28 = "manager";
      let t14 = t27 === t28;
      let t29 = 1;
      let t30 = 0;
      let t19 = t14 ? t29 : t30;
      acc31 += t19;
    }
    arr32.push(acc31);
  }
  return arr32;
}

export function _department_summary(input) {
  let t47 = input["departments"];
  let arr61 = [];
  for (let departments_i49 = 0; departments_i49 < t47.length; departments_i49++) {
    let departments_el48 = t47[departments_i49];
    let t50 = departments_el48["employees"];
    let acc54 = 0;
    let acc59 = 0;
    for (let employees_i52 = 0; employees_i52 < t50.length; employees_i52++) {
      let employees_el51 = t50[employees_i52];
      let t53 = employees_el51["salary"];
      acc54 += t53;
      let t55 = employees_el51["role"];
      let t56 = "manager";
      let t40 = t55 === t56;
      let t57 = 1;
      let t58 = 0;
      let t45 = t40 ? t57 : t58;
      acc59 += t45;
    }
    let t60 = departments_el48["name"];
    let t26 = { "name": t60, "total_payroll": acc54, "manager_count": acc59 };
    arr61.push(t26);
  }
  return arr61;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t25 = input["departments"];
  let arr39 = [];
  let arr40 = [];
  let arr41 = [];
  for (let departments_i27 = 0; departments_i27 < t25.length; departments_i27++) {
    let departments_el26 = t25[departments_i27];
    let t28 = departments_el26["employees"];
    let acc32 = 0;
    let acc37 = 0;
    for (let employees_i30 = 0; employees_i30 < t28.length; employees_i30++) {
      let employees_el29 = t28[employees_i30];
      let t31 = employees_el29["salary"];
      acc32 += t31;
      let t33 = employees_el29["role"];
      let t34 = "manager";
      let t14 = t33 === t34;
      let t35 = 1;
      let t36 = 0;
      let t19 = t14 ? t35 : t36;
      acc37 += t19;
    }
    arr39.push(acc32);
    arr40.push(acc37);
    let t38 = departments_el26["name"];
    let t24 = { "name": t38, "total_payroll": acc32, "manager_count": acc37 };
    arr41.push(t24);
  }
  let joint_result = { "total_payroll": arr39, "manager_count": arr40, "department_summary": arr41 };
  return joint_result;
}

