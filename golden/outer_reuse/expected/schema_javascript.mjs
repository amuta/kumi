const __kumiInputContract = {"users":{"kind":"array","element":{"kind":"hash","fields":{"uid":{"kind":"integer"},"gid":{"kind":"integer"}}}},"groups":{"kind":"array","element":{"kind":"hash","fields":{"gid":{"kind":"integer"}}}}};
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

export function _offset(input) {
  let t11 = input["users"];
  let arr16 = [];
  for (let users_i13 = 0; users_i13 < t11.length; users_i13++) {
    let users_el12 = t11[users_i13];
    let t14 = users_el12["uid"];
    let t15 = 1;
    let t7 = t14 + t15;
    arr16.push(t7);
  }
  return arr16;
}

export function _per_group(input) {
  let t22 = input["users"];
  let arr34 = [];
  for (let users_i24 = 0; users_i24 < t22.length; users_i24++) {
    let users_el23 = t22[users_i24];
    let t25 = users_el23["uid"];
    let t26 = 1;
    let t21 = t25 + t26;
    arr34.push(t21);
  }
  let t27 = input["groups"];
  let arr37 = [];
  for (let groups_i29 = 0; groups_i29 < t27.length; groups_i29++) {
    let groups_el28 = t27[groups_i29];
    let t30 = input["users"];
    let acc36 = 0;
    for (let users_pair_i32 = 0; users_pair_i32 < t30.length; users_pair_i32++) {
      let users_pair_el31 = t30[users_pair_i32];
      let t33 = groups_el28["gid"];
      let t35 = arr34[users_pair_i32];
      let t14 = t33 + t35;
      acc36 += t14;
    }
    arr37.push(acc36);
  }
  return arr37;
}

export function _per_user(input) {
  let t28 = input["users"];
  let arr39 = [];
  for (let users_i30 = 0; users_i30 < t28.length; users_i30++) {
    let users_el29 = t28[users_i30];
    let t31 = users_el29["uid"];
    let t32 = 1;
    let t27 = t31 + t32;
    arr39.push(t27);
  }
  let arr42 = [];
  for (let users_i34 = 0; users_i34 < t28.length; users_i34++) {
    let users_el33 = t28[users_i34];
    let t35 = input["users"];
    let acc41 = 0;
    for (let users_pair_i37 = 0; users_pair_i37 < t35.length; users_pair_i37++) {
      let users_pair_el36 = t35[users_pair_i37];
      let t38 = users_el33["uid"];
      let t40 = arr39[users_pair_i37];
      let t20 = t38 + t40;
      acc41 += t20;
    }
    arr42.push(acc41);
  }
  return arr42;
}

export function _total(input) {
  let t30 = input["users"];
  let acc35 = 0;
  for (let users_i32 = 0; users_i32 < t30.length; users_i32++) {
    let users_el31 = t30[users_i32];
    let t33 = users_el31["uid"];
    let t34 = 1;
    let t29 = t33 + t34;
    acc35 += t29;
  }
  return acc35;
}

export function _imported(input) {
  let t38 = input["users"];
  let arr50 = [];
  for (let users_i40 = 0; users_i40 < t38.length; users_i40++) {
    let users_el39 = t38[users_i40];
    let t41 = users_el39["uid"];
    let t42 = 1;
    let t37 = t41 + t42;
    arr50.push(t37);
  }
  let t43 = input["groups"];
  let arr53 = [];
  for (let groups_i45 = 0; groups_i45 < t43.length; groups_i45++) {
    let groups_el44 = t43[groups_i45];
    let t46 = input["users"];
    let acc52 = 0;
    for (let users_pair_i48 = 0; users_pair_i48 < t46.length; users_pair_i48++) {
      let users_pair_el47 = t46[users_pair_i48];
      let t49 = groups_el44["gid"];
      let t51 = arr50[users_pair_i48];
      let t31 = t49 + t51;
      acc52 += t31;
    }
    arr53.push(acc52);
  }
  return arr53;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t19 = input["users"];
  let arr31 = [];
  for (let users_i21 = 0; users_i21 < t19.length; users_i21++) {
    let users_el20 = t19[users_i21];
    let t22 = users_el20["uid"];
    let t23 = 1;
    let t10 = t22 + t23;
    arr31.push(t10);
  }
  let t24 = input["groups"];
  let arr44 = [];
  for (let groups_i26 = 0; groups_i26 < t24.length; groups_i26++) {
    let groups_el25 = t24[groups_i26];
    let t27 = input["users"];
    let acc33 = 0;
    for (let users_pair_i29 = 0; users_pair_i29 < t27.length; users_pair_i29++) {
      let users_pair_el28 = t27[users_pair_i29];
      let t30 = groups_el25["gid"];
      let t32 = arr31[users_pair_i29];
      let t12 = t30 + t32;
      acc33 += t12;
    }
    arr44.push(acc33);
  }
  let acc43 = 0;
  let arr45 = [];
  for (let users_i35 = 0; users_i35 < t19.length; users_i35++) {
    let users_el34 = t19[users_i35];
    let t36 = input["users"];
    let acc41 = 0;
    for (let users_pair_i38 = 0; users_pair_i38 < t36.length; users_pair_i38++) {
      let users_pair_el37 = t36[users_pair_i38];
      let t39 = users_el34["uid"];
      let t40 = arr31[users_pair_i38];
      let t16 = t39 + t40;
      acc41 += t16;
    }
    arr45.push(acc41);
    let t42 = arr31[users_i35];
    acc43 += t42;
  }
  let joint_result = { "per_group": arr44, "per_user": arr45, "total": acc43, "imported": arr44 };
  return joint_result;
}
