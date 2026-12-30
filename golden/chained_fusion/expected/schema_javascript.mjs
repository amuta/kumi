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

export function _senior_employee_count(input) {
  let t35 = input["departments"];
  let arr46 = [];
  for (let departments_i37 = 0; departments_i37 < t35.length; departments_i37++) {
    let departments_el36 = t35[departments_i37];
    let t38 = departments_el36["employees"];
    let acc45 = 0;
    for (let employees_i40 = 0; employees_i40 < t38.length; employees_i40++) {
      let employees_el39 = t38[employees_i40];
      let t41 = employees_el39["role"];
      let t42 = "senior";
      let t28 = t41 === t42;
      let t43 = 1;
      let t44 = 0;
      let t33 = t28 ? t43 : t44;
      acc45 += t33;
    }
    arr46.push(acc45);
  }
  return arr46;
}

export function _max_salary(input) {
  let t41 = input["departments"];
  let arr49 = [];
  for (let departments_i43 = 0; departments_i43 < t41.length; departments_i43++) {
    let departments_el42 = t41[departments_i43];
    let t44 = departments_el42["employees"];
    let acc48 = null;
    for (let employees_i46 = 0; employees_i46 < t44.length; employees_i46++) {
      let employees_el45 = t44[employees_i46];
      let t47 = employees_el45["salary"];
      if (acc48 === null) {
        acc48 = t47;
      } else if (t47 !== null) {
        acc48 = (t47 !== null && (acc48 === null || t47 > acc48)) ? t47 : acc48;
      }
    }
    arr49.push(acc48);
  }
  return arr49;
}

export function _department_summary(input) {
  let t89 = input["departments"];
  let arr106 = [];
  for (let departments_i91 = 0; departments_i91 < t89.length; departments_i91++) {
    let departments_el90 = t89[departments_i91];
    let t92 = departments_el90["employees"];
    let acc96 = 0;
    let acc101 = 0;
    let acc103 = 0;
    let acc104 = null;
    for (let employees_i94 = 0; employees_i94 < t92.length; employees_i94++) {
      let employees_el93 = t92[employees_i94];
      let t95 = employees_el93["salary"];
      acc96 += t95;
      let t97 = employees_el93["role"];
      let t98 = "manager";
      let t62 = t97 === t98;
      let t99 = 1;
      let t100 = 0;
      let t67 = t62 ? t99 : t100;
      acc101 += t67;
      let t102 = "senior";
      let t76 = t97 === t102;
      let t81 = t76 ? t99 : t100;
      acc103 += t81;
      if (acc104 === null) {
        acc104 = t95;
      } else if (t95 !== null) {
        acc104 = (t95 !== null && (acc104 === null || t95 > acc104)) ? t95 : acc104;
      }
    }
    let t105 = departments_el90["name"];
    let t48 = { "name": t105, "total_payroll": acc96, "manager_count": acc101, "senior_count": acc103, "top_salary": acc104 };
    arr106.push(t48);
  }
  return arr106;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t45 = input["departments"];
  let arr62 = [];
  let arr63 = [];
  let arr64 = [];
  let arr65 = [];
  let arr66 = [];
  for (let departments_i47 = 0; departments_i47 < t45.length; departments_i47++) {
    let departments_el46 = t45[departments_i47];
    let t48 = departments_el46["employees"];
    let acc52 = 0;
    let acc57 = 0;
    let acc59 = 0;
    let acc60 = null;
    for (let employees_i50 = 0; employees_i50 < t48.length; employees_i50++) {
      let employees_el49 = t48[employees_i50];
      let t51 = employees_el49["salary"];
      acc52 += t51;
      let t53 = employees_el49["role"];
      let t54 = "manager";
      let t14 = t53 === t54;
      let t55 = 1;
      let t56 = 0;
      let t19 = t14 ? t55 : t56;
      acc57 += t19;
      let t58 = "senior";
      let t28 = t53 === t58;
      let t33 = t28 ? t55 : t56;
      acc59 += t33;
      if (acc60 === null) {
        acc60 = t51;
      } else if (t51 !== null) {
        acc60 = (t51 !== null && (acc60 === null || t51 > acc60)) ? t51 : acc60;
      }
    }
    arr62.push(acc52);
    arr63.push(acc57);
    arr64.push(acc59);
    arr65.push(acc60);
    let t61 = departments_el46["name"];
    let t44 = { "name": t61, "total_payroll": acc52, "manager_count": acc57, "senior_count": acc59, "top_salary": acc60 };
    arr66.push(t44);
  }
  let joint_result = { "total_payroll": arr62, "manager_count": arr63, "senior_employee_count": arr64, "max_salary": arr65, "department_summary": arr66 };
  return joint_result;
}

