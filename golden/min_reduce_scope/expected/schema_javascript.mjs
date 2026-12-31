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
  let t38 = input["depts"];
  let arr48 = [];
  for (let depts_i40 = 0; depts_i40 < t38.length; depts_i40++) {
    let depts_el39 = t38[depts_i40];
    let t41 = depts_el39["teams"];
    let acc47 = 0;
    for (let teams_i43 = 0; teams_i43 < t41.length; teams_i43++) {
      let teams_el42 = t41[teams_i43];
      let t44 = teams_el42["headcount"];
      let t45 = 10;
      let t37 = t44 > t45;
      if (t37) {
        let t46 = teams_el42["headcount"];
        acc47 += t46;
      }
    }
    arr48.push(acc47);
  }
  return arr48;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t29 = input["depts"];
  let acc37 = 0;
  let arr44 = [];
  let arr45 = [];
  for (let depts_i31 = 0; depts_i31 < t29.length; depts_i31++) {
    let depts_el30 = t29[depts_i31];
    let t32 = depts_el30["teams"];
    let acc36 = 0;
    for (let teams_i34 = 0; teams_i34 < t32.length; teams_i34++) {
      let teams_el33 = t32[teams_i34];
      let t35 = teams_el33["headcount"];
      acc36 += t35;
    }
    arr44.push(acc36);
    acc37 += acc36;
    let acc43 = 0;
    for (let teams_i39 = 0; teams_i39 < t32.length; teams_i39++) {
      let teams_el38 = t32[teams_i39];
      let t40 = teams_el38["headcount"];
      let t41 = 10;
      let t26 = t40 > t41;
      if (t26) {
        let t42 = teams_el38["headcount"];
        acc43 += t42;
      }
    }
    arr45.push(acc43);
  }
  let joint_result = { "dept_total": arr44, "company_total": acc37, "dept_total_masked": arr45 };
  return joint_result;
}

