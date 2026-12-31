const __kumiInputContract = {"users":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"},"uid":{"kind":"integer"},"gid":{"kind":"integer"}}}},"groups":{"kind":"array","element":{"kind":"hash","fields":{"gid":{"kind":"integer"},"name":{"kind":"string"},"members":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"}}}}}}}};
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
export function _matches(input) {
  let t10 = input["users"];
  let arr18 = [];
  for (let users_i12 = 0; users_i12 < t10.length; users_i12++) {
    let users_el11 = t10[users_i12];
    let t13 = input["groups"];
    let arr19 = [];
    for (let groups_pair_i15 = 0; groups_pair_i15 < t13.length; groups_pair_i15++) {
      let groups_pair_el14 = t13[groups_pair_i15];
      let t16 = users_el11["gid"];
      let t17 = groups_pair_el14["gid"];
      let t9 = t16 === t17;
      arr19.push(t9);
    }
    arr18.push(arr19);
  }
  return arr18;
}

export function _names(input) {
  let t25 = input["users"];
  let arr35 = [];
  for (let users_i27 = 0; users_i27 < t25.length; users_i27++) {
    let users_el26 = t25[users_i27];
    let t28 = input["groups"];
    let arr36 = [];
    for (let groups_pair_i30 = 0; groups_pair_i30 < t28.length; groups_pair_i30++) {
      let groups_pair_el29 = t28[groups_pair_i30];
      let t31 = users_el26["gid"];
      let t32 = groups_pair_el29["gid"];
      let t24 = t31 === t32;
      if (t24) {
        let t33 = groups_pair_el29["name"];
        arr36.push(t33);
      }
    }
    arr35.push(arr36);
  }
  return arr35;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t15 = input["users"];
  let arr25 = [];
  for (let users_i17 = 0; users_i17 < t15.length; users_i17++) {
    let users_el16 = t15[users_i17];
    let t18 = input["groups"];
    let arr26 = [];
    for (let groups_pair_i20 = 0; groups_pair_i20 < t18.length; groups_pair_i20++) {
      let groups_pair_el19 = t18[groups_pair_i20];
      let t21 = users_el16["gid"];
      let t22 = groups_pair_el19["gid"];
      let t13 = t21 === t22;
      if (t13) {
        let t23 = groups_pair_el19["name"];
        arr26.push(t23);
      }
    }
    arr25.push(arr26);
  }
  let joint_result = { "names": arr25 };
  return joint_result;
}
