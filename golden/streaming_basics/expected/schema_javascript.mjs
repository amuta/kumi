const __kumiInputContract = {"items":{"kind":"array","element":{"kind":"hash","fields":{"price":{"kind":"float"},"qty":{"kind":"integer"}}}},"discount":{"kind":"float"}};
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
export function _items_subtotal(input) {
  let t8 = input["items"];
  let arr13 = [];
  for (let items_i10 = 0; items_i10 < t8.length; items_i10++) {
    let items_el9 = t8[items_i10];
    let t11 = items_el9["price"];
    let t12 = items_el9["qty"];
    let t7 = t11 * t12;
    arr13.push(t7);
  }
  return arr13;
}

export function _items_discounted(input) {
  let t16 = 1.0;
  let t17 = input["discount"];
  let t13 = t16 - t17;
  let t18 = input["items"];
  let arr22 = [];
  for (let items_i20 = 0; items_i20 < t18.length; items_i20++) {
    let items_el19 = t18[items_i20];
    let t21 = items_el19["price"];
    let t15 = t21 * t13;
    arr22.push(t15);
  }
  return arr22;
}

export function _items_is_big(input) {
  let t22 = input["items"];
  let arr27 = [];
  for (let items_i24 = 0; items_i24 < t22.length; items_i24++) {
    let items_el23 = t22[items_i24];
    let t25 = items_el23["price"];
    let t26 = 100.0;
    let t21 = t25 > t26;
    arr27.push(t21);
  }
  return arr27;
}

export function _items_effective(input) {
  let t42 = input["items"];
  let arr49 = [];
  for (let items_i44 = 0; items_i44 < t42.length; items_i44++) {
    let items_el43 = t42[items_i44];
    let t45 = items_el43["price"];
    let t46 = 100.0;
    let t34 = t45 > t46;
    let t47 = items_el43["qty"];
    let t41 = t45 * t47;
    let t48 = 0.9;
    let t26 = t41 * t48;
    let t28 = t34 ? t26 : t41;
    arr49.push(t28);
  }
  return arr49;
}

export function _total_qty(input) {
  let t33 = input["items"];
  let acc37 = 0;
  for (let items_i35 = 0; items_i35 < t33.length; items_i35++) {
    let items_el34 = t33[items_i35];
    let t36 = items_el34["qty"];
    acc37 += t36;
  }
  return acc37;
}

export function _cart_total(input) {
  let t42 = input["items"];
  let acc47 = 0.0;
  for (let items_i44 = 0; items_i44 < t42.length; items_i44++) {
    let items_el43 = t42[items_i44];
    let t45 = items_el43["price"];
    let t46 = items_el43["qty"];
    let t41 = t45 * t46;
    acc47 += t41;
  }
  return acc47;
}

export function _cart_total_effective(input) {
  let t54 = input["items"];
  let acc61 = 0.0;
  for (let items_i56 = 0; items_i56 < t54.length; items_i56++) {
    let items_el55 = t54[items_i56];
    let t57 = items_el55["price"];
    let t58 = 100.0;
    let t42 = t57 > t58;
    let t59 = items_el55["qty"];
    let t49 = t57 * t59;
    let t60 = 0.9;
    let t52 = t49 * t60;
    let t53 = t42 ? t52 : t49;
    acc61 += t53;
  }
  return acc61;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t32 = input["items"];
  let arr43 = [];
  let t37 = 1.0;
  let t38 = input["discount"];
  let t13 = t37 - t38;
  let acc47 = 0;
  let acc48 = 0.0;
  let acc49 = 0.0;
  let arr50 = [];
  let arr51 = [];
  let arr52 = [];
  for (let items_i34 = 0; items_i34 < t32.length; items_i34++) {
    let items_el33 = t32[items_i34];
    let t35 = items_el33["price"];
    let t36 = items_el33["qty"];
    let t7 = t35 * t36;
    arr43.push(t7);
    let t41 = items_el33["price"];
    let t15 = t41 * t13;
    arr50.push(t15);
    let t42 = 100.0;
    let t21 = t41 > t42;
    arr51.push(t21);
    let t44 = arr43[items_i34];
    let t45 = 0.9;
    let t24 = t44 * t45;
    let t25 = t21 ? t24 : t44;
    arr52.push(t25);
    let t46 = items_el33["qty"];
    acc47 += t46;
    acc48 += t44;
    acc49 += t25;
  }
  let joint_result = { "items_subtotal": arr43, "items_discounted": arr50, "items_is_big": arr51, "items_effective": arr52, "total_qty": acc47, "cart_total": acc48, "cart_total_effective": acc49 };
  return joint_result;
}

