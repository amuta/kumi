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
  let t25 = input["numbers"];
  let acc29 = 0;
  for (let numbers_i27 = 0; numbers_i27 < t25.length; numbers_i27++) {
    let numbers_el26 = t25[numbers_i27];
    let t28 = numbers_el26["value"];
    acc29 += t28;
  }
  let t30 = input["matrix"];
  let arr38 = [];
  for (let matrix_i32 = 0; matrix_i32 < t30.length; matrix_i32++) {
    let matrix_el31 = t30[matrix_i32];
    let t33 = matrix_el31["row"];
    let arr39 = [];
    for (let row_i35 = 0; row_i35 < t33.length; row_i35++) {
      let row_el34 = t33[row_i35];
      let t36 = input["scalar_val"];
      let t37 = row_el34["cell"];
      let t20 = [t36, acc29, t37];
      arr39.push(t20);
    }
    arr38.push(arr39);
  }
  return arr38;
}

export function _constant(input) {
  let t22 = 42;
  return t22;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t21 = input["numbers"];
  let acc25 = 0;
  for (let numbers_i23 = 0; numbers_i23 < t21.length; numbers_i23++) {
    let numbers_el22 = t21[numbers_i23];
    let t24 = numbers_el22["value"];
    acc25 += t24;
  }
  let t26 = input["matrix"];
  let arr35 = [];
  let arr36 = [];
  for (let matrix_i28 = 0; matrix_i28 < t26.length; matrix_i28++) {
    let matrix_el27 = t26[matrix_i28];
    let t29 = matrix_el27["row"];
    let acc33 = 0.0;
    let arr37 = [];
    for (let row_i31 = 0; row_i31 < t29.length; row_i31++) {
      let row_el30 = t29[row_i31];
      let t32 = row_el30["cell"];
      acc33 += t32;
      let t34 = input["scalar_val"];
      let t19 = [t34, acc25, t32];
      arr37.push(t19);
    }
    arr36.push(arr37);
    arr35.push(acc33);
  }
  let t38 = 42;
  let joint_result = { "sum_numbers": acc25, "matrix_sums": arr35, "mixed_array": arr36, "constant": t38 };
  return joint_result;
}

