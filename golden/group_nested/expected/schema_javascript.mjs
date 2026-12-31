const __kumiInputContract = {"groups":{"kind":"array","element":{"kind":"hash","fields":{"gid":{"kind":"integer"},"name":{"kind":"string"},"members":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"}}}}}}}};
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
export function _names(input) {
  let t6 = input["groups"];
  let arr14 = [];
  for (let groups_i8 = 0; groups_i8 < t6.length; groups_i8++) {
    let groups_el7 = t6[groups_i8];
    let t9 = groups_el7["members"];
    let arr15 = [];
    for (let members_i11 = 0; members_i11 < t9.length; members_i11++) {
      let members_el10 = t9[members_i11];
      let t12 = members_el10["name"];
      arr15.push(t12);
    }
    arr14.push(arr15);
  }
  return arr14;
}

export function _members_by_name(input) {
  let t13 = input["groups"];
  let arr24 = [];
  for (let groups_i15 = 0; groups_i15 < t13.length; groups_i15++) {
    let groups_el14 = t13[groups_i15];
    let t16 = groups_el14["members"];
    const totals20 = new Map();
    for (let members_i18 = 0; members_i18 < t16.length; members_i18++) {
      let members_el17 = t16[members_i18];
      let t19 = members_el17["name"];
      totals20.set(t19, t19);
    }
    const keys21 = Array.from(totals20.keys());
    let arr25 = [];
    for (let key_index23 = 0; key_index23 < keys21.length; key_index23++) {
      let key22 = keys21[key_index23];
      arr25.push(key22);
    }
    arr24.push(arr25);
  }
  return arr24;
}

export function _sizes(input) {
  let t16 = input["groups"];
  let arr29 = [];
  for (let groups_i18 = 0; groups_i18 < t16.length; groups_i18++) {
    let groups_el17 = t16[groups_i18];
    let t19 = groups_el17["members"];
    const totals23 = new Map();
    let seed24 = 0;
    for (let members_i21 = 0; members_i21 < t19.length; members_i21++) {
      let members_el20 = t19[members_i21];
      let t22 = members_el20["name"];
      let acc25 = totals23.has(t22) ? totals23.get(t22) : seed24;
      acc25 += 1;
      totals23.set(t22, acc25);
    }
    const keys26 = Array.from(totals23.keys());
    let arr30 = [];
    for (let key_index28 = 0; key_index28 < keys26.length; key_index28++) {
      let key27 = keys26[key_index28];
      let t10 = totals23.has(key27) ? totals23.get(key27) : seed24;
      arr30.push(t10);
    }
    arr29.push(arr30);
  }
  return arr29;
}

export function _totals(input) {
  let t19 = input["groups"];
  let arr33 = [];
  for (let groups_i21 = 0; groups_i21 < t19.length; groups_i21++) {
    let groups_el20 = t19[groups_i21];
    let t22 = groups_el20["members"];
    const totals26 = new Map();
    let seed27 = 0;
    for (let members_i24 = 0; members_i24 < t22.length; members_i24++) {
      let members_el23 = t22[members_i24];
      let t25 = members_el23["name"];
      let acc28 = totals26.has(t25) ? totals26.get(t25) : seed27;
      acc28 += 1;
      totals26.set(t25, acc28);
    }
    const keys29 = Array.from(totals26.keys());
    let acc32 = 0;
    for (let key_index31 = 0; key_index31 < keys29.length; key_index31++) {
      let key30 = keys29[key_index31];
      let t18 = totals26.has(key30) ? totals26.get(key30) : seed27;
      acc32 += t18;
    }
    arr33.push(acc32);
  }
  return arr33;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t9 = input["groups"];
  let arr30 = [];
  let arr32 = [];
  let arr34 = [];
  for (let groups_i11 = 0; groups_i11 < t9.length; groups_i11++) {
    let groups_el10 = t9[groups_i11];
    let t12 = groups_el10["members"];
    const totals16 = new Map();
    for (let members_i14 = 0; members_i14 < t12.length; members_i14++) {
      let members_el13 = t12[members_i14];
      let t15 = members_el13["name"];
      totals16.set(t15, t15);
    }
    const keys17 = Array.from(totals16.keys());
    let arr31 = [];
    for (let key_index19 = 0; key_index19 < keys17.length; key_index19++) {
      let key18 = keys17[key_index19];
      arr31.push(key18);
    }
    arr30.push(arr31);
    const totals23 = new Map();
    let seed24 = 0;
    for (let members_i21 = 0; members_i21 < t12.length; members_i21++) {
      let members_el20 = t12[members_i21];
      let t22 = members_el20["name"];
      let acc25 = totals23.has(t22) ? totals23.get(t22) : seed24;
      acc25 += 1;
      totals23.set(t22, acc25);
    }
    const keys26 = Array.from(totals23.keys());
    let acc29 = 0;
    let arr33 = [];
    for (let key_index28 = 0; key_index28 < keys26.length; key_index28++) {
      let key27 = keys26[key_index28];
      let t7 = totals23.has(key27) ? totals23.get(key27) : seed24;
      arr33.push(t7);
      acc29 += t7;
    }
    arr32.push(arr33);
    arr34.push(acc29);
  }
  let joint_result = { "members_by_name": arr30, "sizes": arr32, "totals": arr34 };
  return joint_result;
}
