const __kumiInputContract = {"cells":{"kind":"array","element":{"kind":"integer"}}};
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
export function _roll_right(input) {
  let t4 = input["cells"];
  let arr10 = [];
  for (let cells_i6 = 0; cells_i6 < t4.length; cells_i6++) {
    let cells_el5 = t4[cells_i6];
    let t7 = input["cells"];
    let t8 = t7.length;
    let t9 = t7[(((cells_i6 - (1)) % t8) + t8) % t8];
    arr10.push(t9);
  }
  return arr10;
}

export function _roll_left(input) {
  let t7 = input["cells"];
  let arr13 = [];
  for (let cells_i9 = 0; cells_i9 < t7.length; cells_i9++) {
    let cells_el8 = t7[cells_i9];
    let t10 = input["cells"];
    let t11 = t10.length;
    let t12 = t10[(((cells_i9 - (-1)) % t11) + t11) % t11];
    arr13.push(t12);
  }
  return arr13;
}

export function _roll_right_clamp(input) {
  let t10 = input["cells"];
  let arr16 = [];
  for (let cells_i12 = 0; cells_i12 < t10.length; cells_i12++) {
    let cells_el11 = t10[cells_i12];
    let t13 = input["cells"];
    let t14 = t13.length;
    let t15 = t13[Math.min(Math.max(cells_i12 - (1), 0), t14 - 1)];
    arr16.push(t15);
  }
  return arr16;
}

export function _roll_left_clamp(input) {
  let t13 = input["cells"];
  let arr19 = [];
  for (let cells_i15 = 0; cells_i15 < t13.length; cells_i15++) {
    let cells_el14 = t13[cells_i15];
    let t16 = input["cells"];
    let t17 = t16.length;
    let t18 = t16[Math.min(Math.max(cells_i15 - (-1), 0), t17 - 1)];
    arr19.push(t18);
  }
  return arr19;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t13 = input["cells"];
  let arr22 = [];
  let arr23 = [];
  let arr24 = [];
  let arr25 = [];
  for (let cells_i15 = 0; cells_i15 < t13.length; cells_i15++) {
    let cells_el14 = t13[cells_i15];
    let t16 = input["cells"];
    let t17 = t16.length;
    let t18 = t16[(((cells_i15 - (1)) % t17) + t17) % t17];
    arr22.push(t18);
    let t19 = t16[(((cells_i15 - (-1)) % t17) + t17) % t17];
    arr23.push(t19);
    let t20 = t16[Math.min(Math.max(cells_i15 - (1), 0), t17 - 1)];
    arr24.push(t20);
    let t21 = t16[Math.min(Math.max(cells_i15 - (-1), 0), t17 - 1)];
    arr25.push(t21);
  }
  let joint_result = { "roll_right": arr22, "roll_left": arr23, "roll_right_clamp": arr24, "roll_left_clamp": arr25 };
  return joint_result;
}

