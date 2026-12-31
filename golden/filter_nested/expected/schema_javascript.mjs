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
export function _members(input) {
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

export function _big_groups(input) {
  let t20 = input["groups"];
  let arr31 = [];
  for (let groups_i22 = 0; groups_i22 < t20.length; groups_i22++) {
    let groups_el21 = t20[groups_i22];
    let t23 = groups_el21["members"];
    let acc27 = 0;
    for (let members_i25 = 0; members_i25 < t23.length; members_i25++) {
      let members_el24 = t23[members_i25];
      let t26 = members_el24["name"];
      acc27 += 1;
    }
    let t28 = 0;
    let t13 = acc27 > t28;
    if (t13) {
      let t29 = groups_el21["gid"];
      arr31.push(t29);
    }
  }
  return arr31;
}

export function _sizes(input) {
  let t28 = input["groups"];
  let arr42 = [];
  for (let groups_i30 = 0; groups_i30 < t28.length; groups_i30++) {
    let groups_el29 = t28[groups_i30];
    let t31 = groups_el29["members"];
    let acc35 = 0;
    for (let members_i33 = 0; members_i33 < t31.length; members_i33++) {
      let members_el32 = t31[members_i33];
      let t34 = members_el32["name"];
      acc35 += 1;
    }
    let t36 = 0;
    let t20 = acc35 > t36;
    if (t20) {
      let t37 = groups_el29["members"];
      let acc41 = 0;
      for (let members_pair_i39 = 0; members_pair_i39 < t37.length; members_pair_i39++) {
        let members_pair_el38 = t37[members_pair_i39];
        let t40 = members_pair_el38["name"];
        acc41 += 1;
      }
      arr42.push(acc41);
    }
  }
  return arr42;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t12 = input["groups"];
  let arr26 = [];
  for (let groups_i14 = 0; groups_i14 < t12.length; groups_i14++) {
    let groups_el13 = t12[groups_i14];
    let t15 = groups_el13["members"];
    let acc19 = 0;
    for (let members_i17 = 0; members_i17 < t15.length; members_i17++) {
      let members_el16 = t15[members_i17];
      let t18 = members_el16["name"];
      acc19 += 1;
    }
    let t20 = 0;
    let t9 = acc19 > t20;
    if (t9) {
      let t21 = groups_el13["members"];
      let acc25 = 0;
      for (let members_pair_i23 = 0; members_pair_i23 < t21.length; members_pair_i23++) {
        let members_pair_el22 = t21[members_pair_i23];
        let t24 = members_pair_el22["name"];
        acc25 += 1;
      }
      arr26.push(acc25);
    }
  }
  let joint_result = { "sizes": arr26 };
  return joint_result;
}
