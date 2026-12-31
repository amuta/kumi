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

export function _by_gid(input) {
  let t8 = input["users"];
  const totals12 = new Map();
  for (let users_i10 = 0; users_i10 < t8.length; users_i10++) {
    let users_el9 = t8[users_i10];
    let t11 = users_el9["gid"];
    totals12.set(t11, t11);
  }
  const keys13 = Array.from(totals12.keys());
  let arr16 = [];
  for (let key_index15 = 0; key_index15 < keys13.length; key_index15++) {
    let key14 = keys13[key_index15];
    arr16.push(key14);
  }
  return arr16;
}

export function _by_flag(input) {
  let t16 = input["users"];
  const totals21 = new Map();
  for (let users_i18 = 0; users_i18 < t16.length; users_i18++) {
    let users_el17 = t16[users_i18];
    let t19 = users_el17["uid"];
    let t20 = 1000;
    let t11 = t19 > t20;
    totals21.set(t11, t11);
  }
  const keys22 = Array.from(totals21.keys());
  let arr25 = [];
  for (let key_index24 = 0; key_index24 < keys22.length; key_index24++) {
    let key23 = keys22[key_index24];
    arr25.push(key23);
  }
  return arr25;
}

export function _gid_counts(input) {
  let t21 = input["users"];
  const totals25 = new Map();
  let seed26 = 0;
  for (let users_i23 = 0; users_i23 < t21.length; users_i23++) {
    let users_el22 = t21[users_i23];
    let t24 = users_el22["gid"];
    let acc27 = totals25.has(t24) ? totals25.get(t24) : seed26;
    let t28 = users_el22["uid"];
    acc27 += 1;
    totals25.set(t24, acc27);
  }
  const keys29 = Array.from(totals25.keys());
  let arr32 = [];
  for (let key_index31 = 0; key_index31 < keys29.length; key_index31++) {
    let key30 = keys29[key_index31];
    let t17 = totals25.has(key30) ? totals25.get(key30) : seed26;
    arr32.push(t17);
  }
  return arr32;
}

export function _flag_counts(input) {
  let t27 = input["users"];
  const totals32 = new Map();
  let seed33 = 0;
  for (let users_i29 = 0; users_i29 < t27.length; users_i29++) {
    let users_el28 = t27[users_i29];
    let t30 = users_el28["uid"];
    let t31 = 1000;
    let t22 = t30 > t31;
    let acc34 = totals32.has(t22) ? totals32.get(t22) : seed33;
    acc34 += 1;
    totals32.set(t22, acc34);
  }
  const keys35 = Array.from(totals32.keys());
  let arr38 = [];
  for (let key_index37 = 0; key_index37 < keys35.length; key_index37++) {
    let key36 = keys35[key_index37];
    let t23 = totals32.has(key36) ? totals32.get(key36) : seed33;
    arr38.push(t23);
  }
  return arr38;
}

export function _total(input) {
  let t29 = input["users"];
  let acc33 = 0;
  for (let users_i31 = 0; users_i31 < t29.length; users_i31++) {
    let users_el30 = t29[users_i31];
    let t32 = users_el30["uid"];
    acc33 += t32;
  }
  return acc33;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t13 = input["users"];
  const totals17 = new Map();
  let seed18 = 0;
  for (let users_i15 = 0; users_i15 < t13.length; users_i15++) {
    let users_el14 = t13[users_i15];
    let t16 = users_el14["gid"];
    let acc19 = totals17.has(t16) ? totals17.get(t16) : seed18;
    let t20 = users_el14["uid"];
    acc19 += 1;
    totals17.set(t16, acc19);
  }
  const keys21 = Array.from(totals17.keys());
  let arr38 = [];
  for (let key_index23 = 0; key_index23 < keys21.length; key_index23++) {
    let key22 = keys21[key_index23];
    let t7 = totals17.has(key22) ? totals17.get(key22) : seed18;
    arr38.push(t7);
  }
  const totals28 = new Map();
  let seed29 = 0;
  for (let users_i25 = 0; users_i25 < t13.length; users_i25++) {
    let users_el24 = t13[users_i25];
    let t26 = users_el24["uid"];
    let t27 = 1000;
    let t10 = t26 > t27;
    let acc30 = totals28.has(t10) ? totals28.get(t10) : seed29;
    acc30 += 1;
    totals28.set(t10, acc30);
  }
  const keys31 = Array.from(totals28.keys());
  let arr39 = [];
  for (let key_index33 = 0; key_index33 < keys31.length; key_index33++) {
    let key32 = keys31[key_index33];
    let t11 = totals28.has(key32) ? totals28.get(key32) : seed29;
    arr39.push(t11);
  }
  let acc37 = 0;
  for (let users_i35 = 0; users_i35 < t13.length; users_i35++) {
    let users_el34 = t13[users_i35];
    let t36 = users_el34["uid"];
    acc37 += t36;
  }
  let joint_result = { "gid_counts": arr38, "flag_counts": arr39, "total": acc37 };
  return joint_result;
}
