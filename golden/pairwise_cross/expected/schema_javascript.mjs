const __kumiInputContract = {"bodies":{"kind":"array","element":{"kind":"hash","fields":{"x":{"kind":"float"},"m":{"kind":"float"}}}},"eps":{"kind":"float"}};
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
export function _xi(input) {
  let t4 = input["bodies"];
  let arr9 = [];
  for (let bodies_i6 = 0; bodies_i6 < t4.length; bodies_i6++) {
    let bodies_el5 = t4[bodies_i6];
    let t7 = bodies_el5["x"];
    arr9.push(t7);
  }
  return arr9;
}

export function _xj(input) {
  let t8 = input["bodies"];
  let arr16 = [];
  for (let bodies_i10 = 0; bodies_i10 < t8.length; bodies_i10++) {
    let bodies_el9 = t8[bodies_i10];
    let t11 = input["bodies"];
    let arr17 = [];
    for (let bodies_pair_i13 = 0; bodies_pair_i13 < t11.length; bodies_pair_i13++) {
      let bodies_pair_el12 = t11[bodies_pair_i13];
      let t14 = bodies_pair_el12["x"];
      arr17.push(t14);
    }
    arr16.push(arr17);
  }
  return arr16;
}

export function _mj(input) {
  let t12 = input["bodies"];
  let arr20 = [];
  for (let bodies_i14 = 0; bodies_i14 < t12.length; bodies_i14++) {
    let bodies_el13 = t12[bodies_i14];
    let t15 = input["bodies"];
    let arr21 = [];
    for (let bodies_pair_i17 = 0; bodies_pair_i17 < t15.length; bodies_pair_i17++) {
      let bodies_pair_el16 = t15[bodies_pair_i17];
      let t18 = bodies_pair_el16["m"];
      arr21.push(t18);
    }
    arr20.push(arr21);
  }
  return arr20;
}

export function _dx(input) {
  let t20 = input["bodies"];
  let arr28 = [];
  for (let bodies_i22 = 0; bodies_i22 < t20.length; bodies_i22++) {
    let bodies_el21 = t20[bodies_i22];
    let t23 = input["bodies"];
    let arr29 = [];
    for (let bodies_pair_i25 = 0; bodies_pair_i25 < t23.length; bodies_pair_i25++) {
      let bodies_pair_el24 = t23[bodies_pair_i25];
      let t26 = bodies_pair_el24["x"];
      let t27 = bodies_el21["x"];
      let t15 = t26 - t27;
      arr29.push(t15);
    }
    arr28.push(arr29);
  }
  return arr28;
}

export function _dist(input) {
  let t30 = input["bodies"];
  let arr39 = [];
  for (let bodies_i32 = 0; bodies_i32 < t30.length; bodies_i32++) {
    let bodies_el31 = t30[bodies_i32];
    let t33 = input["bodies"];
    let arr40 = [];
    for (let bodies_pair_i35 = 0; bodies_pair_i35 < t33.length; bodies_pair_i35++) {
      let bodies_pair_el34 = t33[bodies_pair_i35];
      let t36 = bodies_pair_el34["x"];
      let t37 = bodies_el31["x"];
      let t29 = t36 - t37;
      let t17 = Math.abs(t29);
      let t38 = input["eps"];
      let t20 = t17 + t38;
      arr40.push(t20);
    }
    arr39.push(arr40);
  }
  return arr39;
}

export function _accel(input) {
  let t48 = input["bodies"];
  let arr59 = [];
  for (let bodies_i50 = 0; bodies_i50 < t48.length; bodies_i50++) {
    let bodies_el49 = t48[bodies_i50];
    let t51 = input["bodies"];
    let acc58 = 0.0;
    for (let bodies_pair_i53 = 0; bodies_pair_i53 < t51.length; bodies_pair_i53++) {
      let bodies_pair_el52 = t51[bodies_pair_i53];
      let t54 = bodies_pair_el52["x"];
      let t55 = bodies_el49["x"];
      let t43 = t54 - t55;
      let t56 = bodies_pair_el52["m"];
      let t23 = t56 * t43;
      let t44 = Math.abs(t43);
      let t57 = input["eps"];
      let t47 = t44 + t57;
      let t26 = t47 * t47;
      let t28 = t26 * t47;
      let t29 = t23 / t28;
      acc58 += t29;
    }
    arr59.push(acc58);
  }
  return arr59;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t23 = input["bodies"];
  let arr34 = [];
  for (let bodies_i25 = 0; bodies_i25 < t23.length; bodies_i25++) {
    let bodies_el24 = t23[bodies_i25];
    let t26 = input["bodies"];
    let acc33 = 0.0;
    for (let bodies_pair_i28 = 0; bodies_pair_i28 < t26.length; bodies_pair_i28++) {
      let bodies_pair_el27 = t26[bodies_pair_i28];
      let t29 = bodies_pair_el27["x"];
      let t30 = bodies_el24["x"];
      let t13 = t29 - t30;
      let t31 = bodies_pair_el27["m"];
      let t14 = t31 * t13;
      let t15 = Math.abs(t13);
      let t32 = input["eps"];
      let t18 = t15 + t32;
      let t19 = t18 * t18;
      let t20 = t19 * t18;
      let t21 = t14 / t20;
      acc33 += t21;
    }
    arr34.push(acc33);
  }
  let joint_result = { "accel": arr34 };
  return joint_result;
}

