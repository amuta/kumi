const __kumiInputContract = {"rows":{"kind":"array","element":{"kind":"array","element":{"kind":"integer"}}}};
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
export function _a(input) {
  let t4 = input["rows"];
  let arr10 = [];
  for (let rows_i6 = 0; rows_i6 < t4.length; rows_i6++) {
    let rows_el5 = t4[rows_i6];
    let arr11 = [];
    for (let col_i8 = 0; col_i8 < rows_el5.length; col_i8++) {
      let col_el7 = rows_el5[col_i8];
      arr11.push(col_el7);
    }
    arr10.push(arr11);
  }
  return arr10;
}

export function _n(input) {
  let t9 = input["rows"];
  let arr20 = [];
  for (let rows_i11 = 0; rows_i11 < t9.length; rows_i11++) {
    let rows_el10 = t9[rows_i11];
    let arr21 = [];
    for (let col_i13 = 0; col_i13 < rows_el10.length; col_i13++) {
      let col_el12 = rows_el10[col_i13];
      let t14 = input["rows"];
      let t15 = t14.length;
      let t16 = t14[Math.min(Math.max(rows_i11 - (-1), 0), t15 - 1)];
      let t17 = t16[col_i13];
      let t18_j = rows_i11 - (-1);
      let t18 = t18_j >= 0 && t18_j < t15;
      let t19 = 0;
      let t4 = t18 ? t17 : t19;
      arr21.push(t4);
    }
    arr20.push(arr21);
  }
  return arr20;
}

export function _s(input) {
  let t11 = input["rows"];
  let arr22 = [];
  for (let rows_i13 = 0; rows_i13 < t11.length; rows_i13++) {
    let rows_el12 = t11[rows_i13];
    let arr23 = [];
    for (let col_i15 = 0; col_i15 < rows_el12.length; col_i15++) {
      let col_el14 = rows_el12[col_i15];
      let t16 = input["rows"];
      let t17 = t16.length;
      let t18 = t16[Math.min(Math.max(rows_i13 - (1), 0), t17 - 1)];
      let t19 = t18[col_i15];
      let t20_j = rows_i13 - (1);
      let t20 = t20_j >= 0 && t20_j < t17;
      let t21 = 0;
      let t6 = t20 ? t19 : t21;
      arr23.push(t6);
    }
    arr22.push(arr23);
  }
  return arr22;
}

export function _w(input) {
  let t13 = input["rows"];
  let arr22 = [];
  for (let rows_i15 = 0; rows_i15 < t13.length; rows_i15++) {
    let rows_el14 = t13[rows_i15];
    let arr23 = [];
    for (let col_i17 = 0; col_i17 < rows_el14.length; col_i17++) {
      let col_el16 = rows_el14[col_i17];
      let t18 = rows_el14.length;
      let t19 = rows_el14[Math.min(Math.max(col_i17 - (-1), 0), t18 - 1)];
      let t20_j = col_i17 - (-1);
      let t20 = t20_j >= 0 && t20_j < t18;
      let t21 = 0;
      let t8 = t20 ? t19 : t21;
      arr23.push(t8);
    }
    arr22.push(arr23);
  }
  return arr22;
}

export function _e(input) {
  let t15 = input["rows"];
  let arr24 = [];
  for (let rows_i17 = 0; rows_i17 < t15.length; rows_i17++) {
    let rows_el16 = t15[rows_i17];
    let arr25 = [];
    for (let col_i19 = 0; col_i19 < rows_el16.length; col_i19++) {
      let col_el18 = rows_el16[col_i19];
      let t20 = rows_el16.length;
      let t21 = rows_el16[Math.min(Math.max(col_i19 - (1), 0), t20 - 1)];
      let t22_j = col_i19 - (1);
      let t22 = t22_j >= 0 && t22_j < t20;
      let t23 = 0;
      let t10 = t22 ? t21 : t23;
      arr25.push(t10);
    }
    arr24.push(arr25);
  }
  return arr24;
}

export function _nw(input) {
  let t18 = input["rows"];
  let arr37 = [];
  for (let rows_i20 = 0; rows_i20 < t18.length; rows_i20++) {
    let rows_el19 = t18[rows_i20];
    let arr30 = [];
    for (let col_i22 = 0; col_i22 < rows_el19.length; col_i22++) {
      let col_el21 = rows_el19[col_i22];
      let t23 = input["rows"];
      let t24 = t23.length;
      let t25 = t23[Math.min(Math.max(rows_i20 - (-1), 0), t24 - 1)];
      let t26 = t25[col_i22];
      let t27_j = rows_i20 - (-1);
      let t27 = t27_j >= 0 && t27_j < t24;
      let t28 = 0;
      let t17 = t27 ? t26 : t28;
      arr30.push(t17);
    }
    let arr38 = [];
    for (let col_i32 = 0; col_i32 < rows_el19.length; col_i32++) {
      let col_el31 = rows_el19[col_i32];
      let t33 = arr30.length;
      let t34 = arr30[Math.min(Math.max(col_i32 - (-1), 0), t33 - 1)];
      let t35_j = col_i32 - (-1);
      let t35 = t35_j >= 0 && t35_j < t33;
      let t36 = 0;
      let t12 = t35 ? t34 : t36;
      arr38.push(t12);
    }
    arr37.push(arr38);
  }
  return arr37;
}

export function _ne(input) {
  let t20 = input["rows"];
  let arr39 = [];
  for (let rows_i22 = 0; rows_i22 < t20.length; rows_i22++) {
    let rows_el21 = t20[rows_i22];
    let arr32 = [];
    for (let col_i24 = 0; col_i24 < rows_el21.length; col_i24++) {
      let col_el23 = rows_el21[col_i24];
      let t25 = input["rows"];
      let t26 = t25.length;
      let t27 = t25[Math.min(Math.max(rows_i22 - (-1), 0), t26 - 1)];
      let t28 = t27[col_i24];
      let t29_j = rows_i22 - (-1);
      let t29 = t29_j >= 0 && t29_j < t26;
      let t30 = 0;
      let t19 = t29 ? t28 : t30;
      arr32.push(t19);
    }
    let arr40 = [];
    for (let col_i34 = 0; col_i34 < rows_el21.length; col_i34++) {
      let col_el33 = rows_el21[col_i34];
      let t35 = arr32.length;
      let t36 = arr32[Math.min(Math.max(col_i34 - (1), 0), t35 - 1)];
      let t37_j = col_i34 - (1);
      let t37 = t37_j >= 0 && t37_j < t35;
      let t38 = 0;
      let t14 = t37 ? t36 : t38;
      arr40.push(t14);
    }
    arr39.push(arr40);
  }
  return arr39;
}

export function _sw(input) {
  let t22 = input["rows"];
  let arr41 = [];
  for (let rows_i24 = 0; rows_i24 < t22.length; rows_i24++) {
    let rows_el23 = t22[rows_i24];
    let arr34 = [];
    for (let col_i26 = 0; col_i26 < rows_el23.length; col_i26++) {
      let col_el25 = rows_el23[col_i26];
      let t27 = input["rows"];
      let t28 = t27.length;
      let t29 = t27[Math.min(Math.max(rows_i24 - (1), 0), t28 - 1)];
      let t30 = t29[col_i26];
      let t31_j = rows_i24 - (1);
      let t31 = t31_j >= 0 && t31_j < t28;
      let t32 = 0;
      let t21 = t31 ? t30 : t32;
      arr34.push(t21);
    }
    let arr42 = [];
    for (let col_i36 = 0; col_i36 < rows_el23.length; col_i36++) {
      let col_el35 = rows_el23[col_i36];
      let t37 = arr34.length;
      let t38 = arr34[Math.min(Math.max(col_i36 - (-1), 0), t37 - 1)];
      let t39_j = col_i36 - (-1);
      let t39 = t39_j >= 0 && t39_j < t37;
      let t40 = 0;
      let t16 = t39 ? t38 : t40;
      arr42.push(t16);
    }
    arr41.push(arr42);
  }
  return arr41;
}

export function _se(input) {
  let t24 = input["rows"];
  let arr43 = [];
  for (let rows_i26 = 0; rows_i26 < t24.length; rows_i26++) {
    let rows_el25 = t24[rows_i26];
    let arr36 = [];
    for (let col_i28 = 0; col_i28 < rows_el25.length; col_i28++) {
      let col_el27 = rows_el25[col_i28];
      let t29 = input["rows"];
      let t30 = t29.length;
      let t31 = t29[Math.min(Math.max(rows_i26 - (1), 0), t30 - 1)];
      let t32 = t31[col_i28];
      let t33_j = rows_i26 - (1);
      let t33 = t33_j >= 0 && t33_j < t30;
      let t34 = 0;
      let t23 = t33 ? t32 : t34;
      arr36.push(t23);
    }
    let arr44 = [];
    for (let col_i38 = 0; col_i38 < rows_el25.length; col_i38++) {
      let col_el37 = rows_el25[col_i38];
      let t39 = arr36.length;
      let t40 = arr36[Math.min(Math.max(col_i38 - (1), 0), t39 - 1)];
      let t41_j = col_i38 - (1);
      let t41 = t41_j >= 0 && t41_j < t39;
      let t42 = 0;
      let t18 = t41 ? t40 : t42;
      arr44.push(t18);
    }
    arr43.push(arr44);
  }
  return arr43;
}

export function _neighbors(input) {
  let t41 = input["rows"];
  let arr91 = [];
  for (let rows_i43 = 0; rows_i43 < t41.length; rows_i43++) {
    let rows_el42 = t41[rows_i43];
    let arr64 = [];
    let arr75 = [];
    let arr86 = [];
    let arr89 = [];
    for (let col_i45 = 0; col_i45 < rows_el42.length; col_i45++) {
      let col_el44 = rows_el42[col_i45];
      let t46 = input["rows"];
      let t47 = t46.length;
      let t48 = t46[Math.min(Math.max(rows_i43 - (-1), 0), t47 - 1)];
      let t49 = t48[col_i45];
      let t50_j = rows_i43 - (-1);
      let t50 = t50_j >= 0 && t50_j < t47;
      let t51 = 0;
      let t33 = t50 ? t49 : t51;
      arr64.push(t33);
      let t52 = t46[Math.min(Math.max(rows_i43 - (1), 0), t47 - 1)];
      let t53 = t52[col_i45];
      let t54_j = rows_i43 - (1);
      let t54 = t54_j >= 0 && t54_j < t47;
      let t55 = 0;
      let t34 = t54 ? t53 : t55;
      arr75.push(t34);
      let t56 = rows_el42.length;
      let t57 = rows_el42[Math.min(Math.max(col_i45 - (-1), 0), t56 - 1)];
      let t58_j = col_i45 - (-1);
      let t58 = t58_j >= 0 && t58_j < t56;
      let t59 = 0;
      let t35 = t58 ? t57 : t59;
      arr86.push(t35);
      let t60 = rows_el42[Math.min(Math.max(col_i45 - (1), 0), t56 - 1)];
      let t61_j = col_i45 - (1);
      let t61 = t61_j >= 0 && t61_j < t56;
      let t62 = 0;
      let t36 = t61 ? t60 : t62;
      arr89.push(t36);
    }
    let arr92 = [];
    for (let col_i66 = 0; col_i66 < rows_el42.length; col_i66++) {
      let col_el65 = rows_el42[col_i66];
      let t67 = arr64.length;
      let t68 = arr64[Math.min(Math.max(col_i66 - (-1), 0), t67 - 1)];
      let t69_j = col_i66 - (-1);
      let t69 = t69_j >= 0 && t69_j < t67;
      let t70 = 0;
      let t37 = t69 ? t68 : t70;
      let t71 = arr64[Math.min(Math.max(col_i66 - (1), 0), t67 - 1)];
      let t72_j = col_i66 - (1);
      let t72 = t72_j >= 0 && t72_j < t67;
      let t73 = 0;
      let t38 = t72 ? t71 : t73;
      let t76 = arr75.length;
      let t77 = arr75[Math.min(Math.max(col_i66 - (-1), 0), t76 - 1)];
      let t78_j = col_i66 - (-1);
      let t78 = t78_j >= 0 && t78_j < t76;
      let t79 = 0;
      let t39 = t78 ? t77 : t79;
      let t80 = arr75[Math.min(Math.max(col_i66 - (1), 0), t76 - 1)];
      let t81_j = col_i66 - (1);
      let t81 = t81_j >= 0 && t81_j < t76;
      let t82 = 0;
      let t40 = t81 ? t80 : t82;
      let t83 = arr64[col_i66];
      let t84 = arr75[col_i66];
      let acc0 = t83 + t84;
      let t87 = arr86[col_i66];
      let acc1 = acc0 + t87;
      let t90 = arr89[col_i66];
      let acc2 = acc1 + t90;
      let acc3 = acc2 + t37;
      let acc4 = acc3 + t38;
      let acc5 = acc4 + t39;
      let acc6 = acc5 + t40;
      arr92.push(acc6);
    }
    arr91.push(arr92);
  }
  return arr91;
}

export function _alive(input) {
  let t37 = input["rows"];
  let arr43 = [];
  for (let rows_i39 = 0; rows_i39 < t37.length; rows_i39++) {
    let rows_el38 = t37[rows_i39];
    let arr44 = [];
    for (let col_i41 = 0; col_i41 < rows_el38.length; col_i41++) {
      let col_el40 = rows_el38[col_i41];
      let t42 = 0;
      let t33 = col_el40 > t42;
      arr44.push(t33);
    }
    arr43.push(arr44);
  }
  return arr43;
}

export function _n3_alive(input) {
  let t49 = input["rows"];
  let arr100 = [];
  for (let rows_i51 = 0; rows_i51 < t49.length; rows_i51++) {
    let rows_el50 = t49[rows_i51];
    let arr72 = [];
    let arr83 = [];
    let arr94 = [];
    let arr97 = [];
    for (let col_i53 = 0; col_i53 < rows_el50.length; col_i53++) {
      let col_el52 = rows_el50[col_i53];
      let t54 = input["rows"];
      let t55 = t54.length;
      let t56 = t54[Math.min(Math.max(rows_i51 - (-1), 0), t55 - 1)];
      let t57 = t56[col_i53];
      let t58_j = rows_i51 - (-1);
      let t58 = t58_j >= 0 && t58_j < t55;
      let t59 = 0;
      let t41 = t58 ? t57 : t59;
      arr72.push(t41);
      let t60 = t54[Math.min(Math.max(rows_i51 - (1), 0), t55 - 1)];
      let t61 = t60[col_i53];
      let t62_j = rows_i51 - (1);
      let t62 = t62_j >= 0 && t62_j < t55;
      let t63 = 0;
      let t42 = t62 ? t61 : t63;
      arr83.push(t42);
      let t64 = rows_el50.length;
      let t65 = rows_el50[Math.min(Math.max(col_i53 - (-1), 0), t64 - 1)];
      let t66_j = col_i53 - (-1);
      let t66 = t66_j >= 0 && t66_j < t64;
      let t67 = 0;
      let t43 = t66 ? t65 : t67;
      arr94.push(t43);
      let t68 = rows_el50[Math.min(Math.max(col_i53 - (1), 0), t64 - 1)];
      let t69_j = col_i53 - (1);
      let t69 = t69_j >= 0 && t69_j < t64;
      let t70 = 0;
      let t44 = t69 ? t68 : t70;
      arr97.push(t44);
    }
    let arr101 = [];
    for (let col_i74 = 0; col_i74 < rows_el50.length; col_i74++) {
      let col_el73 = rows_el50[col_i74];
      let t75 = arr72.length;
      let t76 = arr72[Math.min(Math.max(col_i74 - (-1), 0), t75 - 1)];
      let t77_j = col_i74 - (-1);
      let t77 = t77_j >= 0 && t77_j < t75;
      let t78 = 0;
      let t45 = t77 ? t76 : t78;
      let t79 = arr72[Math.min(Math.max(col_i74 - (1), 0), t75 - 1)];
      let t80_j = col_i74 - (1);
      let t80 = t80_j >= 0 && t80_j < t75;
      let t81 = 0;
      let t46 = t80 ? t79 : t81;
      let t84 = arr83.length;
      let t85 = arr83[Math.min(Math.max(col_i74 - (-1), 0), t84 - 1)];
      let t86_j = col_i74 - (-1);
      let t86 = t86_j >= 0 && t86_j < t84;
      let t87 = 0;
      let t47 = t86 ? t85 : t87;
      let t88 = arr83[Math.min(Math.max(col_i74 - (1), 0), t84 - 1)];
      let t89_j = col_i74 - (1);
      let t89 = t89_j >= 0 && t89_j < t84;
      let t90 = 0;
      let t48 = t89 ? t88 : t90;
      let t91 = arr72[col_i74];
      let t92 = arr83[col_i74];
      let acc0 = t91 + t92;
      let t95 = arr94[col_i74];
      let acc1 = acc0 + t95;
      let t98 = arr97[col_i74];
      let acc2 = acc1 + t98;
      let acc3 = acc2 + t45;
      let acc4 = acc3 + t46;
      let acc5 = acc4 + t47;
      let acc6 = acc5 + t48;
      let t99 = 3;
      let t37 = acc6 === t99;
      arr101.push(t37);
    }
    arr100.push(arr101);
  }
  return arr100;
}

export function _n2_alive(input) {
  let t53 = input["rows"];
  let arr104 = [];
  for (let rows_i55 = 0; rows_i55 < t53.length; rows_i55++) {
    let rows_el54 = t53[rows_i55];
    let arr76 = [];
    let arr87 = [];
    let arr98 = [];
    let arr101 = [];
    for (let col_i57 = 0; col_i57 < rows_el54.length; col_i57++) {
      let col_el56 = rows_el54[col_i57];
      let t58 = input["rows"];
      let t59 = t58.length;
      let t60 = t58[Math.min(Math.max(rows_i55 - (-1), 0), t59 - 1)];
      let t61 = t60[col_i57];
      let t62_j = rows_i55 - (-1);
      let t62 = t62_j >= 0 && t62_j < t59;
      let t63 = 0;
      let t45 = t62 ? t61 : t63;
      arr76.push(t45);
      let t64 = t58[Math.min(Math.max(rows_i55 - (1), 0), t59 - 1)];
      let t65 = t64[col_i57];
      let t66_j = rows_i55 - (1);
      let t66 = t66_j >= 0 && t66_j < t59;
      let t67 = 0;
      let t46 = t66 ? t65 : t67;
      arr87.push(t46);
      let t68 = rows_el54.length;
      let t69 = rows_el54[Math.min(Math.max(col_i57 - (-1), 0), t68 - 1)];
      let t70_j = col_i57 - (-1);
      let t70 = t70_j >= 0 && t70_j < t68;
      let t71 = 0;
      let t47 = t70 ? t69 : t71;
      arr98.push(t47);
      let t72 = rows_el54[Math.min(Math.max(col_i57 - (1), 0), t68 - 1)];
      let t73_j = col_i57 - (1);
      let t73 = t73_j >= 0 && t73_j < t68;
      let t74 = 0;
      let t48 = t73 ? t72 : t74;
      arr101.push(t48);
    }
    let arr105 = [];
    for (let col_i78 = 0; col_i78 < rows_el54.length; col_i78++) {
      let col_el77 = rows_el54[col_i78];
      let t79 = arr76.length;
      let t80 = arr76[Math.min(Math.max(col_i78 - (-1), 0), t79 - 1)];
      let t81_j = col_i78 - (-1);
      let t81 = t81_j >= 0 && t81_j < t79;
      let t82 = 0;
      let t49 = t81 ? t80 : t82;
      let t83 = arr76[Math.min(Math.max(col_i78 - (1), 0), t79 - 1)];
      let t84_j = col_i78 - (1);
      let t84 = t84_j >= 0 && t84_j < t79;
      let t85 = 0;
      let t50 = t84 ? t83 : t85;
      let t88 = arr87.length;
      let t89 = arr87[Math.min(Math.max(col_i78 - (-1), 0), t88 - 1)];
      let t90_j = col_i78 - (-1);
      let t90 = t90_j >= 0 && t90_j < t88;
      let t91 = 0;
      let t51 = t90 ? t89 : t91;
      let t92 = arr87[Math.min(Math.max(col_i78 - (1), 0), t88 - 1)];
      let t93_j = col_i78 - (1);
      let t93 = t93_j >= 0 && t93_j < t88;
      let t94 = 0;
      let t52 = t93 ? t92 : t94;
      let t95 = arr76[col_i78];
      let t96 = arr87[col_i78];
      let acc0 = t95 + t96;
      let t99 = arr98[col_i78];
      let acc1 = acc0 + t99;
      let t102 = arr101[col_i78];
      let acc2 = acc1 + t102;
      let acc3 = acc2 + t49;
      let acc4 = acc3 + t50;
      let acc5 = acc4 + t51;
      let acc6 = acc5 + t52;
      let t103 = 2;
      let t41 = acc6 === t103;
      arr105.push(t41);
    }
    arr104.push(arr105);
  }
  return arr104;
}

export function _keep_alive(input) {
  let t64 = input["rows"];
  let arr116 = [];
  for (let rows_i66 = 0; rows_i66 < t64.length; rows_i66++) {
    let rows_el65 = t64[rows_i66];
    let arr87 = [];
    let arr98 = [];
    let arr109 = [];
    let arr112 = [];
    for (let col_i68 = 0; col_i68 < rows_el65.length; col_i68++) {
      let col_el67 = rows_el65[col_i68];
      let t69 = input["rows"];
      let t70 = t69.length;
      let t71 = t69[Math.min(Math.max(rows_i66 - (-1), 0), t70 - 1)];
      let t72 = t71[col_i68];
      let t73_j = rows_i66 - (-1);
      let t73 = t73_j >= 0 && t73_j < t70;
      let t74 = 0;
      let t48 = t73 ? t72 : t74;
      arr87.push(t48);
      let t75 = t69[Math.min(Math.max(rows_i66 - (1), 0), t70 - 1)];
      let t76 = t75[col_i68];
      let t77_j = rows_i66 - (1);
      let t77 = t77_j >= 0 && t77_j < t70;
      let t78 = 0;
      let t49 = t77 ? t76 : t78;
      arr98.push(t49);
      let t79 = rows_el65.length;
      let t80 = rows_el65[Math.min(Math.max(col_i68 - (-1), 0), t79 - 1)];
      let t81_j = col_i68 - (-1);
      let t81 = t81_j >= 0 && t81_j < t79;
      let t82 = 0;
      let t50 = t81 ? t80 : t82;
      arr109.push(t50);
      let t83 = rows_el65[Math.min(Math.max(col_i68 - (1), 0), t79 - 1)];
      let t84_j = col_i68 - (1);
      let t84 = t84_j >= 0 && t84_j < t79;
      let t85 = 0;
      let t51 = t84 ? t83 : t85;
      arr112.push(t51);
    }
    let arr117 = [];
    for (let col_i89 = 0; col_i89 < rows_el65.length; col_i89++) {
      let col_el88 = rows_el65[col_i89];
      let t90 = arr87.length;
      let t91 = arr87[Math.min(Math.max(col_i89 - (-1), 0), t90 - 1)];
      let t92_j = col_i89 - (-1);
      let t92 = t92_j >= 0 && t92_j < t90;
      let t93 = 0;
      let t52 = t92 ? t91 : t93;
      let t94 = arr87[Math.min(Math.max(col_i89 - (1), 0), t90 - 1)];
      let t95_j = col_i89 - (1);
      let t95 = t95_j >= 0 && t95_j < t90;
      let t96 = 0;
      let t53 = t95 ? t94 : t96;
      let t99 = arr98.length;
      let t100 = arr98[Math.min(Math.max(col_i89 - (-1), 0), t99 - 1)];
      let t101_j = col_i89 - (-1);
      let t101 = t101_j >= 0 && t101_j < t99;
      let t102 = 0;
      let t54 = t101 ? t100 : t102;
      let t103 = arr98[Math.min(Math.max(col_i89 - (1), 0), t99 - 1)];
      let t104_j = col_i89 - (1);
      let t104 = t104_j >= 0 && t104_j < t99;
      let t105 = 0;
      let t55 = t104 ? t103 : t105;
      let t106 = arr87[col_i89];
      let t107 = arr98[col_i89];
      let acc0 = t106 + t107;
      let t110 = arr109[col_i89];
      let acc1 = acc0 + t110;
      let t113 = arr112[col_i89];
      let acc2 = acc1 + t113;
      let acc3 = acc2 + t52;
      let acc4 = acc3 + t53;
      let acc5 = acc4 + t54;
      let acc6 = acc5 + t55;
      let t114 = 2;
      let t60 = acc6 === t114;
      let t115 = 0;
      let t63 = col_el88 > t115;
      let t44 = t60 && t63;
      arr117.push(t44);
    }
    arr116.push(arr117);
  }
  return arr116;
}

export function _next_alive(input) {
  let t71 = input["rows"];
  let arr124 = [];
  for (let rows_i73 = 0; rows_i73 < t71.length; rows_i73++) {
    let rows_el72 = t71[rows_i73];
    let arr94 = [];
    let arr105 = [];
    let arr116 = [];
    let arr119 = [];
    for (let col_i75 = 0; col_i75 < rows_el72.length; col_i75++) {
      let col_el74 = rows_el72[col_i75];
      let t76 = input["rows"];
      let t77 = t76.length;
      let t78 = t76[Math.min(Math.max(rows_i73 - (-1), 0), t77 - 1)];
      let t79 = t78[col_i75];
      let t80_j = rows_i73 - (-1);
      let t80 = t80_j >= 0 && t80_j < t77;
      let t81 = 0;
      let t51 = t80 ? t79 : t81;
      arr94.push(t51);
      let t82 = t76[Math.min(Math.max(rows_i73 - (1), 0), t77 - 1)];
      let t83 = t82[col_i75];
      let t84_j = rows_i73 - (1);
      let t84 = t84_j >= 0 && t84_j < t77;
      let t85 = 0;
      let t52 = t84 ? t83 : t85;
      arr105.push(t52);
      let t86 = rows_el72.length;
      let t87 = rows_el72[Math.min(Math.max(col_i75 - (-1), 0), t86 - 1)];
      let t88_j = col_i75 - (-1);
      let t88 = t88_j >= 0 && t88_j < t86;
      let t89 = 0;
      let t53 = t88 ? t87 : t89;
      arr116.push(t53);
      let t90 = rows_el72[Math.min(Math.max(col_i75 - (1), 0), t86 - 1)];
      let t91_j = col_i75 - (1);
      let t91 = t91_j >= 0 && t91_j < t86;
      let t92 = 0;
      let t54 = t91 ? t90 : t92;
      arr119.push(t54);
    }
    let arr125 = [];
    for (let col_i96 = 0; col_i96 < rows_el72.length; col_i96++) {
      let col_el95 = rows_el72[col_i96];
      let t97 = arr94.length;
      let t98 = arr94[Math.min(Math.max(col_i96 - (-1), 0), t97 - 1)];
      let t99_j = col_i96 - (-1);
      let t99 = t99_j >= 0 && t99_j < t97;
      let t100 = 0;
      let t55 = t99 ? t98 : t100;
      let t101 = arr94[Math.min(Math.max(col_i96 - (1), 0), t97 - 1)];
      let t102_j = col_i96 - (1);
      let t102 = t102_j >= 0 && t102_j < t97;
      let t103 = 0;
      let t56 = t102 ? t101 : t103;
      let t106 = arr105.length;
      let t107 = arr105[Math.min(Math.max(col_i96 - (-1), 0), t106 - 1)];
      let t108_j = col_i96 - (-1);
      let t108 = t108_j >= 0 && t108_j < t106;
      let t109 = 0;
      let t57 = t108 ? t107 : t109;
      let t110 = arr105[Math.min(Math.max(col_i96 - (1), 0), t106 - 1)];
      let t111_j = col_i96 - (1);
      let t111 = t111_j >= 0 && t111_j < t106;
      let t112 = 0;
      let t58 = t111 ? t110 : t112;
      let t113 = arr94[col_i96];
      let t114 = arr105[col_i96];
      let acc0 = t113 + t114;
      let t117 = arr116[col_i96];
      let acc1 = acc0 + t117;
      let t120 = arr119[col_i96];
      let acc2 = acc1 + t120;
      let acc3 = acc2 + t55;
      let acc4 = acc3 + t56;
      let acc5 = acc4 + t57;
      let acc6 = acc5 + t58;
      let t121 = 3;
      let t63 = acc6 === t121;
      let t122 = 2;
      let t66 = acc6 === t122;
      let t123 = 0;
      let t69 = col_el95 > t123;
      let t70 = t66 && t69;
      let t47 = t63 || t70;
      arr125.push(t47);
    }
    arr124.push(arr125);
  }
  return arr124;
}

export function _next_state(input) {
  let t78 = input["rows"];
  let arr132 = [];
  for (let rows_i80 = 0; rows_i80 < t78.length; rows_i80++) {
    let rows_el79 = t78[rows_i80];
    let arr101 = [];
    let arr112 = [];
    let arr123 = [];
    let arr126 = [];
    for (let col_i82 = 0; col_i82 < rows_el79.length; col_i82++) {
      let col_el81 = rows_el79[col_i82];
      let t83 = input["rows"];
      let t84 = t83.length;
      let t85 = t83[Math.min(Math.max(rows_i80 - (-1), 0), t84 - 1)];
      let t86 = t85[col_i82];
      let t87_j = rows_i80 - (-1);
      let t87 = t87_j >= 0 && t87_j < t84;
      let t88 = 0;
      let t57 = t87 ? t86 : t88;
      arr101.push(t57);
      let t89 = t83[Math.min(Math.max(rows_i80 - (1), 0), t84 - 1)];
      let t90 = t89[col_i82];
      let t91_j = rows_i80 - (1);
      let t91 = t91_j >= 0 && t91_j < t84;
      let t92 = 0;
      let t58 = t91 ? t90 : t92;
      arr112.push(t58);
      let t93 = rows_el79.length;
      let t94 = rows_el79[Math.min(Math.max(col_i82 - (-1), 0), t93 - 1)];
      let t95_j = col_i82 - (-1);
      let t95 = t95_j >= 0 && t95_j < t93;
      let t96 = 0;
      let t59 = t95 ? t94 : t96;
      arr123.push(t59);
      let t97 = rows_el79[Math.min(Math.max(col_i82 - (1), 0), t93 - 1)];
      let t98_j = col_i82 - (1);
      let t98 = t98_j >= 0 && t98_j < t93;
      let t99 = 0;
      let t60 = t98 ? t97 : t99;
      arr126.push(t60);
    }
    let arr133 = [];
    for (let col_i103 = 0; col_i103 < rows_el79.length; col_i103++) {
      let col_el102 = rows_el79[col_i103];
      let t104 = arr101.length;
      let t105 = arr101[Math.min(Math.max(col_i103 - (-1), 0), t104 - 1)];
      let t106_j = col_i103 - (-1);
      let t106 = t106_j >= 0 && t106_j < t104;
      let t107 = 0;
      let t61 = t106 ? t105 : t107;
      let t108 = arr101[Math.min(Math.max(col_i103 - (1), 0), t104 - 1)];
      let t109_j = col_i103 - (1);
      let t109 = t109_j >= 0 && t109_j < t104;
      let t110 = 0;
      let t62 = t109 ? t108 : t110;
      let t113 = arr112.length;
      let t114 = arr112[Math.min(Math.max(col_i103 - (-1), 0), t113 - 1)];
      let t115_j = col_i103 - (-1);
      let t115 = t115_j >= 0 && t115_j < t113;
      let t116 = 0;
      let t63 = t115 ? t114 : t116;
      let t117 = arr112[Math.min(Math.max(col_i103 - (1), 0), t113 - 1)];
      let t118_j = col_i103 - (1);
      let t118 = t118_j >= 0 && t118_j < t113;
      let t119 = 0;
      let t64 = t118 ? t117 : t119;
      let t120 = arr101[col_i103];
      let t121 = arr112[col_i103];
      let acc0 = t120 + t121;
      let t124 = arr123[col_i103];
      let acc1 = acc0 + t124;
      let t127 = arr126[col_i103];
      let acc2 = acc1 + t127;
      let acc3 = acc2 + t61;
      let acc4 = acc3 + t62;
      let acc5 = acc4 + t63;
      let acc6 = acc5 + t64;
      let t128 = 3;
      let t69 = acc6 === t128;
      let t129 = 2;
      let t72 = acc6 === t129;
      let t130 = 0;
      let t75 = col_el102 > t130;
      let t76 = t72 && t75;
      let t77 = t69 || t76;
      let t131 = 1;
      let t53 = t77 ? t131 : t130;
      arr133.push(t53);
    }
    arr132.push(arr133);
  }
  return arr132;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t30 = input["rows"];
  let arr84 = [];
  for (let rows_i32 = 0; rows_i32 < t30.length; rows_i32++) {
    let rows_el31 = t30[rows_i32];
    let arr53 = [];
    let arr64 = [];
    let arr75 = [];
    let arr78 = [];
    for (let col_i34 = 0; col_i34 < rows_el31.length; col_i34++) {
      let col_el33 = rows_el31[col_i34];
      let t35 = input["rows"];
      let t36 = t35.length;
      let t37 = t35[Math.min(Math.max(rows_i32 - (-1), 0), t36 - 1)];
      let t38 = t37[col_i34];
      let t39_j = rows_i32 - (-1);
      let t39 = t39_j >= 0 && t39_j < t36;
      let t40 = 0;
      let t4 = t39 ? t38 : t40;
      arr53.push(t4);
      let t41 = t35[Math.min(Math.max(rows_i32 - (1), 0), t36 - 1)];
      let t42 = t41[col_i34];
      let t43_j = rows_i32 - (1);
      let t43 = t43_j >= 0 && t43_j < t36;
      let t44 = 0;
      let t5 = t43 ? t42 : t44;
      arr64.push(t5);
      let t45 = rows_el31.length;
      let t46 = rows_el31[Math.min(Math.max(col_i34 - (-1), 0), t45 - 1)];
      let t47_j = col_i34 - (-1);
      let t47 = t47_j >= 0 && t47_j < t45;
      let t48 = 0;
      let t6 = t47 ? t46 : t48;
      arr75.push(t6);
      let t49 = rows_el31[Math.min(Math.max(col_i34 - (1), 0), t45 - 1)];
      let t50_j = col_i34 - (1);
      let t50 = t50_j >= 0 && t50_j < t45;
      let t51 = 0;
      let t7 = t50 ? t49 : t51;
      arr78.push(t7);
    }
    let arr85 = [];
    for (let col_i55 = 0; col_i55 < rows_el31.length; col_i55++) {
      let col_el54 = rows_el31[col_i55];
      let t56 = arr53.length;
      let t57 = arr53[Math.min(Math.max(col_i55 - (-1), 0), t56 - 1)];
      let t58_j = col_i55 - (-1);
      let t58 = t58_j >= 0 && t58_j < t56;
      let t59 = 0;
      let t8 = t58 ? t57 : t59;
      let t60 = arr53[Math.min(Math.max(col_i55 - (1), 0), t56 - 1)];
      let t61_j = col_i55 - (1);
      let t61 = t61_j >= 0 && t61_j < t56;
      let t62 = 0;
      let t9 = t61 ? t60 : t62;
      let t65 = arr64.length;
      let t66 = arr64[Math.min(Math.max(col_i55 - (-1), 0), t65 - 1)];
      let t67_j = col_i55 - (-1);
      let t67 = t67_j >= 0 && t67_j < t65;
      let t68 = 0;
      let t10 = t67 ? t66 : t68;
      let t69 = arr64[Math.min(Math.max(col_i55 - (1), 0), t65 - 1)];
      let t70_j = col_i55 - (1);
      let t70 = t70_j >= 0 && t70_j < t65;
      let t71 = 0;
      let t11 = t70 ? t69 : t71;
      let t72 = arr53[col_i55];
      let t73 = arr64[col_i55];
      let acc0 = t72 + t73;
      let t76 = arr75[col_i55];
      let acc1 = acc0 + t76;
      let t79 = arr78[col_i55];
      let acc2 = acc1 + t79;
      let acc3 = acc2 + t8;
      let acc4 = acc3 + t9;
      let acc5 = acc4 + t10;
      let acc6 = acc5 + t11;
      let t80 = 3;
      let t16 = acc6 === t80;
      let t81 = 2;
      let t19 = acc6 === t81;
      let t82 = 0;
      let t22 = col_el54 > t82;
      let t23 = t19 && t22;
      let t24 = t16 || t23;
      let t83 = 1;
      let t29 = t24 ? t83 : t82;
      arr85.push(t29);
    }
    arr84.push(arr85);
  }
  let joint_result = { "next_state": arr84 };
  return joint_result;
}

