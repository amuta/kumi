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
  let t25 = input["departments"];
  let arr36 = [];
  for (let departments_i27 = 0; departments_i27 < t25.length; departments_i27++) {
    let departments_el26 = t25[departments_i27];
    let t28 = departments_el26["employees"];
    let acc35 = 0;
    for (let employees_i30 = 0; employees_i30 < t28.length; employees_i30++) {
      let employees_el29 = t28[employees_i30];
      let t31 = employees_el29["role"];
      let t32 = "manager";
      let t18 = t31 === t32;
      let t33 = 1;
      let t34 = 0;
      let t23 = t18 ? t33 : t34;
      acc35 += t23;
    }
    arr36.push(acc35);
  }
  return arr36;
}

export function _department_summary(input) {
  let t55 = input["departments"];
  let arr72 = [];
  for (let departments_i57 = 0; departments_i57 < t55.length; departments_i57++) {
    let departments_el56 = t55[departments_i57];
    let t58 = departments_el56["employees"];
    let acc62 = 0;
    for (let employees_i60 = 0; employees_i60 < t58.length; employees_i60++) {
      let employees_el59 = t58[employees_i60];
      let t61 = employees_el59["salary"];
      acc62 += t61;
    }
    let t63 = 0.15;
    let t40 = acc62 * t63;
    let acc70 = 0;
    for (let employees_i65 = 0; employees_i65 < t58.length; employees_i65++) {
      let employees_el64 = t58[employees_i65];
      let t66 = employees_el64["role"];
      let t67 = "manager";
      let t48 = t66 === t67;
      let t68 = 1;
      let t69 = 0;
      let t53 = t48 ? t68 : t69;
      acc70 += t53;
    }
    let t71 = departments_el56["name"];
    let t31 = { "name": t71, "payroll": acc62, "tax": t40, "managers": acc70 };
    arr72.push(t31);
  }
  return arr72;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t28 = input["departments"];
  let arr45 = [];
  let arr46 = [];
  let arr47 = [];
  let arr48 = [];
  for (let departments_i30 = 0; departments_i30 < t28.length; departments_i30++) {
    let departments_el29 = t28[departments_i30];
    let t31 = departments_el29["employees"];
    let acc35 = 0;
    for (let employees_i33 = 0; employees_i33 < t31.length; employees_i33++) {
      let employees_el32 = t31[employees_i33];
      let t34 = employees_el32["salary"];
      acc35 += t34;
    }
    arr45.push(acc35);
    let t36 = 0.15;
    let t9 = acc35 * t36;
    arr46.push(t9);
    let acc43 = 0;
    for (let employees_i38 = 0; employees_i38 < t31.length; employees_i38++) {
      let employees_el37 = t31[employees_i38];
      let t39 = employees_el37["role"];
      let t40 = "manager";
      let t17 = t39 === t40;
      let t41 = 1;
      let t42 = 0;
      let t22 = t17 ? t41 : t42;
      acc43 += t22;
    }
    arr47.push(acc43);
    let t44 = departments_el29["name"];
    let t27 = { "name": t44, "payroll": acc35, "tax": t9, "managers": acc43 };
    arr48.push(t27);
  }
  let joint_result = { "total_payroll": arr45, "payroll_tax": arr46, "manager_count": arr47, "department_summary": arr48 };
  return joint_result;
}

