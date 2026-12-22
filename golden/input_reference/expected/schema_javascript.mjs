const __kumiInputContract = {"config":{"kind":"hash","fields":{"app_name":{"kind":"string"},"feature_flags":{"kind":"array","element":{"kind":"string"}},"servers":{"kind":"array","element":{"kind":"hash","fields":{"hostname":{"kind":"string"},"port":{"kind":"integer"}}}}}}};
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
export function _app_name(input) {
  let t3 = input["config"];
  let t4 = t3["app_name"];
  return t4;
}

export function _all_flags(input) {
  let t6 = input["config"];
  let t7 = t6["feature_flags"];
  let arr11 = [];
  for (let feature_flags_i9 = 0; feature_flags_i9 < t7.length; feature_flags_i9++) {
    let feature_flags_el8 = t7[feature_flags_i9];
    arr11.push(feature_flags_el8);
  }
  return arr11;
}

export function _server_hostnames(input) {
  let t10 = input["config"];
  let t11 = t10["servers"];
  let arr16 = [];
  for (let servers_i13 = 0; servers_i13 < t11.length; servers_i13++) {
    let servers_el12 = t11[servers_i13];
    let t14 = servers_el12["hostname"];
    arr16.push(t14);
  }
  return arr16;
}

export function _server_count(input) {
  let t13 = input["config"];
  let t14 = t13["servers"];
  let t12 = t14.length;
  return t12;
}

export function _total_ports(input) {
  let t18 = input["config"];
  let t19 = t18["servers"];
  let acc23 = 0;
  for (let servers_i21 = 0; servers_i21 < t19.length; servers_i21++) {
    let servers_el20 = t19[servers_i21];
    let t22 = servers_el20["port"];
    acc23 += t22;
  }
  return acc23;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t18 = input["config"];
  let t19 = t18["servers"];
  let t12 = t19.length;
  let t20 = t18["servers"];
  let acc24 = 0;
  for (let servers_i22 = 0; servers_i22 < t20.length; servers_i22++) {
    let servers_el21 = t20[servers_i22];
    let t23 = servers_el21["port"];
    acc24 += t23;
  }
  let t25 = t18["app_name"];
  let t26 = t18["feature_flags"];
  let arr30 = [];
  for (let feature_flags_i28 = 0; feature_flags_i28 < t26.length; feature_flags_i28++) {
    let feature_flags_el27 = t26[feature_flags_i28];
    arr30.push(feature_flags_el27);
  }
  let arr35 = [];
  for (let servers_i32 = 0; servers_i32 < t20.length; servers_i32++) {
    let servers_el31 = t20[servers_i32];
    let t33 = servers_el31["hostname"];
    arr35.push(t33);
  }
  let joint_result = { "app_name": t25, "all_flags": arr30, "server_hostnames": arr35, "server_count": t12, "total_ports": acc24 };
  return joint_result;
}

