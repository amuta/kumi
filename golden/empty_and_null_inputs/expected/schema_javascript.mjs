const __kumiInputContract = {"regions":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"},"sales":{"kind":"array","element":{"kind":"hash","fields":{"amount":{"kind":"integer"}}}}}}},"adjustment":{"kind":"integer"}};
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
export function _regional_sales(input) {
  let t7 = input["regions"];
  let arr15 = [];
  for (let regions_i9 = 0; regions_i9 < t7.length; regions_i9++) {
    let regions_el8 = t7[regions_i9];
    let t10 = regions_el8["sales"];
    let acc14 = 0;
    for (let sales_i12 = 0; sales_i12 < t10.length; sales_i12++) {
      let sales_el11 = t10[sales_i12];
      let t13 = sales_el11["amount"];
      acc14 += t13;
    }
    arr15.push(acc14);
  }
  return arr15;
}

export function _total_sales(input) {
  let t15 = input["regions"];
  let acc23 = 0;
  for (let regions_i17 = 0; regions_i17 < t15.length; regions_i17++) {
    let regions_el16 = t15[regions_i17];
    let t18 = regions_el16["sales"];
    let acc22 = 0;
    for (let sales_i20 = 0; sales_i20 < t18.length; sales_i20++) {
      let sales_el19 = t18[sales_i20];
      let t21 = sales_el19["amount"];
      acc22 += t21;
    }
    acc23 += acc22;
  }
  return acc23;
}

export function _adjusted_total(input) {
  let t19 = input["regions"];
  let acc27 = 0;
  for (let regions_i21 = 0; regions_i21 < t19.length; regions_i21++) {
    let regions_el20 = t19[regions_i21];
    let t22 = regions_el20["sales"];
    let acc26 = 0;
    for (let sales_i24 = 0; sales_i24 < t22.length; sales_i24++) {
      let sales_el23 = t22[sales_i24];
      let t25 = sales_el23["amount"];
      acc26 += t25;
    }
    acc27 += acc26;
  }
  let t28 = input["adjustment"];
  let t11 = acc27 + t28;
  return t11;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t10 = input["regions"];
  let acc18 = 0;
  let arr20 = [];
  for (let regions_i12 = 0; regions_i12 < t10.length; regions_i12++) {
    let regions_el11 = t10[regions_i12];
    let t13 = regions_el11["sales"];
    let acc17 = 0;
    for (let sales_i15 = 0; sales_i15 < t13.length; sales_i15++) {
      let sales_el14 = t13[sales_i15];
      let t16 = sales_el14["amount"];
      acc17 += t16;
    }
    arr20.push(acc17);
    acc18 += acc17;
  }
  let t19 = input["adjustment"];
  let t9 = acc18 + t19;
  let joint_result = { "regional_sales": arr20, "total_sales": acc18, "adjusted_total": t9 };
  return joint_result;
}

