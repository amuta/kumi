const __kumiInputContract = {"pixels":{"kind":"array","element":{"kind":"hash","fields":{"px":{"kind":"float"}}}},"lights":{"kind":"array","element":{"kind":"hash","fields":{"bx":{"kind":"float"},"r":{"kind":"float"},"ph":{"kind":"float"},"glow":{"kind":"float"},"wr":{"kind":"float"}}}},"step":{"kind":"integer"}};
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
export function _t(input) {
  let t5 = input["step"];
  let t2 = __core_to_float(t5);
  let t6 = 0.03;
  let t4 = t2 * t6;
  return t4;
}

export function _px(input) {
  let t8 = input["pixels"];
  let arr13 = [];
  for (let pixels_i10 = 0; pixels_i10 < t8.length; pixels_i10++) {
    let pixels_el9 = t8[pixels_i10];
    let t11 = pixels_el9["px"];
    arr13.push(t11);
  }
  return arr13;
}

export function _lbx(input) {
  let t12 = input["lights"];
  let arr17 = [];
  for (let lights__o_i14 = 0; lights__o_i14 < t12.length; lights__o_i14++) {
    let lights__o_el13 = t12[lights__o_i14];
    let t15 = lights__o_el13["bx"];
    arr17.push(t15);
  }
  return arr17;
}

export function _lr(input) {
  let t16 = input["lights"];
  let arr21 = [];
  for (let lights__o_i18 = 0; lights__o_i18 < t16.length; lights__o_i18++) {
    let lights__o_el17 = t16[lights__o_i18];
    let t19 = lights__o_el17["r"];
    arr21.push(t19);
  }
  return arr21;
}

export function _lph(input) {
  let t20 = input["lights"];
  let arr25 = [];
  for (let lights__o_i22 = 0; lights__o_i22 < t20.length; lights__o_i22++) {
    let lights__o_el21 = t20[lights__o_i22];
    let t23 = lights__o_el21["ph"];
    arr25.push(t23);
  }
  return arr25;
}

export function _lglow(input) {
  let t24 = input["lights"];
  let arr29 = [];
  for (let lights__o_i26 = 0; lights__o_i26 < t24.length; lights__o_i26++) {
    let lights__o_el25 = t24[lights__o_i26];
    let t27 = lights__o_el25["glow"];
    arr29.push(t27);
  }
  return arr29;
}

export function _lwr(input) {
  let t28 = input["lights"];
  let arr33 = [];
  for (let lights__o_i30 = 0; lights__o_i30 < t28.length; lights__o_i30++) {
    let lights__o_el29 = t28[lights__o_i30];
    let t31 = lights__o_el29["wr"];
    arr33.push(t31);
  }
  return arr33;
}

export function _lx(input) {
  let t53 = input["step"];
  let t42 = __core_to_float(t53);
  let t54 = 0.03;
  let t44 = t42 * t54;
  let t55 = input["lights"];
  let arr61 = [];
  for (let lights__o_i57 = 0; lights__o_i57 < t55.length; lights__o_i57++) {
    let lights__o_el56 = t55[lights__o_i57];
    let t58 = lights__o_el56["ph"];
    let t32 = t44 + t58;
    let t33 = Math.cos(t32);
    let t59 = lights__o_el56["r"];
    let t35 = t33 * t59;
    let t60 = lights__o_el56["bx"];
    let t36 = t60 + t35;
    arr61.push(t36);
  }
  return arr61;
}

export function _dx(input) {
  let t66 = input["step"];
  let t50 = __core_to_float(t66);
  let t67 = 0.03;
  let t52 = t50 * t67;
  let t68 = input["lights"];
  let arr81 = [];
  for (let lights__o_i70 = 0; lights__o_i70 < t68.length; lights__o_i70++) {
    let lights__o_el69 = t68[lights__o_i70];
    let t71 = lights__o_el69["ph"];
    let t58 = t52 + t71;
    let t59 = Math.cos(t58);
    let t72 = lights__o_el69["r"];
    let t64 = t59 * t72;
    let t73 = lights__o_el69["bx"];
    let t65 = t73 + t64;
    arr81.push(t65);
  }
  let t74 = input["pixels"];
  let arr83 = [];
  for (let pixels_i76 = 0; pixels_i76 < t74.length; pixels_i76++) {
    let pixels_el75 = t74[pixels_i76];
    let t77 = input["lights"];
    let arr84 = [];
    for (let lights__o_i79 = 0; lights__o_i79 < t77.length; lights__o_i79++) {
      let lights__o_el78 = t77[lights__o_i79];
      let t80 = pixels_el75["px"];
      let t82 = arr81[lights__o_i79];
      let t41 = t80 - t82;
      arr84.push(t41);
    }
    arr83.push(arr84);
  }
  return arr83;
}

export function _intensity(input) {
  let t82 = input["step"];
  let t64 = __core_to_float(t82);
  let t83 = 0.03;
  let t66 = t64 * t83;
  let t84 = input["lights"];
  let arr97 = [];
  for (let lights__o_i86 = 0; lights__o_i86 < t84.length; lights__o_i86++) {
    let lights__o_el85 = t84[lights__o_i86];
    let t87 = lights__o_el85["ph"];
    let t72 = t66 + t87;
    let t73 = Math.cos(t72);
    let t88 = lights__o_el85["r"];
    let t78 = t73 * t88;
    let t89 = lights__o_el85["bx"];
    let t79 = t89 + t78;
    arr97.push(t79);
  }
  let t90 = input["pixels"];
  let arr101 = [];
  for (let pixels_i92 = 0; pixels_i92 < t90.length; pixels_i92++) {
    let pixels_el91 = t90[pixels_i92];
    let t93 = input["lights"];
    let arr102 = [];
    for (let lights__o_i95 = 0; lights__o_i95 < t93.length; lights__o_i95++) {
      let lights__o_el94 = t93[lights__o_i95];
      let t96 = pixels_el91["px"];
      let t98 = arr97[lights__o_i95];
      let t81 = t96 - t98;
      let t46 = t81 * t81;
      let t99 = 0.01;
      let t49 = t46 + t99;
      let t100 = lights__o_el94["glow"];
      let t50 = t100 / t49;
      arr102.push(t50);
    }
    arr101.push(arr102);
  }
  return arr101;
}

export function _brightness(input) {
  let t97 = input["step"];
  let t70 = __core_to_float(t97);
  let t98 = 0.03;
  let t72 = t70 * t98;
  let t99 = input["lights"];
  let arr112 = [];
  for (let lights__o_i101 = 0; lights__o_i101 < t99.length; lights__o_i101++) {
    let lights__o_el100 = t99[lights__o_i101];
    let t102 = lights__o_el100["ph"];
    let t78 = t72 + t102;
    let t79 = Math.cos(t78);
    let t103 = lights__o_el100["r"];
    let t84 = t79 * t103;
    let t104 = lights__o_el100["bx"];
    let t85 = t104 + t84;
    arr112.push(t85);
  }
  let t105 = input["pixels"];
  let arr118 = [];
  for (let pixels_i107 = 0; pixels_i107 < t105.length; pixels_i107++) {
    let pixels_el106 = t105[pixels_i107];
    let t108 = input["lights"];
    let acc117 = 0.0;
    for (let lights__o_i110 = 0; lights__o_i110 < t108.length; lights__o_i110++) {
      let lights__o_el109 = t108[lights__o_i110];
      let t111 = pixels_el106["px"];
      let t113 = arr112[lights__o_i110];
      let t87 = t111 - t113;
      let t88 = t87 * t87;
      let t114 = 0.01;
      let t91 = t88 + t114;
      let t115 = lights__o_el109["glow"];
      let t92 = t115 / t91;
      let t116 = lights__o_el109["wr"];
      let t54 = t92 * t116;
      acc117 += t54;
    }
    arr118.push(acc117);
  }
  return arr118;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t45 = input["step"];
  let t15 = __core_to_float(t45);
  let t46 = 0.03;
  let t17 = t15 * t46;
  let t47 = input["lights"];
  let arr60 = [];
  for (let lights__o_i49 = 0; lights__o_i49 < t47.length; lights__o_i49++) {
    let lights__o_el48 = t47[lights__o_i49];
    let t50 = lights__o_el48["ph"];
    let t23 = t17 + t50;
    let t24 = Math.cos(t23);
    let t51 = lights__o_el48["r"];
    let t29 = t24 * t51;
    let t52 = lights__o_el48["bx"];
    let t30 = t52 + t29;
    arr60.push(t30);
  }
  let t53 = input["pixels"];
  let arr66 = [];
  for (let pixels_i55 = 0; pixels_i55 < t53.length; pixels_i55++) {
    let pixels_el54 = t53[pixels_i55];
    let t56 = input["lights"];
    let acc65 = 0.0;
    for (let lights__o_i58 = 0; lights__o_i58 < t56.length; lights__o_i58++) {
      let lights__o_el57 = t56[lights__o_i58];
      let t59 = pixels_el54["px"];
      let t61 = arr60[lights__o_i58];
      let t32 = t59 - t61;
      let t33 = t32 * t32;
      let t62 = 0.01;
      let t36 = t33 + t62;
      let t63 = lights__o_el57["glow"];
      let t37 = t63 / t36;
      let t64 = lights__o_el57["wr"];
      let t43 = t37 * t64;
      acc65 += t43;
    }
    arr66.push(acc65);
  }
  let joint_result = { "brightness": arr66 };
  return joint_result;
}

function __core_to_float(value) {
  if (typeof value === 'number') return value;
  const text = String(value).replace(/^[\t-\r ]+/, '');
  // String#to_f accepts hex floats only with an explicit sign.
  if (/^[+-]0x/i.test(text)) {
    const sign = text[0] === '-' ? -1 : 1;
    const raw = text.slice(3).split('\0', 1)[0];
    // For a zero mantissa without a point, Ruby requires a complete
    // exponent or end of input to preserve the sign of zero.
    if (/^0+(?:$|[^\da-f.])/i.test(raw)) {
      return /^0+(?:p[+-]?\d+)?$/i.test(raw) ? sign * 0 : 0;
    }
    const hex = raw.replace(/([\da-f])_(?=[\da-f])/gi, '$1');
    const [prefix, whole, fraction = ''] = hex.match(/^([\da-f]*)(?:\.([\da-f]*))?/i);
    if (!prefix) return 0;
    const rest = hex.slice(prefix.length);
    const exponent = rest.match(/^p([+-]?\d+)/i);
    if (!exponent && /^p/i.test(rest)) return 0;
    const digits = (whole + fraction).replace(/^0+/, '');
    if (!digits) return sign * 0;
    // Retain more than 53 bits and a nonzero tail for rounding, so
    // long significands cannot overflow before applying the exponent.
    const head = digits.slice(0, 15);
    const tail = /[1-9a-f]/i.test(digits.slice(15)) ? '1' : '0';
    const coefficient = sign * Number('0x' + head + tail);
    const power = exponent ? Number(exponent[1]) : 0;
    const shift = power + 4 * (digits.length - head.length - 1 - fraction.length);
    // Apply the final scale last to avoid premature underflow.
    if (shift < -1022) return coefficient * (2 ** (shift + 1022)) * (2 ** -1022);
    return coefficient * (2 ** shift);
  }
  // Guard the prefix before parseFloat can skip Unicode whitespace
  // or accept Infinity. Keep separators outside digit pairs intact.
  if (!/^[+-]?(?:\d|\.\d)/.test(text)) return 0;
  return parseFloat(text.replace(/(\d)_(?=\d)/g, '$1'));
}
