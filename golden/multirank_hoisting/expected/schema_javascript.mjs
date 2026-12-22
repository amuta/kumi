const __kumiInputContract = {"batch":{"kind":"array","element":{"kind":"hash","fields":{"mean":{"kind":"float"},"row":{"kind":"array","element":{"kind":"hash","fields":{"scale":{"kind":"float"},"col":{"kind":"array","element":{"kind":"hash","fields":{"val":{"kind":"float"}}}}}}}}}},"global_offset":{"kind":"float"}};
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
export function _global_offset_plus(input) {
  let t4 = input["global_offset"];
  let t5 = 1.0;
  let t3 = t4 + t5;
  return t3;
}

export function _batch_bias(input) {
  let t13 = input["global_offset"];
  let t14 = 1.0;
  let t12 = t13 + t14;
  let t15 = input["batch"];
  let arr19 = [];
  for (let batch_i17 = 0; batch_i17 < t15.length; batch_i17++) {
    let batch_el16 = t15[batch_i17];
    let t18 = batch_el16["mean"];
    let t9 = t18 + t12;
    arr19.push(t9);
  }
  return arr19;
}

export function _row_scale2(input) {
  let t18 = input["batch"];
  let arr26 = [];
  for (let batch_i20 = 0; batch_i20 < t18.length; batch_i20++) {
    let batch_el19 = t18[batch_i20];
    let t21 = batch_el19["row"];
    let arr27 = [];
    for (let row_i23 = 0; row_i23 < t21.length; row_i23++) {
      let row_el22 = t21[row_i23];
      let t24 = row_el22["scale"];
      let t25 = 2.0;
      let t17 = t24 * t25;
      arr27.push(t17);
    }
    arr26.push(arr27);
  }
  return arr26;
}

export function _elem_affine(input) {
  let t47 = input["batch"];
  let t59 = input["global_offset"];
  let t60 = 1.0;
  let t44 = t59 + t60;
  let arr76 = [];
  for (let batch_i49 = 0; batch_i49 < t47.length; batch_i49++) {
    let batch_el48 = t47[batch_i49];
    let t50 = batch_el48["row"];
    let arr71 = [];
    for (let row_i52 = 0; row_i52 < t50.length; row_i52++) {
      let row_el51 = t50[row_i52];
      let t53 = row_el51["scale"];
      let t54 = 2.0;
      let t38 = t53 * t54;
      let t55 = row_el51["col"];
      let arr72 = [];
      for (let col_i57 = 0; col_i57 < t55.length; col_i57++) {
        let col_el56 = t55[col_i57];
        let t58 = col_el56["val"];
        let t27 = t58 * t38;
        arr72.push(t27);
      }
      arr71.push(arr72);
    }
    let t63 = batch_el48["mean"];
    let t46 = t63 + t44;
    let t64 = batch_el48["row"];
    let arr77 = [];
    for (let row_i66 = 0; row_i66 < t64.length; row_i66++) {
      let row_el65 = t64[row_i66];
      let t67 = row_el65["col"];
      let arr78 = [];
      for (let col_i69 = 0; col_i69 < t67.length; col_i69++) {
        let col_el68 = t67[col_i69];
        let t74 = arr71[row_i66];
        let t75 = t74[col_i69];
        let t30 = t75 + t46;
        arr78.push(t30);
      }
      arr77.push(arr78);
    }
    arr76.push(arr77);
  }
  return arr76;
}

export function _row_sum_affine(input) {
  let t60 = input["batch"];
  let t72 = input["global_offset"];
  let t73 = 1.0;
  let t55 = t72 + t73;
  let arr90 = [];
  for (let batch_i62 = 0; batch_i62 < t60.length; batch_i62++) {
    let batch_el61 = t60[batch_i62];
    let t63 = batch_el61["row"];
    let arr84 = [];
    for (let row_i65 = 0; row_i65 < t63.length; row_i65++) {
      let row_el64 = t63[row_i65];
      let t66 = row_el64["scale"];
      let t67 = 2.0;
      let t47 = t66 * t67;
      let t68 = row_el64["col"];
      let arr85 = [];
      for (let col_i70 = 0; col_i70 < t68.length; col_i70++) {
        let col_el69 = t68[col_i70];
        let t71 = col_el69["val"];
        let t49 = t71 * t47;
        arr85.push(t49);
      }
      arr84.push(arr85);
    }
    let t76 = batch_el61["mean"];
    let t57 = t76 + t55;
    let t77 = batch_el61["row"];
    let arr91 = [];
    for (let row_i79 = 0; row_i79 < t77.length; row_i79++) {
      let row_el78 = t77[row_i79];
      let t80 = row_el78["col"];
      let acc89 = 0.0;
      for (let col_i82 = 0; col_i82 < t80.length; col_i82++) {
        let col_el81 = t80[col_i82];
        let t87 = arr84[row_i79];
        let t88 = t87[col_i82];
        let t59 = t88 + t57;
        acc89 += t59;
      }
      arr91.push(acc89);
    }
    arr90.push(arr91);
  }
  return arr90;
}

export function _batch_total_affine(input) {
  let t63 = input["batch"];
  let t75 = input["global_offset"];
  let t76 = 1.0;
  let t57 = t75 + t76;
  let arr94 = [];
  for (let batch_i65 = 0; batch_i65 < t63.length; batch_i65++) {
    let batch_el64 = t63[batch_i65];
    let t66 = batch_el64["row"];
    let arr87 = [];
    for (let row_i68 = 0; row_i68 < t66.length; row_i68++) {
      let row_el67 = t66[row_i68];
      let t69 = row_el67["scale"];
      let t70 = 2.0;
      let t49 = t69 * t70;
      let t71 = row_el67["col"];
      let arr88 = [];
      for (let col_i73 = 0; col_i73 < t71.length; col_i73++) {
        let col_el72 = t71[col_i73];
        let t74 = col_el72["val"];
        let t51 = t74 * t49;
        arr88.push(t51);
      }
      arr87.push(arr88);
    }
    let t79 = batch_el64["mean"];
    let t59 = t79 + t57;
    let t80 = batch_el64["row"];
    let acc93 = 0.0;
    for (let row_i82 = 0; row_i82 < t80.length; row_i82++) {
      let row_el81 = t80[row_i82];
      let t83 = row_el81["col"];
      let acc92 = 0.0;
      for (let col_i85 = 0; col_i85 < t83.length; col_i85++) {
        let col_el84 = t83[col_i85];
        let t90 = arr87[row_i82];
        let t91 = t90[col_i85];
        let t61 = t91 + t59;
        acc92 += t61;
      }
      acc93 += acc92;
    }
    arr94.push(acc93);
  }
  return arr94;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t30 = input["global_offset"];
  let t31 = 1.0;
  let t3 = t30 + t31;
  let t32 = input["batch"];
  let arr47 = [];
  let arr48 = [];
  let arr50 = [];
  let arr53 = [];
  let arr55 = [];
  for (let batch_i34 = 0; batch_i34 < t32.length; batch_i34++) {
    let batch_el33 = t32[batch_i34];
    let t35 = batch_el33["mean"];
    let t8 = t35 + t3;
    arr47.push(t8);
    let t36 = batch_el33["row"];
    let acc46 = 0.0;
    let arr49 = [];
    let arr51 = [];
    let arr54 = [];
    for (let row_i38 = 0; row_i38 < t36.length; row_i38++) {
      let row_el37 = t36[row_i38];
      let t39 = row_el37["scale"];
      let t40 = 2.0;
      let t16 = t39 * t40;
      arr49.push(t16);
      let t41 = row_el37["col"];
      let acc45 = 0.0;
      let arr52 = [];
      for (let col_i43 = 0; col_i43 < t41.length; col_i43++) {
        let col_el42 = t41[col_i43];
        let t44 = col_el42["val"];
        let t25 = t44 * t16;
        let t27 = t25 + t8;
        arr52.push(t27);
        acc45 += t27;
      }
      arr51.push(arr52);
      arr54.push(acc45);
      acc46 += acc45;
    }
    arr53.push(arr54);
    arr50.push(arr51);
    arr48.push(arr49);
    arr55.push(acc46);
  }
  let joint_result = { "global_offset_plus": t3, "batch_bias": arr47, "row_scale2": arr48, "elem_affine": arr50, "row_sum_affine": arr53, "batch_total_affine": arr55 };
  return joint_result;
}

