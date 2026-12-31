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
  let t32 = input["cube"];
  let arr41 = [];
  for (let cube_i34 = 0; cube_i34 < t32.length; cube_i34++) {
    let cube_el33 = t32[cube_i34];
    let arr42 = [];
    for (let layer_i36 = 0; layer_i36 < cube_el33.length; layer_i36++) {
      let layer_el35 = cube_el33[layer_i36];
      let acc40 = 0;
      for (let row_i38 = 0; row_i38 < layer_el35.length; row_i38++) {
        let row_el37 = layer_el35[row_i38];
        let t39 = 100;
        let t31 = row_el37 > t39;
        if (t31) {
          acc40 += row_el37;
        }
      }
      arr42.push(acc40);
    }
    arr41.push(arr42);
  }
  return arr41;
}

export function _count_over_limit(input) {
  let t39 = input["cube"];
  let acc50 = 0;
  for (let cube_i41 = 0; cube_i41 < t39.length; cube_i41++) {
    let cube_el40 = t39[cube_i41];
    let acc49 = 0;
    for (let layer_i43 = 0; layer_i43 < cube_el40.length; layer_i43++) {
      let layer_el42 = cube_el40[layer_i43];
      let acc48 = 0;
      for (let row_i45 = 0; row_i45 < layer_el42.length; row_i45++) {
        let row_el44 = layer_el42[row_i45];
        let t46 = 100;
        let t38 = row_el44 > t46;
        if (t38) {
          let t47 = 1;
          acc48 += t47;
        }
      }
      acc49 += acc48;
    }
    acc50 += acc49;
  }
  return acc50;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t30 = input["cube"];
  let acc42 = 0;
  let arr65 = [];
  let t43 = input["cube"];
  let arr47 = [];
  let arr53 = [];
  let arr62 = [];
  for (let cube_i32 = 0; cube_i32 < t30.length; cube_i32++) {
    let cube_el31 = t30[cube_i32];
    let acc41 = 0;
    let arr66 = [];
    for (let layer_i34 = 0; layer_i34 < cube_el31.length; layer_i34++) {
      let layer_el33 = cube_el31[layer_i34];
      let acc38 = 0;
      let acc40 = 0;
      for (let row_i36 = 0; row_i36 < layer_el33.length; row_i36++) {
        let row_el35 = layer_el33[row_i36];
        let t37 = 100;
        let t21 = row_el35 > t37;
        if (t21) {
          acc38 += row_el35;
          let t39 = 1;
          acc40 += t39;
        }
      }
      arr66.push(acc38);
      acc41 += acc40;
    }
    arr65.push(arr66);
    acc42 += acc41;
    arr47.push(cube_el31);
    let arr54 = [];
    for (let layer_i51 = 0; layer_i51 < cube_el31.length; layer_i51++) {
      let layer_el50 = cube_el31[layer_i51];
      arr54.push(layer_el50);
    }
    arr53.push(arr54);
    let arr63 = [];
    for (let layer_i58 = 0; layer_i58 < cube_el31.length; layer_i58++) {
      let layer_el57 = cube_el31[layer_i58];
      let arr64 = [];
      for (let row_i60 = 0; row_i60 < layer_el57.length; row_i60++) {
        let row_el59 = layer_el57[row_i60];
        arr64.push(row_el59);
      }
      arr63.push(arr64);
    }
    arr62.push(arr63);
  }
  let joint_result = { "cube": t43, "layer": arr47, "row": arr53, "cell": arr62, "cell_sum": arr65, "count_over_limit": acc42 };
  return joint_result;
}

