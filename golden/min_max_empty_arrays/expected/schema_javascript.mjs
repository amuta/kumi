const __kumiInputContract = {"regions":{"kind":"array","element":{"kind":"hash","fields":{"sales":{"kind":"array","element":{"kind":"hash","fields":{"amount":{"kind":"integer"}}}},"tags":{"kind":"array","element":{"kind":"hash","fields":{"label":{"kind":"string"}}}}}}}};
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
export function _region_max(input) {
  let t7 = input["regions"];
  let arr15 = [];
  for (let regions_i9 = 0; regions_i9 < t7.length; regions_i9++) {
    let regions_el8 = t7[regions_i9];
    let t10 = regions_el8["sales"];
    let acc14 = null;
    for (let sales_i12 = 0; sales_i12 < t10.length; sales_i12++) {
      let sales_el11 = t10[sales_i12];
      let t13 = sales_el11["amount"];
      if (acc14 === null) {
        acc14 = t13;
      } else if (t13 !== null) {
        acc14 = (t13 !== null && (acc14 === null || t13 > acc14)) ? t13 : acc14;
      }
    }
    arr15.push(acc14);
  }
  return arr15;
}

export function _region_min(input) {
  let t13 = input["regions"];
  let arr21 = [];
  for (let regions_i15 = 0; regions_i15 < t13.length; regions_i15++) {
    let regions_el14 = t13[regions_i15];
    let t16 = regions_el14["sales"];
    let acc20 = null;
    for (let sales_i18 = 0; sales_i18 < t16.length; sales_i18++) {
      let sales_el17 = t16[sales_i18];
      let t19 = sales_el17["amount"];
      if (acc20 === null) {
        acc20 = t19;
      } else if (t19 !== null) {
        acc20 = (t19 !== null && (acc20 === null || t19 < acc20)) ? t19 : acc20;
      }
    }
    arr21.push(acc20);
  }
  return arr21;
}

export function _region_labels(input) {
  let t19 = input["regions"];
  let arr27 = [];
  for (let regions_i21 = 0; regions_i21 < t19.length; regions_i21++) {
    let regions_el20 = t19[regions_i21];
    let t22 = regions_el20["tags"];
    let acc26 = "";
    for (let tags_i24 = 0; tags_i24 < t22.length; tags_i24++) {
      let tags_el23 = t22[tags_i24];
      let t25 = tags_el23["label"];
      acc26 += t25;
    }
    arr27.push(acc26);
  }
  return arr27;
}

export function _best_region_sale(input) {
  let t27 = input["regions"];
  let acc35 = null;
  for (let regions_i29 = 0; regions_i29 < t27.length; regions_i29++) {
    let regions_el28 = t27[regions_i29];
    let t30 = regions_el28["sales"];
    let acc34 = null;
    for (let sales_i32 = 0; sales_i32 < t30.length; sales_i32++) {
      let sales_el31 = t30[sales_i32];
      let t33 = sales_el31["amount"];
      if (acc34 === null) {
        acc34 = t33;
      } else if (t33 !== null) {
        acc34 = (t33 !== null && (acc34 === null || t33 > acc34)) ? t33 : acc34;
      }
    }
    if (acc35 === null) {
      acc35 = acc34;
    } else if (acc34 !== null) {
      acc35 = (acc34 !== null && (acc35 === null || acc34 > acc35)) ? acc34 : acc35;
    }
  }
  return acc35;
}

export function _worst_region_sale(input) {
  let t29 = input["regions"];
  let acc37 = null;
  for (let regions_i31 = 0; regions_i31 < t29.length; regions_i31++) {
    let regions_el30 = t29[regions_i31];
    let t32 = regions_el30["sales"];
    let acc36 = null;
    for (let sales_i34 = 0; sales_i34 < t32.length; sales_i34++) {
      let sales_el33 = t32[sales_i34];
      let t35 = sales_el33["amount"];
      if (acc36 === null) {
        acc36 = t35;
      } else if (t35 !== null) {
        acc36 = (t35 !== null && (acc36 === null || t35 < acc36)) ? t35 : acc36;
      }
    }
    if (acc37 === null) {
      acc37 = acc36;
    } else if (acc36 !== null) {
      acc37 = (acc36 !== null && (acc37 === null || acc36 < acc37)) ? acc36 : acc37;
    }
  }
  return acc37;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t21 = input["regions"];
  let acc35 = null;
  let acc36 = null;
  let arr37 = [];
  let arr38 = [];
  let arr39 = [];
  for (let regions_i23 = 0; regions_i23 < t21.length; regions_i23++) {
    let regions_el22 = t21[regions_i23];
    let t24 = regions_el22["sales"];
    let acc28 = null;
    let acc29 = null;
    for (let sales_i26 = 0; sales_i26 < t24.length; sales_i26++) {
      let sales_el25 = t24[sales_i26];
      let t27 = sales_el25["amount"];
      if (acc28 === null) {
        acc28 = t27;
      } else if (t27 !== null) {
        acc28 = (t27 !== null && (acc28 === null || t27 > acc28)) ? t27 : acc28;
      }
      if (acc29 === null) {
        acc29 = t27;
      } else if (t27 !== null) {
        acc29 = (t27 !== null && (acc29 === null || t27 < acc29)) ? t27 : acc29;
      }
    }
    arr37.push(acc28);
    arr38.push(acc29);
    let t30 = regions_el22["tags"];
    let acc34 = "";
    for (let tags_i32 = 0; tags_i32 < t30.length; tags_i32++) {
      let tags_el31 = t30[tags_i32];
      let t33 = tags_el31["label"];
      acc34 += t33;
    }
    arr39.push(acc34);
    if (acc35 === null) {
      acc35 = acc28;
    } else if (acc28 !== null) {
      acc35 = (acc28 !== null && (acc35 === null || acc28 > acc35)) ? acc28 : acc35;
    }
    if (acc36 === null) {
      acc36 = acc29;
    } else if (acc29 !== null) {
      acc36 = (acc29 !== null && (acc36 === null || acc29 < acc36)) ? acc29 : acc36;
    }
  }
  let joint_result = { "region_max": arr37, "region_min": arr38, "region_labels": arr39, "best_region_sale": acc35, "worst_region_sale": acc36 };
  return joint_result;
}

