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
export function _by_gid(input) {
  let t5 = input["users"];
  const totals9 = new Map();
  for (let users_i7 = 0; users_i7 < t5.length; users_i7++) {
    let users_el6 = t5[users_i7];
    let t8 = users_el6["gid"];
    totals9.set(t8, t8);
  }
  const keys10 = Array.from(totals9.keys());
  let arr13 = [];
  for (let key_index12 = 0; key_index12 < keys10.length; key_index12++) {
    let key11 = keys10[key_index12];
    arr13.push(key11);
  }
  return arr13;
}

export function _sizes(input) {
  let t12 = input["users"];
  const totals16 = new Map();
  let seed17 = 0;
  for (let users_i14 = 0; users_i14 < t12.length; users_i14++) {
    let users_el13 = t12[users_i14];
    let t15 = users_el13["gid"];
    let acc18 = totals16.has(t15) ? totals16.get(t15) : seed17;
    let t19 = users_el13["uid"];
    acc18 += 1;
    totals16.set(t15, acc18);
  }
  const keys20 = Array.from(totals16.keys());
  let arr23 = [];
  for (let key_index22 = 0; key_index22 < keys20.length; key_index22++) {
    let key21 = keys20[key_index22];
    let t11 = totals16.has(key21) ? totals16.get(key21) : seed17;
    arr23.push(t11);
  }
  return arr23;
}

export function _totals(input) {
  let t19 = input["users"];
  const totals23 = new Map();
  let seed24 = 0;
  for (let users_i21 = 0; users_i21 < t19.length; users_i21++) {
    let users_el20 = t19[users_i21];
    let t22 = users_el20["gid"];
    let acc25 = totals23.has(t22) ? totals23.get(t22) : seed24;
    let t26 = users_el20["uid"];
    acc25 += t26;
    totals23.set(t22, acc25);
  }
  const keys27 = Array.from(totals23.keys());
  let arr30 = [];
  for (let key_index29 = 0; key_index29 < keys27.length; key_index29++) {
    let key28 = keys27[key_index29];
    let t18 = totals23.has(key28) ? totals23.get(key28) : seed24;
    arr30.push(t18);
  }
  return arr30;
}

export function _total_count(input) {
  let t28 = input["users"];
  const totals32 = new Map();
  let seed33 = 0;
  for (let users_i30 = 0; users_i30 < t28.length; users_i30++) {
    let users_el29 = t28[users_i30];
    let t31 = users_el29["gid"];
    let acc34 = totals32.has(t31) ? totals32.get(t31) : seed33;
    let t35 = users_el29["uid"];
    acc34 += 1;
    totals32.set(t31, acc34);
  }
  const keys36 = Array.from(totals32.keys());
  let acc39 = 0;
  for (let key_index38 = 0; key_index38 < keys36.length; key_index38++) {
    let key37 = keys36[key_index38];
    let t27 = totals32.has(key37) ? totals32.get(key37) : seed33;
    acc39 += t27;
  }
  return acc39;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t20 = input["users"];
  const totals24 = new Map();
  for (let users_i22 = 0; users_i22 < t20.length; users_i22++) {
    let users_el21 = t20[users_i22];
    let t23 = users_el21["gid"];
    totals24.set(t23, t23);
  }
  const keys25 = Array.from(totals24.keys());
  let arr51 = [];
  for (let key_index27 = 0; key_index27 < keys25.length; key_index27++) {
    let key26 = keys25[key_index27];
    arr51.push(key26);
  }
  const totals31 = new Map();
  let seed32 = 0;
  for (let users_i29 = 0; users_i29 < t20.length; users_i29++) {
    let users_el28 = t20[users_i29];
    let t30 = users_el28["gid"];
    let acc33 = totals31.has(t30) ? totals31.get(t30) : seed32;
    let t34 = users_el28["uid"];
    acc33 += 1;
    totals31.set(t30, acc33);
  }
  const keys35 = Array.from(totals31.keys());
  let arr48 = [];
  for (let key_index37 = 0; key_index37 < keys35.length; key_index37++) {
    let key36 = keys35[key_index37];
    let t11 = totals31.has(key36) ? totals31.get(key36) : seed32;
    arr48.push(t11);
  }
  const totals41 = new Map();
  let seed42 = 0;
  for (let users_i39 = 0; users_i39 < t20.length; users_i39++) {
    let users_el38 = t20[users_i39];
    let t40 = users_el38["gid"];
    let acc43 = totals41.has(t40) ? totals41.get(t40) : seed42;
    let t44 = users_el38["uid"];
    acc43 += t44;
    totals41.set(t40, acc43);
  }
  const keys45 = Array.from(totals41.keys());
  let acc50 = 0;
  let arr52 = [];
  for (let key_index47 = 0; key_index47 < keys45.length; key_index47++) {
    let key46 = keys45[key_index47];
    let t18 = totals41.has(key46) ? totals41.get(key46) : seed42;
    arr52.push(t18);
    let t49 = arr48[key_index47];
    acc50 += t49;
  }
  let joint_result = { "by_gid": arr51, "sizes": arr48, "totals": arr52, "total_count": acc50 };
  return joint_result;
}
