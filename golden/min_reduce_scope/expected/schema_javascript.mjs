const __kumiInputContract = {"depts":{"kind":"array","element":{"kind":"hash","fields":{"teams":{"kind":"array","element":{"kind":"hash","fields":{"headcount":{"kind":"integer"}}}}}}}};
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
export function _dept_total(input) {
  let t7 = input["depts"];
  let arr15 = [];
  for (let depts_i9 = 0; depts_i9 < t7.length; depts_i9++) {
    let depts_el8 = t7[depts_i9];
    let t10 = depts_el8["teams"];
    let acc14 = 0;
    for (let teams_i12 = 0; teams_i12 < t10.length; teams_i12++) {
      let teams_el11 = t10[teams_i12];
      let t13 = teams_el11["headcount"];
      acc14 += t13;
    }
    arr15.push(acc14);
  }
  return arr15;
}

export function _company_total(input) {
  let t14 = input["depts"];
  let acc22 = 0;
  for (let depts_i16 = 0; depts_i16 < t14.length; depts_i16++) {
    let depts_el15 = t14[depts_i16];
    let t17 = depts_el15["teams"];
    let acc21 = 0;
    for (let teams_i19 = 0; teams_i19 < t17.length; teams_i19++) {
      let teams_el18 = t17[teams_i19];
      let t20 = teams_el18["headcount"];
      acc21 += t20;
    }
    acc22 += acc21;
  }
  return acc22;
}

export function _big_team(input) {
  let t22 = input["depts"];
  let arr30 = [];
  for (let depts_i24 = 0; depts_i24 < t22.length; depts_i24++) {
    let depts_el23 = t22[depts_i24];
    let t25 = depts_el23["teams"];
    let arr31 = [];
    for (let teams_i27 = 0; teams_i27 < t25.length; teams_i27++) {
      let teams_el26 = t25[teams_i27];
      let t28 = teams_el26["headcount"];
      let t29 = 10;
      let t21 = t28 > t29;
      arr31.push(t21);
    }
    arr30.push(arr31);
  }
  return arr30;
}

export function _dept_total_masked(input) {
  let t40 = input["depts"];
  let arr50 = [];
  for (let depts_i42 = 0; depts_i42 < t40.length; depts_i42++) {
    let depts_el41 = t40[depts_i42];
    let t43 = depts_el41["teams"];
    let acc49 = 0;
    for (let teams_i45 = 0; teams_i45 < t43.length; teams_i45++) {
      let teams_el44 = t43[teams_i45];
      let t46 = teams_el44["headcount"];
      let t47 = 10;
      let t39 = t46 > t47;
      let t48 = 0;
      let t30 = t39 ? t46 : t48;
      acc49 += t30;
    }
    arr50.push(acc49);
  }
  return arr50;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t31 = input["depts"];
  let acc39 = 0;
  let arr46 = [];
  let arr47 = [];
  for (let depts_i33 = 0; depts_i33 < t31.length; depts_i33++) {
    let depts_el32 = t31[depts_i33];
    let t34 = depts_el32["teams"];
    let acc38 = 0;
    for (let teams_i36 = 0; teams_i36 < t34.length; teams_i36++) {
      let teams_el35 = t34[teams_i36];
      let t37 = teams_el35["headcount"];
      acc38 += t37;
    }
    arr46.push(acc38);
    acc39 += acc38;
    let acc45 = 0;
    for (let teams_i41 = 0; teams_i41 < t34.length; teams_i41++) {
      let teams_el40 = t34[teams_i41];
      let t42 = teams_el40["headcount"];
      let t43 = 10;
      let t21 = t42 > t43;
      let t44 = 0;
      let t29 = t21 ? t42 : t44;
      acc45 += t29;
    }
    arr47.push(acc45);
  }
  let joint_result = { "dept_total": arr46, "company_total": acc39, "dept_total_masked": arr47 };
  return joint_result;
}

