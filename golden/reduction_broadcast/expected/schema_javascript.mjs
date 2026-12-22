const __kumiInputContract = {"departments":{"kind":"array","element":{"kind":"hash","fields":{"dept_name":{"kind":"string"},"teams":{"kind":"array","element":{"kind":"hash","fields":{"team_name":{"kind":"string"},"headcount":{"kind":"integer"}}}}}}}};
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
export function _dept_headcount(input) {
  let t7 = input["departments"];
  let arr15 = [];
  for (let departments_i9 = 0; departments_i9 < t7.length; departments_i9++) {
    let departments_el8 = t7[departments_i9];
    let t10 = departments_el8["teams"];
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

export function _teams_per_dept(input) {
  let t13 = input["departments"];
  let arr21 = [];
  for (let departments_i15 = 0; departments_i15 < t13.length; departments_i15++) {
    let departments_el14 = t13[departments_i15];
    let t16 = departments_el14["teams"];
    let acc20 = 0;
    for (let teams_i18 = 0; teams_i18 < t16.length; teams_i18++) {
      let teams_el17 = t16[teams_i18];
      let t19 = teams_el17["team_name"];
      acc20 += 1;
    }
    arr21.push(acc20);
  }
  return arr21;
}

export function _avg_headcount_per_dept(input) {
  let t28 = input["departments"];
  let arr38 = [];
  for (let departments_i30 = 0; departments_i30 < t28.length; departments_i30++) {
    let departments_el29 = t28[departments_i30];
    let t31 = departments_el29["teams"];
    let acc35 = 0;
    let acc37 = 0;
    for (let teams_i33 = 0; teams_i33 < t31.length; teams_i33++) {
      let teams_el32 = t31[teams_i33];
      let t34 = teams_el32["headcount"];
      acc35 += t34;
      let t36 = teams_el32["team_name"];
      acc37 += 1;
    }
    let t15 = acc35 / acc37;
    arr38.push(t15);
  }
  return arr38;
}

export function _is_above_average_team(input) {
  let t37 = input["departments"];
  let arr50 = [];
  for (let departments_i39 = 0; departments_i39 < t37.length; departments_i39++) {
    let departments_el38 = t37[departments_i39];
    let t40 = departments_el38["teams"];
    let acc44 = 0;
    let acc46 = 0;
    for (let teams_i42 = 0; teams_i42 < t40.length; teams_i42++) {
      let teams_el41 = t40[teams_i42];
      let t43 = teams_el41["headcount"];
      acc44 += t43;
      let t45 = teams_el41["team_name"];
      acc46 += 1;
    }
    let t36 = acc44 / acc46;
    let arr51 = [];
    for (let teams_i48 = 0; teams_i48 < t40.length; teams_i48++) {
      let teams_el47 = t40[teams_i48];
      let t49 = teams_el47["headcount"];
      let t23 = t49 > t36;
      arr51.push(t23);
    }
    arr50.push(arr51);
  }
  return arr50;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t14 = input["departments"];
  let arr24 = [];
  let arr25 = [];
  let arr26 = [];
  for (let departments_i16 = 0; departments_i16 < t14.length; departments_i16++) {
    let departments_el15 = t14[departments_i16];
    let t17 = departments_el15["teams"];
    let acc21 = 0;
    let acc23 = 0;
    for (let teams_i19 = 0; teams_i19 < t17.length; teams_i19++) {
      let teams_el18 = t17[teams_i19];
      let t20 = teams_el18["headcount"];
      acc21 += t20;
      let t22 = teams_el18["team_name"];
      acc23 += 1;
    }
    arr24.push(acc21);
    arr25.push(acc23);
    let t13 = acc21 / acc23;
    arr26.push(t13);
  }
  let joint_result = { "dept_headcount": arr24, "teams_per_dept": arr25, "avg_headcount_per_dept": arr26 };
  return joint_result;
}

