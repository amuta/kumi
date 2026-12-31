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

export function _grid(input) {
  let t18 = input["users"];
  let arr28 = [];
  for (let users_i20 = 0; users_i20 < t18.length; users_i20++) {
    let users_el19 = t18[users_i20];
    let t21 = 2;
    let t22 = users_el19["uid"];
    let t7 = t21 * t22;
    let t23 = input["users"];
    let arr29 = [];
    for (let users_pair_i25 = 0; users_pair_i25 < t23.length; users_pair_i25++) {
      let users_pair_el24 = t23[users_pair_i25];
      let t26 = users_pair_el24["uid"];
      let t11 = t7 + t26;
      let t27 = 1;
      let t14 = t11 + t27;
      arr29.push(t14);
    }
    arr28.push(arr29);
  }
  return arr28;
}

export function _horizontal(input) {
  let t29 = input["users"];
  let arr40 = [];
  for (let users_i31 = 0; users_i31 < t29.length; users_i31++) {
    let users_el30 = t29[users_i31];
    let t32 = 2;
    let t33 = users_el30["uid"];
    let t22 = t32 * t33;
    let t34 = input["users"];
    let acc39 = 0;
    for (let users_pair_i36 = 0; users_pair_i36 < t34.length; users_pair_i36++) {
      let users_pair_el35 = t34[users_pair_i36];
      let t37 = users_pair_el35["uid"];
      let t25 = t22 + t37;
      let t38 = 1;
      let t28 = t25 + t38;
      acc39 += t28;
    }
    arr40.push(acc39);
  }
  return arr40;
}

export function _vertical(input) {
  let t31 = input["users"];
  const totals41 = new Map();
  let seed42 = 0;
  for (let users_i33 = 0; users_i33 < t31.length; users_i33++) {
    let users_el32 = t31[users_i33];
    let t34 = 2;
    let t35 = users_el32["uid"];
    let t24 = t34 * t35;
    let t36 = input["users"];
    for (let users_pair_i38 = 0; users_pair_i38 < t36.length; users_pair_i38++) {
      let users_pair_el37 = t36[users_pair_i38];
      let t39 = users_pair_el37["uid"];
      let t27 = t24 + t39;
      let t40 = 1;
      let t30 = t27 + t40;
      let acc43 = totals41.has(users_pair_i38) ? totals41.get(users_pair_i38) : seed42;
      acc43 += t30;
      totals41.set(users_pair_i38, acc43);
    }
  }
  let arr46 = [];
  for (let users_i45 = 0; users_i45 < t31.length; users_i45++) {
    let users_el44 = t31[users_i45];
    let t18 = totals41.has(users_i45) ? totals41.get(users_i45) : seed42;
    arr46.push(t18);
  }
  return arr46;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t15 = input["users"];
  const totals26 = new Map();
  let seed27 = 0;
  let arr31 = [];
  for (let users_i17 = 0; users_i17 < t15.length; users_i17++) {
    let users_el16 = t15[users_i17];
    let t18 = 2;
    let t19 = users_el16["uid"];
    let t6 = t18 * t19;
    let t20 = input["users"];
    let acc25 = 0;
    for (let users_pair_i22 = 0; users_pair_i22 < t20.length; users_pair_i22++) {
      let users_pair_el21 = t20[users_pair_i22];
      let t23 = users_pair_el21["uid"];
      let t9 = t6 + t23;
      let t24 = 1;
      let t12 = t9 + t24;
      acc25 += t12;
      let acc28 = totals26.has(users_pair_i22) ? totals26.get(users_pair_i22) : seed27;
      acc28 += t12;
      totals26.set(users_pair_i22, acc28);
    }
    arr31.push(acc25);
  }
  let arr32 = [];
  for (let users_i30 = 0; users_i30 < t15.length; users_i30++) {
    let users_el29 = t15[users_i30];
    let t14 = totals26.has(users_i30) ? totals26.get(users_i30) : seed27;
    arr32.push(t14);
  }
  let joint_result = { "horizontal": arr31, "vertical": arr32 };
  return joint_result;
}
