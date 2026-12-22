const __kumiInputContract = {"cube":{"kind":"array","element":{"kind":"array","element":{"kind":"array","element":{"kind":"integer"}}}}};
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
export function _cube(input) {
  let t2 = input["cube"];
  return t2;
}

export function _layer(input) {
  let t4 = input["cube"];
  let arr8 = [];
  for (let cube_i6 = 0; cube_i6 < t4.length; cube_i6++) {
    let cube_el5 = t4[cube_i6];
    arr8.push(cube_el5);
  }
  return arr8;
}

export function _row(input) {
  let t7 = input["cube"];
  let arr13 = [];
  for (let cube_i9 = 0; cube_i9 < t7.length; cube_i9++) {
    let cube_el8 = t7[cube_i9];
    let arr14 = [];
    for (let layer_i11 = 0; layer_i11 < cube_el8.length; layer_i11++) {
      let layer_el10 = cube_el8[layer_i11];
      arr14.push(layer_el10);
    }
    arr13.push(arr14);
  }
  return arr13;
}

export function _cell(input) {
  let t11 = input["cube"];
  let arr19 = [];
  for (let cube_i13 = 0; cube_i13 < t11.length; cube_i13++) {
    let cube_el12 = t11[cube_i13];
    let arr20 = [];
    for (let layer_i15 = 0; layer_i15 < cube_el12.length; layer_i15++) {
      let layer_el14 = cube_el12[layer_i15];
      let arr21 = [];
      for (let row_i17 = 0; row_i17 < layer_el14.length; row_i17++) {
        let row_el16 = layer_el14[row_i17];
        arr21.push(row_el16);
      }
      arr20.push(arr21);
    }
    arr19.push(arr20);
  }
  return arr19;
}

export function _cell_over_limit(input) {
  let t18 = input["cube"];
  let arr26 = [];
  for (let cube_i20 = 0; cube_i20 < t18.length; cube_i20++) {
    let cube_el19 = t18[cube_i20];
    let arr27 = [];
    for (let layer_i22 = 0; layer_i22 < cube_el19.length; layer_i22++) {
      let layer_el21 = cube_el19[layer_i22];
      let arr28 = [];
      for (let row_i24 = 0; row_i24 < layer_el21.length; row_i24++) {
        let row_el23 = layer_el21[row_i24];
        let t25 = 100;
        let t17 = row_el23 > t25;
        arr28.push(t17);
      }
      arr27.push(arr28);
    }
    arr26.push(arr27);
  }
  return arr26;
}

export function _cell_sum(input) {
  let t34 = input["cube"];
  let arr44 = [];
  for (let cube_i36 = 0; cube_i36 < t34.length; cube_i36++) {
    let cube_el35 = t34[cube_i36];
    let arr45 = [];
    for (let layer_i38 = 0; layer_i38 < cube_el35.length; layer_i38++) {
      let layer_el37 = cube_el35[layer_i38];
      let acc43 = 0;
      for (let row_i40 = 0; row_i40 < layer_el37.length; row_i40++) {
        let row_el39 = layer_el37[row_i40];
        let t41 = 100;
        let t33 = row_el39 > t41;
        let t42 = 0;
        let t25 = t33 ? row_el39 : t42;
        acc43 += t25;
      }
      arr45.push(acc43);
    }
    arr44.push(arr45);
  }
  return arr44;
}

export function _count_over_limit(input) {
  let t43 = input["cube"];
  let acc55 = 0;
  for (let cube_i45 = 0; cube_i45 < t43.length; cube_i45++) {
    let cube_el44 = t43[cube_i45];
    let acc54 = 0;
    for (let layer_i47 = 0; layer_i47 < cube_el44.length; layer_i47++) {
      let layer_el46 = cube_el44[layer_i47];
      let acc53 = 0;
      for (let row_i49 = 0; row_i49 < layer_el46.length; row_i49++) {
        let row_el48 = layer_el46[row_i49];
        let t50 = 100;
        let t42 = row_el48 > t50;
        let t51 = 1;
        let t52 = 0;
        let t32 = t42 ? t51 : t52;
        acc53 += t32;
      }
      acc54 += acc53;
    }
    acc55 += acc54;
  }
  return acc55;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t34 = input["cube"];
  let acc47 = 0;
  let arr70 = [];
  for (let cube_i36 = 0; cube_i36 < t34.length; cube_i36++) {
    let cube_el35 = t34[cube_i36];
    let acc46 = 0;
    let arr71 = [];
    for (let layer_i38 = 0; layer_i38 < cube_el35.length; layer_i38++) {
      let layer_el37 = cube_el35[layer_i38];
      let acc43 = 0;
      let acc45 = 0;
      for (let row_i40 = 0; row_i40 < layer_el37.length; row_i40++) {
        let row_el39 = layer_el37[row_i40];
        let t41 = 100;
        let t17 = row_el39 > t41;
        let t42 = 0;
        let t24 = t17 ? row_el39 : t42;
        acc43 += t24;
        let t44 = 1;
        let t30 = t17 ? t44 : t42;
        acc45 += t30;
      }
      arr71.push(acc43);
      acc46 += acc45;
    }
    arr70.push(arr71);
    acc47 += acc46;
  }
  let t48 = input["cube"];
  let arr52 = [];
  let arr58 = [];
  let arr67 = [];
  for (let cube_i50 = 0; cube_i50 < t34.length; cube_i50++) {
    let cube_el49 = t34[cube_i50];
    arr52.push(cube_el49);
    let arr59 = [];
    for (let layer_i56 = 0; layer_i56 < cube_el49.length; layer_i56++) {
      let layer_el55 = cube_el49[layer_i56];
      arr59.push(layer_el55);
    }
    arr58.push(arr59);
    let arr68 = [];
    for (let layer_i63 = 0; layer_i63 < cube_el49.length; layer_i63++) {
      let layer_el62 = cube_el49[layer_i63];
      let arr69 = [];
      for (let row_i65 = 0; row_i65 < layer_el62.length; row_i65++) {
        let row_el64 = layer_el62[row_i65];
        arr69.push(row_el64);
      }
      arr68.push(arr69);
    }
    arr67.push(arr68);
  }
  let joint_result = { "cube": t48, "layer": arr52, "row": arr58, "cell": arr67, "cell_sum": arr70, "count_over_limit": acc47 };
  return joint_result;
}

