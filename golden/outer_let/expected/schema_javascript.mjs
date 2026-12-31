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
  let t11 = input["lights"];
  let arr16 = [];
  for (let lights_i13 = 0; lights_i13 < t11.length; lights_i13++) {
    let lights_el12 = t11[lights_i13];
    let t14 = lights_el12["bx"];
    arr16.push(t14);
  }
  return arr16;
}

export function _lr(input) {
  let t14 = input["lights"];
  let arr19 = [];
  for (let lights_i16 = 0; lights_i16 < t14.length; lights_i16++) {
    let lights_el15 = t14[lights_i16];
    let t17 = lights_el15["r"];
    arr19.push(t17);
  }
  return arr19;
}

export function _lph(input) {
  let t17 = input["lights"];
  let arr22 = [];
  for (let lights_i19 = 0; lights_i19 < t17.length; lights_i19++) {
    let lights_el18 = t17[lights_i19];
    let t20 = lights_el18["ph"];
    arr22.push(t20);
  }
  return arr22;
}

export function _lglow(input) {
  let t20 = input["lights"];
  let arr25 = [];
  for (let lights_i22 = 0; lights_i22 < t20.length; lights_i22++) {
    let lights_el21 = t20[lights_i22];
    let t23 = lights_el21["glow"];
    arr25.push(t23);
  }
  return arr25;
}

export function _lwr(input) {
  let t23 = input["lights"];
  let arr28 = [];
  for (let lights_i25 = 0; lights_i25 < t23.length; lights_i25++) {
    let lights_el24 = t23[lights_i25];
    let t26 = lights_el24["wr"];
    arr28.push(t26);
  }
  return arr28;
}

export function _lx(input) {
  let t45 = input["step"];
  let t36 = __core_to_float(t45);
  let t46 = 0.03;
  let t38 = t36 * t46;
  let t47 = input["lights"];
  let arr53 = [];
  for (let lights_i49 = 0; lights_i49 < t47.length; lights_i49++) {
    let lights_el48 = t47[lights_i49];
    let t50 = lights_el48["ph"];
    let t27 = t38 + t50;
    let t28 = Math.cos(t27);
    let t51 = lights_el48["r"];
    let t30 = t28 * t51;
    let t52 = lights_el48["bx"];
    let t31 = t52 + t30;
    arr53.push(t31);
  }
  return arr53;
}

export function _dx(input) {
  let t58 = input["step"];
  let t44 = __core_to_float(t58);
  let t59 = 0.03;
  let t46 = t44 * t59;
  let t60 = input["lights"];
  let arr73 = [];
  for (let lights_i62 = 0; lights_i62 < t60.length; lights_i62++) {
    let lights_el61 = t60[lights_i62];
    let t63 = lights_el61["ph"];
    let t51 = t46 + t63;
    let t52 = Math.cos(t51);
    let t64 = lights_el61["r"];
    let t56 = t52 * t64;
    let t65 = lights_el61["bx"];
    let t57 = t65 + t56;
    arr73.push(t57);
  }
  let t66 = input["pixels"];
  let arr75 = [];
  for (let pixels_i68 = 0; pixels_i68 < t66.length; pixels_i68++) {
    let pixels_el67 = t66[pixels_i68];
    let t69 = input["lights"];
    let arr76 = [];
    for (let lights_pair_i71 = 0; lights_pair_i71 < t69.length; lights_pair_i71++) {
      let lights_pair_el70 = t69[lights_pair_i71];
      let t72 = pixels_el67["px"];
      let t74 = arr73[lights_pair_i71];
      let t36 = t72 - t74;
      arr76.push(t36);
    }
    arr75.push(arr76);
  }
  return arr75;
}

export function _intensity(input) {
  let t73 = input["step"];
  let t57 = __core_to_float(t73);
  let t74 = 0.03;
  let t59 = t57 * t74;
  let t75 = input["lights"];
  let arr88 = [];
  for (let lights_i77 = 0; lights_i77 < t75.length; lights_i77++) {
    let lights_el76 = t75[lights_i77];
    let t78 = lights_el76["ph"];
    let t64 = t59 + t78;
    let t65 = Math.cos(t64);
    let t79 = lights_el76["r"];
    let t69 = t65 * t79;
    let t80 = lights_el76["bx"];
    let t70 = t80 + t69;
    arr88.push(t70);
  }
  let t81 = input["pixels"];
  let arr92 = [];
  for (let pixels_i83 = 0; pixels_i83 < t81.length; pixels_i83++) {
    let pixels_el82 = t81[pixels_i83];
    let t84 = input["lights"];
    let arr93 = [];
    for (let lights_pair_i86 = 0; lights_pair_i86 < t84.length; lights_pair_i86++) {
      let lights_pair_el85 = t84[lights_pair_i86];
      let t87 = pixels_el82["px"];
      let t89 = arr88[lights_pair_i86];
      let t72 = t87 - t89;
      let t41 = t72 * t72;
      let t90 = 0.01;
      let t44 = t41 + t90;
      let t91 = lights_pair_el85["glow"];
      let t45 = t91 / t44;
      arr93.push(t45);
    }
    arr92.push(arr93);
  }
  return arr92;
}

export function _brightness(input) {
  let t87 = input["step"];
  let t63 = __core_to_float(t87);
  let t88 = 0.03;
  let t65 = t63 * t88;
  let t89 = input["lights"];
  let arr102 = [];
  for (let lights_i91 = 0; lights_i91 < t89.length; lights_i91++) {
    let lights_el90 = t89[lights_i91];
    let t92 = lights_el90["ph"];
    let t70 = t65 + t92;
    let t71 = Math.cos(t70);
    let t93 = lights_el90["r"];
    let t75 = t71 * t93;
    let t94 = lights_el90["bx"];
    let t76 = t94 + t75;
    arr102.push(t76);
  }
  let t95 = input["pixels"];
  let arr108 = [];
  for (let pixels_i97 = 0; pixels_i97 < t95.length; pixels_i97++) {
    let pixels_el96 = t95[pixels_i97];
    let t98 = input["lights"];
    let acc107 = 0.0;
    for (let lights_pair_i100 = 0; lights_pair_i100 < t98.length; lights_pair_i100++) {
      let lights_pair_el99 = t98[lights_pair_i100];
      let t101 = pixels_el96["px"];
      let t103 = arr102[lights_pair_i100];
      let t78 = t101 - t103;
      let t79 = t78 * t78;
      let t104 = 0.01;
      let t82 = t79 + t104;
      let t105 = lights_pair_el99["glow"];
      let t83 = t105 / t82;
      let t106 = lights_pair_el99["wr"];
      let t49 = t83 * t106;
      acc107 += t49;
    }
    arr108.push(acc107);
  }
  return arr108;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t40 = input["step"];
  let t13 = __core_to_float(t40);
  let t41 = 0.03;
  let t15 = t13 * t41;
  let t42 = input["lights"];
  let arr55 = [];
  for (let lights_i44 = 0; lights_i44 < t42.length; lights_i44++) {
    let lights_el43 = t42[lights_i44];
    let t45 = lights_el43["ph"];
    let t20 = t15 + t45;
    let t21 = Math.cos(t20);
    let t46 = lights_el43["r"];
    let t25 = t21 * t46;
    let t47 = lights_el43["bx"];
    let t26 = t47 + t25;
    arr55.push(t26);
  }
  let t48 = input["pixels"];
  let arr61 = [];
  for (let pixels_i50 = 0; pixels_i50 < t48.length; pixels_i50++) {
    let pixels_el49 = t48[pixels_i50];
    let t51 = input["lights"];
    let acc60 = 0.0;
    for (let lights_pair_i53 = 0; lights_pair_i53 < t51.length; lights_pair_i53++) {
      let lights_pair_el52 = t51[lights_pair_i53];
      let t54 = pixels_el49["px"];
      let t56 = arr55[lights_pair_i53];
      let t28 = t54 - t56;
      let t29 = t28 * t28;
      let t57 = 0.01;
      let t32 = t29 + t57;
      let t58 = lights_pair_el52["glow"];
      let t33 = t58 / t32;
      let t59 = lights_pair_el52["wr"];
      let t38 = t33 * t59;
      acc60 += t38;
    }
    arr61.push(acc60);
  }
  let joint_result = { "brightness": arr61 };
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
