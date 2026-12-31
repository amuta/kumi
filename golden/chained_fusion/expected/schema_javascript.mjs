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

export function _senior_employee_count(input) {
  let t31 = input["departments"];
  let arr41 = [];
  for (let departments_i33 = 0; departments_i33 < t31.length; departments_i33++) {
    let departments_el32 = t31[departments_i33];
    let t34 = departments_el32["employees"];
    let acc40 = 0;
    for (let employees_i36 = 0; employees_i36 < t34.length; employees_i36++) {
      let employees_el35 = t34[employees_i36];
      let t37 = employees_el35["role"];
      let t38 = "senior";
      let t28 = t37 === t38;
      if (t28) {
        let t39 = 1;
        acc40 += 1;
      }
    }
    arr41.push(acc40);
  }
  return arr41;
}

export function _max_salary(input) {
  let t37 = input["departments"];
  let arr45 = [];
  for (let departments_i39 = 0; departments_i39 < t37.length; departments_i39++) {
    let departments_el38 = t37[departments_i39];
    let t40 = departments_el38["employees"];
    let acc44 = null;
    for (let employees_i42 = 0; employees_i42 < t40.length; employees_i42++) {
      let employees_el41 = t40[employees_i42];
      let t43 = employees_el41["salary"];
      if (acc44 === null) {
        acc44 = t43;
      } else if (t43 !== null) {
        acc44 = (t43 !== null && (acc44 === null || t43 > acc44)) ? t43 : acc44;
      }
    }
    arr45.push(acc44);
  }
  return arr45;
}

export function _department_summary(input) {
  let t81 = input["departments"];
  let arr98 = [];
  for (let departments_i83 = 0; departments_i83 < t81.length; departments_i83++) {
    let departments_el82 = t81[departments_i83];
    let t84 = departments_el82["employees"];
    let acc88 = 0;
    let acc92 = 0;
    let acc95 = 0;
    let acc96 = null;
    for (let employees_i86 = 0; employees_i86 < t84.length; employees_i86++) {
      let employees_el85 = t84[employees_i86];
      let t87 = employees_el85["salary"];
      acc88 += t87;
      let t89 = employees_el85["role"];
      let t90 = "manager";
      let t60 = t89 === t90;
      if (t60) {
        let t91 = 1;
        acc92 += 1;
      }
      let t93 = "senior";
      let t72 = t89 === t93;
      if (t72) {
        let t94 = 1;
        acc95 += 1;
      }
      if (acc96 === null) {
        acc96 = t87;
      } else if (t87 !== null) {
        acc96 = (t87 !== null && (acc96 === null || t87 > acc96)) ? t87 : acc96;
      }
    }
    let t97 = departments_el82["name"];
    let t44 = { "name": t97, "total_payroll": acc88, "manager_count": acc92, "senior_count": acc95, "top_salary": acc96 };
    arr98.push(t44);
  }
  return arr98;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t41 = input["departments"];
  let arr58 = [];
  let arr59 = [];
  let arr60 = [];
  let arr61 = [];
  let arr62 = [];
  for (let departments_i43 = 0; departments_i43 < t41.length; departments_i43++) {
    let departments_el42 = t41[departments_i43];
    let t44 = departments_el42["employees"];
    let acc48 = 0;
    let acc52 = 0;
    let acc55 = 0;
    let acc56 = null;
    for (let employees_i46 = 0; employees_i46 < t44.length; employees_i46++) {
      let employees_el45 = t44[employees_i46];
      let t47 = employees_el45["salary"];
      acc48 += t47;
      let t49 = employees_el45["role"];
      let t50 = "manager";
      let t16 = t49 === t50;
      if (t16) {
        let t51 = 1;
        acc52 += 1;
      }
      let t53 = "senior";
      let t28 = t49 === t53;
      if (t28) {
        let t54 = 1;
        acc55 += 1;
      }
      if (acc56 === null) {
        acc56 = t47;
      } else if (t47 !== null) {
        acc56 = (t47 !== null && (acc56 === null || t47 > acc56)) ? t47 : acc56;
      }
    }
    arr58.push(acc48);
    arr59.push(acc52);
    arr60.push(acc55);
    arr61.push(acc56);
    let t57 = departments_el42["name"];
    let t40 = { "name": t57, "total_payroll": acc48, "manager_count": acc52, "senior_count": acc55, "top_salary": acc56 };
    arr62.push(t40);
  }
  let joint_result = { "total_payroll": arr58, "manager_count": arr59, "senior_employee_count": arr60, "max_salary": arr61, "department_summary": arr62 };
  return joint_result;
}

