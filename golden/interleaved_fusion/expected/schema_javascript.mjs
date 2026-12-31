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

export function _payroll_tax(input) {
  let t17 = input["departments"];
  let arr26 = [];
  for (let departments_i19 = 0; departments_i19 < t17.length; departments_i19++) {
    let departments_el18 = t17[departments_i19];
    let t20 = departments_el18["employees"];
    let acc24 = 0;
    for (let employees_i22 = 0; employees_i22 < t20.length; employees_i22++) {
      let employees_el21 = t20[employees_i22];
      let t23 = employees_el21["salary"];
      acc24 += t23;
    }
    let t25 = 0.15;
    let t10 = acc24 * t25;
    arr26.push(t10);
  }
  return arr26;
}

export function _manager_count(input) {
  let t23 = input["departments"];
  let arr33 = [];
  for (let departments_i25 = 0; departments_i25 < t23.length; departments_i25++) {
    let departments_el24 = t23[departments_i25];
    let t26 = departments_el24["employees"];
    let acc32 = 0;
    for (let employees_i28 = 0; employees_i28 < t26.length; employees_i28++) {
      let employees_el27 = t26[employees_i28];
      let t29 = employees_el27["role"];
      let t30 = "manager";
      let t20 = t29 === t30;
      if (t20) {
        let t31 = 1;
        acc32 += 1;
      }
    }
    arr33.push(acc32);
  }
  return arr33;
}

export function _department_summary(input) {
  let t51 = input["departments"];
  let arr67 = [];
  for (let departments_i53 = 0; departments_i53 < t51.length; departments_i53++) {
    let departments_el52 = t51[departments_i53];
    let t54 = departments_el52["employees"];
    let acc58 = 0;
    for (let employees_i56 = 0; employees_i56 < t54.length; employees_i56++) {
      let employees_el55 = t54[employees_i56];
      let t57 = employees_el55["salary"];
      acc58 += t57;
    }
    let t59 = 0.15;
    let t38 = acc58 * t59;
    let acc65 = 0;
    for (let employees_i61 = 0; employees_i61 < t54.length; employees_i61++) {
      let employees_el60 = t54[employees_i61];
      let t62 = employees_el60["role"];
      let t63 = "manager";
      let t48 = t62 === t63;
      if (t48) {
        let t64 = 1;
        acc65 += 1;
      }
    }
    let t66 = departments_el52["name"];
    let t29 = { "name": t66, "payroll": acc58, "tax": t38, "managers": acc65 };
    arr67.push(t29);
  }
  return arr67;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t26 = input["departments"];
  let arr42 = [];
  let arr43 = [];
  let arr44 = [];
  let arr45 = [];
  for (let departments_i28 = 0; departments_i28 < t26.length; departments_i28++) {
    let departments_el27 = t26[departments_i28];
    let t29 = departments_el27["employees"];
    let acc33 = 0;
    for (let employees_i31 = 0; employees_i31 < t29.length; employees_i31++) {
      let employees_el30 = t29[employees_i31];
      let t32 = employees_el30["salary"];
      acc33 += t32;
    }
    arr42.push(acc33);
    let t34 = 0.15;
    let t9 = acc33 * t34;
    arr43.push(t9);
    let acc40 = 0;
    for (let employees_i36 = 0; employees_i36 < t29.length; employees_i36++) {
      let employees_el35 = t29[employees_i36];
      let t37 = employees_el35["role"];
      let t38 = "manager";
      let t19 = t37 === t38;
      if (t19) {
        let t39 = 1;
        acc40 += 1;
      }
    }
    arr44.push(acc40);
    let t41 = departments_el27["name"];
    let t25 = { "name": t41, "payroll": acc33, "tax": t9, "managers": acc40 };
    arr45.push(t25);
  }
  let joint_result = { "total_payroll": arr42, "payroll_tax": arr43, "manager_count": arr44, "department_summary": arr45 };
  return joint_result;
}

