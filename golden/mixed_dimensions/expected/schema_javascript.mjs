const __kumiInputContract = {"numbers":{"kind":"array","element":{"kind":"hash","fields":{"value":{"kind":"integer"}}}},"scalar_val":{"kind":"integer"},"matrix":{"kind":"array","element":{"kind":"hash","fields":{"row":{"kind":"array","element":{"kind":"hash","fields":{"cell":{"kind":"float"}}}}}}}};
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
export function _sum_numbers(input) {
  let t5 = input["numbers"];
  let acc9 = 0;
  for (let numbers_i7 = 0; numbers_i7 < t5.length; numbers_i7++) {
    let numbers_el6 = t5[numbers_i7];
    let t8 = numbers_el6["value"];
    acc9 += t8;
  }
  return acc9;
}

export function _matrix_sums(input) {
  let t11 = input["matrix"];
  let arr19 = [];
  for (let matrix_i13 = 0; matrix_i13 < t11.length; matrix_i13++) {
    let matrix_el12 = t11[matrix_i13];
    let t14 = matrix_el12["row"];
    let acc18 = 0.0;
    for (let row_i16 = 0; row_i16 < t14.length; row_i16++) {
      let row_el15 = t14[row_i16];
      let t17 = row_el15["cell"];
      acc18 += t17;
    }
    arr19.push(acc18);
  }
  return arr19;
}

export function _mixed_array(input) {
  let t23 = input["numbers"];
  let acc27 = 0;
  for (let numbers_i25 = 0; numbers_i25 < t23.length; numbers_i25++) {
    let numbers_el24 = t23[numbers_i25];
    let t26 = numbers_el24["value"];
    acc27 += t26;
  }
  let t28 = input["matrix"];
  let arr36 = [];
  for (let matrix_i30 = 0; matrix_i30 < t28.length; matrix_i30++) {
    let matrix_el29 = t28[matrix_i30];
    let t31 = matrix_el29["row"];
    let arr37 = [];
    for (let row_i33 = 0; row_i33 < t31.length; row_i33++) {
      let row_el32 = t31[row_i33];
      let t34 = input["scalar_val"];
      let t35 = row_el32["cell"];
      let t18 = [t34, acc27, t35];
      arr37.push(t18);
    }
    arr36.push(arr37);
  }
  return arr36;
}

export function _constant(input) {
  let t20 = 42;
  return t20;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t19 = input["numbers"];
  let acc23 = 0;
  for (let numbers_i21 = 0; numbers_i21 < t19.length; numbers_i21++) {
    let numbers_el20 = t19[numbers_i21];
    let t22 = numbers_el20["value"];
    acc23 += t22;
  }
  let t24 = input["matrix"];
  let arr33 = [];
  let arr34 = [];
  for (let matrix_i26 = 0; matrix_i26 < t24.length; matrix_i26++) {
    let matrix_el25 = t24[matrix_i26];
    let t27 = matrix_el25["row"];
    let acc31 = 0.0;
    let arr35 = [];
    for (let row_i29 = 0; row_i29 < t27.length; row_i29++) {
      let row_el28 = t27[row_i29];
      let t30 = row_el28["cell"];
      acc31 += t30;
      let t32 = input["scalar_val"];
      let t17 = [t32, acc23, t30];
      arr35.push(t17);
    }
    arr34.push(arr35);
    arr33.push(acc31);
  }
  let t36 = 42;
  let joint_result = { "sum_numbers": acc23, "matrix_sums": arr33, "mixed_array": arr34, "constant": t36 };
  return joint_result;
}

