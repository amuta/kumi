const __kumiInputContract = {"items":{"kind":"array","element":{"kind":"hash","fields":{"price":{"kind":"float"}}}}};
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
export function _double(input) {
  let t7 = input["items"];
  let arr12 = [];
  for (let items_i9 = 0; items_i9 < t7.length; items_i9++) {
    let items_el8 = t7[items_i9];
    let t10 = items_el8["price"];
    let t11 = 2.0;
    let t6 = t10 * t11;
    arr12.push(t6);
  }
  return arr12;
}

export function _dj(input) {
  let t15 = input["items"];
  let arr25 = [];
  for (let items_i17 = 0; items_i17 < t15.length; items_i17++) {
    let items_el16 = t15[items_i17];
    let t18 = items_el16["price"];
    let t19 = 2.0;
    let t14 = t18 * t19;
    arr25.push(t14);
  }
  let arr28 = [];
  for (let items_i21 = 0; items_i21 < t15.length; items_i21++) {
    let items_el20 = t15[items_i21];
    let t22 = input["items"];
    let arr29 = [];
    for (let items_pair_i24 = 0; items_pair_i24 < t22.length; items_pair_i24++) {
      let items_pair_el23 = t22[items_pair_i24];
      let t26 = arr25[items_pair_i24];
      arr29.push(t26);
    }
    arr28.push(arr29);
  }
  return arr28;
}

export function _pair_total(input) {
  let t18 = input["items"];
  let arr28 = [];
  for (let items_i20 = 0; items_i20 < t18.length; items_i20++) {
    let items_el19 = t18[items_i20];
    let t21 = items_el19["price"];
    let t22 = 2.0;
    let t16 = t21 * t22;
    arr28.push(t16);
  }
  let arr31 = [];
  for (let items_i24 = 0; items_i24 < t18.length; items_i24++) {
    let items_el23 = t18[items_i24];
    let t25 = input["items"];
    let acc30 = 0.0;
    for (let items_pair_i27 = 0; items_pair_i27 < t25.length; items_pair_i27++) {
      let items_pair_el26 = t25[items_pair_i27];
      let t29 = arr28[items_pair_i27];
      acc30 += t29;
    }
    arr31.push(acc30);
  }
  return arr31;
}

export function _self_diff(input) {
  let t23 = input["items"];
  let arr33 = [];
  for (let items_i25 = 0; items_i25 < t23.length; items_i25++) {
    let items_el24 = t23[items_i25];
    let t26 = items_el24["price"];
    let t27 = 2.0;
    let t21 = t26 * t27;
    arr33.push(t21);
  }
  let arr37 = [];
  for (let items_i29 = 0; items_i29 < t23.length; items_i29++) {
    let items_el28 = t23[items_i29];
    let t30 = input["items"];
    let acc36 = 0.0;
    for (let items_pair_i32 = 0; items_pair_i32 < t30.length; items_pair_i32++) {
      let items_pair_el31 = t30[items_pair_i32];
      let t34 = arr33[items_pair_i32];
      let t35 = arr33[items_i29];
      let t14 = t34 - t35;
      acc36 += t14;
    }
    arr37.push(acc36);
  }
  return arr37;
}

export function _idx_i(input) {
  let t17 = input["items"];
  let arr21 = [];
  for (let items_i19 = 0; items_i19 < t17.length; items_i19++) {
    let items_el18 = t17[items_i19];
    arr21.push(items_i19);
  }
  return arr21;
}

export function _idx_j(input) {
  let t20 = input["items"];
  let arr27 = [];
  for (let items_i22 = 0; items_i22 < t20.length; items_i22++) {
    let items_el21 = t20[items_i22];
    let t23 = input["items"];
    let arr28 = [];
    for (let items_pair_i25 = 0; items_pair_i25 < t23.length; items_pair_i25++) {
      let items_pair_el24 = t23[items_pair_i25];
      arr28.push(items_pair_i25);
    }
    arr27.push(arr28);
  }
  return arr27;
}

export function _rank(input) {
  let t31 = input["items"];
  let arr40 = [];
  for (let items_i33 = 0; items_i33 < t31.length; items_i33++) {
    let items_el32 = t31[items_i33];
    let t34 = input["items"];
    let acc39 = 0;
    for (let items_pair_i36 = 0; items_pair_i36 < t34.length; items_pair_i36++) {
      let items_pair_el35 = t34[items_pair_i36];
      let t22 = items_pair_i36 < items_i33;
      let t37 = 1;
      let t38 = 0;
      let t27 = t22 ? t37 : t38;
      acc39 += t27;
    }
    arr40.push(acc39);
  }
  return arr40;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t22 = input["items"];
  let arr32 = [];
  for (let items_i24 = 0; items_i24 < t22.length; items_i24++) {
    let items_el23 = t22[items_i24];
    let t25 = items_el23["price"];
    let t26 = 2.0;
    let t6 = t25 * t26;
    arr32.push(t6);
  }
  let arr40 = [];
  let arr41 = [];
  let arr42 = [];
  for (let items_i28 = 0; items_i28 < t22.length; items_i28++) {
    let items_el27 = t22[items_i28];
    let t29 = input["items"];
    let acc34 = 0.0;
    let acc36 = 0.0;
    let acc39 = 0;
    for (let items_pair_i31 = 0; items_pair_i31 < t29.length; items_pair_i31++) {
      let items_pair_el30 = t29[items_pair_i31];
      let t33 = arr32[items_pair_i31];
      acc34 += t33;
      let t35 = arr32[items_i28];
      let t10 = t33 - t35;
      acc36 += t10;
      let t15 = items_pair_i31 < items_i28;
      let t37 = 1;
      let t38 = 0;
      let t20 = t15 ? t37 : t38;
      acc39 += t20;
    }
    arr40.push(acc34);
    arr41.push(acc36);
    arr42.push(acc39);
  }
  let joint_result = { "pair_total": arr40, "self_diff": arr41, "rank": arr42 };
  return joint_result;
}

