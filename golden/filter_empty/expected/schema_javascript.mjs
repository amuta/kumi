const __kumiInputContract = {"users":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"},"uid":{"kind":"integer"},"gid":{"kind":"integer"}}}}};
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
export function _uid(input) {
  let t4 = input["users"];
  let arr9 = [];
  for (let users_i6 = 0; users_i6 < t4.length; users_i6++) {
    let users_el5 = t4[users_i6];
    let t7 = users_el5["uid"];
    arr9.push(t7);
  }
  return arr9;
}

export function _empty(input) {
  let t13 = input["users"];
  let arr20 = [];
  for (let users_i15 = 0; users_i15 < t13.length; users_i15++) {
    let users_el14 = t13[users_i15];
    let t16 = users_el14["uid"];
    let t17 = 0;
    let t8 = t16 < t17;
    if (t8) {
      let t18 = users_el14["uid"];
      arr20.push(t18);
    }
  }
  return arr20;
}

export function _names(input) {
  let t21 = input["users"];
  let arr28 = [];
  for (let users_i23 = 0; users_i23 < t21.length; users_i23++) {
    let users_el22 = t21[users_i23];
    let t24 = users_el22["uid"];
    let t25 = 0;
    let t16 = t24 < t25;
    if (t16) {
      let t26 = users_el22["name"];
      arr28.push(t26);
    }
  }
  return arr28;
}

export function _total(input) {
  let t27 = input["users"];
  let acc33 = 0;
  for (let users_i29 = 0; users_i29 < t27.length; users_i29++) {
    let users_el28 = t27[users_i29];
    let t30 = users_el28["uid"];
    let t31 = 0;
    let t25 = t30 < t31;
    if (t25) {
      let t32 = users_el28["uid"];
      acc33 += t32;
    }
  }
  return acc33;
}

export function _size(input) {
  let t29 = input["users"];
  let acc35 = 0;
  for (let users_i31 = 0; users_i31 < t29.length; users_i31++) {
    let users_el30 = t29[users_i31];
    let t32 = users_el30["uid"];
    let t33 = 0;
    let t27 = t32 < t33;
    if (t27) {
      let t34 = users_el30["uid"];
      acc35 += 1;
    }
  }
  return acc35;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t17 = input["users"];
  let acc23 = 0;
  let acc24 = 0;
  let arr27 = [];
  for (let users_i19 = 0; users_i19 < t17.length; users_i19++) {
    let users_el18 = t17[users_i19];
    let t20 = users_el18["uid"];
    let t21 = 0;
    let t9 = t20 < t21;
    if (t9) {
      let t22 = users_el18["uid"];
      acc23 += t22;
      acc24 += 1;
      let t25 = users_el18["name"];
      arr27.push(t25);
    }
  }
  let joint_result = { "names": arr27, "total": acc23, "size": acc24 };
  return joint_result;
}
