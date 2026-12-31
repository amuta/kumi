const __kumiInputContract = {"income":{"kind":"float"},"state_rate":{"kind":"float"},"local_rate":{"kind":"float"},"retirement_contrib":{"kind":"float"},"filing_status":{"kind":"string"},"statuses":{"kind":"array","element":{"kind":"hash","fields":{"name":{"kind":"string"},"std":{"kind":"float"},"addl_threshold":{"kind":"float"},"rates":{"kind":"array","element":{"kind":"hash","fields":{"lo":{"kind":"float"},"hi":{"kind":"float"},"rate":{"kind":"float"}}}}}}}};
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
export function _state_tax(input) {
  let t4 = input["income"];
  let t5 = input["state_rate"];
  let t3 = t4 * t5;
  return t3;
}

export function _local_tax(input) {
  let t7 = input["income"];
  let t8 = input["local_rate"];
  let t6 = t7 * t8;
  return t6;
}

export function _taxable(input) {
  let t15 = input["statuses"];
  let arr21 = [];
  for (let statuses_i17 = 0; statuses_i17 < t15.length; statuses_i17++) {
    let statuses_el16 = t15[statuses_i17];
    let t18 = input["income"];
    let t19 = statuses_el16["std"];
    let t12 = t18 - t19;
    let t20 = 0;
    let acc0 = Math.max(t12, t20);
    arr21.push(acc0);
  }
  return arr21;
}

export function _lo(input) {
  let t22 = input["statuses"];
  let arr30 = [];
  for (let statuses_i24 = 0; statuses_i24 < t22.length; statuses_i24++) {
    let statuses_el23 = t22[statuses_i24];
    let t25 = statuses_el23["rates"];
    let arr31 = [];
    for (let rates_i27 = 0; rates_i27 < t25.length; rates_i27++) {
      let rates_el26 = t25[rates_i27];
      let t28 = rates_el26["lo"];
      arr31.push(t28);
    }
    arr30.push(arr31);
  }
  return arr30;
}

export function _hi(input) {
  let t27 = input["statuses"];
  let arr35 = [];
  for (let statuses_i29 = 0; statuses_i29 < t27.length; statuses_i29++) {
    let statuses_el28 = t27[statuses_i29];
    let t30 = statuses_el28["rates"];
    let arr36 = [];
    for (let rates_i32 = 0; rates_i32 < t30.length; rates_i32++) {
      let rates_el31 = t30[rates_i32];
      let t33 = rates_el31["hi"];
      arr36.push(t33);
    }
    arr35.push(arr36);
  }
  return arr35;
}

export function _rate(input) {
  let t32 = input["statuses"];
  let arr40 = [];
  for (let statuses_i34 = 0; statuses_i34 < t32.length; statuses_i34++) {
    let statuses_el33 = t32[statuses_i34];
    let t35 = statuses_el33["rates"];
    let arr41 = [];
    for (let rates_i37 = 0; rates_i37 < t35.length; rates_i37++) {
      let rates_el36 = t35[rates_i37];
      let t38 = rates_el36["rate"];
      arr41.push(t38);
    }
    arr40.push(arr41);
  }
  return arr40;
}

export function _big_hi(input) {
  let t33 = 100000000000.0;
  return t33;
}

export function _hi_eff(input) {
  let t46 = input["statuses"];
  let arr55 = [];
  for (let statuses_i48 = 0; statuses_i48 < t46.length; statuses_i48++) {
    let statuses_el47 = t46[statuses_i48];
    let t49 = statuses_el47["rates"];
    let arr56 = [];
    for (let rates_i51 = 0; rates_i51 < t49.length; rates_i51++) {
      let rates_el50 = t49[rates_i51];
      let t52 = rates_el50["hi"];
      let t53 = -1;
      let t36 = t52 === t53;
      let t54 = 100000000000.0;
      let t40 = t36 ? t54 : t52;
      arr56.push(t40);
    }
    arr55.push(arr56);
  }
  return arr55;
}

export function _amt(input) {
  let t77 = input["statuses"];
  let arr91 = [];
  for (let statuses_i79 = 0; statuses_i79 < t77.length; statuses_i79++) {
    let statuses_el78 = t77[statuses_i79];
    let t80 = input["income"];
    let t81 = statuses_el78["std"];
    let t56 = t80 - t81;
    let t82 = 0;
    let acc0 = Math.max(t56, t82);
    let t83 = statuses_el78["rates"];
    let arr92 = [];
    for (let rates_i85 = 0; rates_i85 < t83.length; rates_i85++) {
      let rates_el84 = t83[rates_i85];
      let t86 = rates_el84["lo"];
      let t44 = acc0 - t86;
      let t87 = rates_el84["hi"];
      let t88 = -1;
      let t73 = t87 === t88;
      let t89 = 100000000000.0;
      let t76 = t73 ? t89 : t87;
      let t49 = t76 - t86;
      let t90 = 0;
      let t50 = Math.min(Math.max(t44, t90), t49);
      arr92.push(t50);
    }
    arr91.push(arr92);
  }
  return arr91;
}

export function _fed_tax(input) {
  let t92 = input["statuses"];
  let arr108 = [];
  for (let statuses_i94 = 0; statuses_i94 < t92.length; statuses_i94++) {
    let statuses_el93 = t92[statuses_i94];
    let t95 = input["income"];
    let t96 = statuses_el93["std"];
    let t60 = t95 - t96;
    let t97 = 0;
    let acc0 = Math.max(t60, t97);
    let t98 = statuses_el93["rates"];
    let acc107 = 0.0;
    for (let rates_i100 = 0; rates_i100 < t98.length; rates_i100++) {
      let rates_el99 = t98[rates_i100];
      let t101 = rates_el99["lo"];
      let t71 = acc0 - t101;
      let t102 = rates_el99["hi"];
      let t103 = -1;
      let t81 = t102 === t103;
      let t104 = 100000000000.0;
      let t84 = t81 ? t104 : t102;
      let t85 = t84 - t101;
      let t105 = 0;
      let t86 = Math.min(Math.max(t71, t105), t85);
      let t106 = rates_el99["rate"];
      let t53 = t86 * t106;
      acc107 += t53;
    }
    arr108.push(acc107);
  }
  return arr108;
}

export function _in_br(input) {
  let t90 = input["statuses"];
  let arr103 = [];
  for (let statuses_i92 = 0; statuses_i92 < t90.length; statuses_i92++) {
    let statuses_el91 = t90[statuses_i92];
    let t93 = input["income"];
    let t94 = statuses_el91["std"];
    let t69 = t93 - t94;
    let t95 = 0;
    let acc0 = Math.max(t69, t95);
    let t96 = statuses_el91["rates"];
    let arr104 = [];
    for (let rates_i98 = 0; rates_i98 < t96.length; rates_i98++) {
      let rates_el97 = t96[rates_i98];
      let t99 = rates_el97["lo"];
      let t58 = acc0 >= t99;
      let t100 = rates_el97["hi"];
      let t101 = -1;
      let t86 = t100 === t101;
      let t102 = 100000000000.0;
      let t89 = t86 ? t102 : t100;
      let t62 = acc0 < t89;
      let t63 = t58 && t62;
      arr104.push(t63);
    }
    arr103.push(arr104);
  }
  return arr103;
}

export function _fed_marg(input) {
  let t104 = input["statuses"];
  let arr119 = [];
  for (let statuses_i106 = 0; statuses_i106 < t104.length; statuses_i106++) {
    let statuses_el105 = t104[statuses_i106];
    let t107 = input["income"];
    let t108 = statuses_el105["std"];
    let t78 = t107 - t108;
    let t109 = 0;
    let acc0 = Math.max(t78, t109);
    let t110 = statuses_el105["rates"];
    let acc118 = 0.0;
    for (let rates_i112 = 0; rates_i112 < t110.length; rates_i112++) {
      let rates_el111 = t110[rates_i112];
      let t113 = rates_el111["lo"];
      let t89 = acc0 >= t113;
      let t114 = rates_el111["hi"];
      let t115 = -1;
      let t98 = t114 === t115;
      let t116 = 100000000000.0;
      let t101 = t98 ? t116 : t114;
      let t102 = acc0 < t101;
      let t103 = t89 && t102;
      if (t103) {
        let t117 = rates_el111["rate"];
        acc118 += t117;
      }
    }
    arr119.push(acc118);
  }
  return arr119;
}

export function _fed_eff(input) {
  let t114 = input["statuses"];
  let t130 = input["income"];
  let t131 = 1.0;
  let acc1 = Math.max(t130, t131);
  let arr136 = [];
  for (let statuses_i116 = 0; statuses_i116 < t114.length; statuses_i116++) {
    let statuses_el115 = t114[statuses_i116];
    let t117 = input["income"];
    let t118 = statuses_el115["std"];
    let t80 = t117 - t118;
    let t119 = 0;
    let acc0 = Math.max(t80, t119);
    let t120 = statuses_el115["rates"];
    let acc129 = 0.0;
    for (let rates_i122 = 0; rates_i122 < t120.length; rates_i122++) {
      let rates_el121 = t120[rates_i122];
      let t123 = rates_el121["lo"];
      let t91 = acc0 - t123;
      let t124 = rates_el121["hi"];
      let t125 = -1;
      let t101 = t124 === t125;
      let t126 = 100000000000.0;
      let t104 = t101 ? t126 : t124;
      let t105 = t104 - t123;
      let t127 = 0;
      let t106 = Math.min(Math.max(t91, t127), t105);
      let t128 = rates_el121["rate"];
      let t112 = t106 * t128;
      acc129 += t112;
    }
    let t74 = acc129 / acc1;
    arr136.push(t74);
  }
  return arr136;
}

export function _ss_wage_base(input) {
  let t76 = 168600.0;
  return t76;
}

export function _ss_rate(input) {
  let t77 = 0.062;
  return t77;
}

export function _ss_tax(input) {
  let t83 = input["income"];
  let t84 = 168600.0;
  let acc0 = Math.min(t83, t84);
  let t85 = 0.062;
  let t82 = acc0 * t85;
  return t82;
}

export function _med_base_rate(input) {
  let t84 = 0.0145;
  return t84;
}

export function _med_tax(input) {
  let t87 = input["income"];
  let t88 = 0.0145;
  let t86 = t87 * t88;
  return t86;
}

export function _addl_med_rate(input) {
  let t88 = 0.009;
  return t88;
}

export function _addl_med_tax(input) {
  let t101 = input["statuses"];
  let arr108 = [];
  for (let statuses_i103 = 0; statuses_i103 < t101.length; statuses_i103++) {
    let statuses_el102 = t101[statuses_i103];
    let t104 = input["income"];
    let t105 = statuses_el102["addl_threshold"];
    let t93 = t104 - t105;
    let t106 = 0;
    let acc0 = Math.max(t93, t106);
    let t107 = 0.009;
    let t100 = acc0 * t107;
    arr108.push(t100);
  }
  return arr108;
}

export function _fica_tax(input) {
  let t129 = input["income"];
  let t130 = 168600.0;
  let acc0 = Math.min(t129, t130);
  let t131 = 0.062;
  let t112 = acc0 * t131;
  let t132 = 0.0145;
  let t115 = t129 * t132;
  let t103 = t112 + t115;
  let t133 = input["statuses"];
  let arr140 = [];
  for (let statuses_i135 = 0; statuses_i135 < t133.length; statuses_i135++) {
    let statuses_el134 = t133[statuses_i135];
    let t136 = input["income"];
    let t137 = statuses_el134["addl_threshold"];
    let t121 = t136 - t137;
    let t138 = 0;
    let acc1 = Math.max(t121, t138);
    let t139 = 0.009;
    let t128 = acc1 * t139;
    let t106 = t103 + t128;
    arr140.push(t106);
  }
  return arr140;
}

export function _fica_eff(input) {
  let t139 = input["income"];
  let t140 = 168600.0;
  let acc0 = Math.min(t139, t140);
  let t141 = 0.062;
  let t119 = acc0 * t141;
  let t142 = 0.0145;
  let t122 = t139 * t142;
  let t123 = t119 + t122;
  let t143 = input["statuses"];
  let t150 = 1.0;
  let acc2 = Math.max(t139, t150);
  let arr155 = [];
  for (let statuses_i145 = 0; statuses_i145 < t143.length; statuses_i145++) {
    let statuses_el144 = t143[statuses_i145];
    let t146 = input["income"];
    let t147 = statuses_el144["addl_threshold"];
    let t130 = t146 - t147;
    let t148 = 0;
    let acc1 = Math.max(t130, t148);
    let t149 = 0.009;
    let t137 = acc1 * t149;
    let t138 = t123 + t137;
    let t113 = t138 / acc2;
    arr155.push(t113);
  }
  return arr155;
}

export function _total_tax(input) {
  let t193 = input["statuses"];
  let t209 = input["income"];
  let t210 = 168600.0;
  let acc1 = Math.min(t209, t210);
  let t211 = 0.062;
  let t167 = acc1 * t211;
  let t212 = 0.0145;
  let t170 = t209 * t212;
  let t171 = t167 + t170;
  let t221 = input["state_rate"];
  let t189 = t209 * t221;
  let t226 = input["local_rate"];
  let t192 = t209 * t226;
  let arr231 = [];
  for (let statuses_i195 = 0; statuses_i195 < t193.length; statuses_i195++) {
    let statuses_el194 = t193[statuses_i195];
    let t196 = input["income"];
    let t197 = statuses_el194["std"];
    let t128 = t196 - t197;
    let t198 = 0;
    let acc0 = Math.max(t128, t198);
    let t199 = statuses_el194["rates"];
    let acc208 = 0.0;
    for (let rates_i201 = 0; rates_i201 < t199.length; rates_i201++) {
      let rates_el200 = t199[rates_i201];
      let t202 = rates_el200["lo"];
      let t139 = acc0 - t202;
      let t203 = rates_el200["hi"];
      let t204 = -1;
      let t149 = t203 === t204;
      let t205 = 100000000000.0;
      let t152 = t149 ? t205 : t203;
      let t153 = t152 - t202;
      let t206 = 0;
      let t154 = Math.min(Math.max(t139, t206), t153);
      let t207 = rates_el200["rate"];
      let t160 = t154 * t207;
      acc208 += t160;
    }
    let t215 = input["income"];
    let t216 = statuses_el194["addl_threshold"];
    let t178 = t215 - t216;
    let t217 = 0;
    let acc2 = Math.max(t178, t217);
    let t218 = 0.009;
    let t185 = acc2 * t218;
    let t186 = t171 + t185;
    let t116 = acc208 + t186;
    let t119 = t116 + t189;
    let t122 = t119 + t192;
    arr231.push(t122);
  }
  return arr231;
}

export function _total_eff(input) {
  let t205 = input["statuses"];
  let t221 = input["income"];
  let t222 = 168600.0;
  let acc1 = Math.min(t221, t222);
  let t223 = 0.062;
  let t174 = acc1 * t223;
  let t224 = 0.0145;
  let t177 = t221 * t224;
  let t178 = t174 + t177;
  let t233 = input["state_rate"];
  let t197 = t221 * t233;
  let t238 = input["local_rate"];
  let t202 = t221 * t238;
  let t243 = 1.0;
  let acc3 = Math.max(t221, t243);
  let arr248 = [];
  for (let statuses_i207 = 0; statuses_i207 < t205.length; statuses_i207++) {
    let statuses_el206 = t205[statuses_i207];
    let t208 = input["income"];
    let t209 = statuses_el206["std"];
    let t135 = t208 - t209;
    let t210 = 0;
    let acc0 = Math.max(t135, t210);
    let t211 = statuses_el206["rates"];
    let acc220 = 0.0;
    for (let rates_i213 = 0; rates_i213 < t211.length; rates_i213++) {
      let rates_el212 = t211[rates_i213];
      let t214 = rates_el212["lo"];
      let t146 = acc0 - t214;
      let t215 = rates_el212["hi"];
      let t216 = -1;
      let t156 = t215 === t216;
      let t217 = 100000000000.0;
      let t159 = t156 ? t217 : t215;
      let t160 = t159 - t214;
      let t218 = 0;
      let t161 = Math.min(Math.max(t146, t218), t160);
      let t219 = rates_el212["rate"];
      let t167 = t161 * t219;
      acc220 += t167;
    }
    let t227 = input["income"];
    let t228 = statuses_el206["addl_threshold"];
    let t185 = t227 - t228;
    let t229 = 0;
    let acc2 = Math.max(t185, t229);
    let t230 = 0.009;
    let t192 = acc2 * t230;
    let t193 = t178 + t192;
    let t194 = acc220 + t193;
    let t199 = t194 + t197;
    let t204 = t199 + t202;
    let t129 = t204 / acc3;
    arr248.push(t129);
  }
  return arr248;
}

export function _after_tax(input) {
  let t209 = input["statuses"];
  let t225 = input["income"];
  let t226 = 168600.0;
  let acc1 = Math.min(t225, t226);
  let t227 = 0.062;
  let t178 = acc1 * t227;
  let t228 = 0.0145;
  let t181 = t225 * t228;
  let t182 = t178 + t181;
  let t237 = input["state_rate"];
  let t201 = t225 * t237;
  let t242 = input["local_rate"];
  let t206 = t225 * t242;
  let arr248 = [];
  for (let statuses_i211 = 0; statuses_i211 < t209.length; statuses_i211++) {
    let statuses_el210 = t209[statuses_i211];
    let t212 = input["income"];
    let t213 = statuses_el210["std"];
    let t139 = t212 - t213;
    let t214 = 0;
    let acc0 = Math.max(t139, t214);
    let t215 = statuses_el210["rates"];
    let acc224 = 0.0;
    for (let rates_i217 = 0; rates_i217 < t215.length; rates_i217++) {
      let rates_el216 = t215[rates_i217];
      let t218 = rates_el216["lo"];
      let t150 = acc0 - t218;
      let t219 = rates_el216["hi"];
      let t220 = -1;
      let t160 = t219 === t220;
      let t221 = 100000000000.0;
      let t163 = t160 ? t221 : t219;
      let t164 = t163 - t218;
      let t222 = 0;
      let t165 = Math.min(Math.max(t150, t222), t164);
      let t223 = rates_el216["rate"];
      let t171 = t165 * t223;
      acc224 += t171;
    }
    let t231 = input["income"];
    let t232 = statuses_el210["addl_threshold"];
    let t189 = t231 - t232;
    let t233 = 0;
    let acc2 = Math.max(t189, t233);
    let t234 = 0.009;
    let t196 = acc2 * t234;
    let t197 = t182 + t196;
    let t198 = acc224 + t197;
    let t203 = t198 + t201;
    let t208 = t203 + t206;
    let t247 = input["income"];
    let t133 = t247 - t208;
    arr248.push(t133);
  }
  return arr248;
}

export function _take_home(input) {
  let t216 = input["statuses"];
  let t232 = input["income"];
  let t233 = 168600.0;
  let acc1 = Math.min(t232, t233);
  let t234 = 0.062;
  let t184 = acc1 * t234;
  let t235 = 0.0145;
  let t187 = t232 * t235;
  let t188 = t184 + t187;
  let t244 = input["state_rate"];
  let t207 = t232 * t244;
  let t249 = input["local_rate"];
  let t212 = t232 * t249;
  let arr256 = [];
  for (let statuses_i218 = 0; statuses_i218 < t216.length; statuses_i218++) {
    let statuses_el217 = t216[statuses_i218];
    let t219 = input["income"];
    let t220 = statuses_el217["std"];
    let t145 = t219 - t220;
    let t221 = 0;
    let acc0 = Math.max(t145, t221);
    let t222 = statuses_el217["rates"];
    let acc231 = 0.0;
    for (let rates_i224 = 0; rates_i224 < t222.length; rates_i224++) {
      let rates_el223 = t222[rates_i224];
      let t225 = rates_el223["lo"];
      let t156 = acc0 - t225;
      let t226 = rates_el223["hi"];
      let t227 = -1;
      let t166 = t226 === t227;
      let t228 = 100000000000.0;
      let t169 = t166 ? t228 : t226;
      let t170 = t169 - t225;
      let t229 = 0;
      let t171 = Math.min(Math.max(t156, t229), t170);
      let t230 = rates_el223["rate"];
      let t177 = t171 * t230;
      acc231 += t177;
    }
    let t238 = input["income"];
    let t239 = statuses_el217["addl_threshold"];
    let t195 = t238 - t239;
    let t240 = 0;
    let acc2 = Math.max(t195, t240);
    let t241 = 0.009;
    let t202 = acc2 * t241;
    let t203 = t188 + t202;
    let t204 = acc231 + t203;
    let t209 = t204 + t207;
    let t214 = t209 + t212;
    let t254 = input["income"];
    let t215 = t254 - t214;
    let t255 = input["retirement_contrib"];
    let t137 = t215 - t255;
    arr256.push(t137);
  }
  return arr256;
}

export function _summary(input) {
  let t272 = input["statuses"];
  let t290 = input["income"];
  let t291 = 1.0;
  let acc1 = Math.max(t290, t291);
  let t298 = 168600.0;
  let acc2 = Math.min(t290, t298);
  let t299 = 0.062;
  let t223 = acc2 * t299;
  let t300 = 0.0145;
  let t226 = t290 * t300;
  let t227 = t223 + t226;
  let t307 = input["state_rate"];
  let t251 = t290 * t307;
  let t151 = { "marginal": t307, "effective": t307, "tax": t251 };
  let t308 = input["local_rate"];
  let t254 = t290 * t308;
  let t156 = { "marginal": t308, "effective": t308, "tax": t254 };
  let arr321 = [];
  for (let statuses_i274 = 0; statuses_i274 < t272.length; statuses_i274++) {
    let statuses_el273 = t272[statuses_i274];
    let t275 = input["income"];
    let t276 = statuses_el273["std"];
    let t176 = t275 - t276;
    let t277 = 0;
    let acc0 = Math.max(t176, t277);
    let t278 = statuses_el273["rates"];
    let acc286 = 0.0;
    let acc289 = 0.0;
    for (let rates_i280 = 0; rates_i280 < t278.length; rates_i280++) {
      let rates_el279 = t278[rates_i280];
      let t281 = rates_el279["lo"];
      let t187 = acc0 >= t281;
      let t282 = rates_el279["hi"];
      let t283 = -1;
      let t196 = t282 === t283;
      let t284 = 100000000000.0;
      let t199 = t196 ? t284 : t282;
      let t200 = acc0 < t199;
      let t201 = t187 && t200;
      if (t201) {
        let t285 = rates_el279["rate"];
        acc286 += t285;
      }
      let t205 = acc0 - t281;
      let t208 = t199 - t281;
      let t287 = 0;
      let t209 = Math.min(Math.max(t205, t287), t208);
      let t288 = rates_el279["rate"];
      let t210 = t209 * t288;
      acc289 += t210;
    }
    let t217 = acc289 / acc1;
    let t144 = { "marginal": acc286, "effective": t217, "tax": acc289 };
    let t303 = input["income"];
    let t304 = statuses_el273["addl_threshold"];
    let t234 = t303 - t304;
    let t305 = 0;
    let acc3 = Math.max(t234, t305);
    let t306 = 0.009;
    let t241 = acc3 * t306;
    let t242 = t227 + t241;
    let t248 = t242 / acc1;
    let t147 = { "effective": t248, "tax": t242 };
    let t255 = acc289 + t242;
    let t257 = t255 + t251;
    let t259 = t257 + t254;
    let t265 = t259 / acc1;
    let t160 = { "effective": t265, "tax": t259 };
    let t314 = input["income"];
    let t268 = t314 - t259;
    let t315 = input["retirement_contrib"];
    let t271 = t268 - t315;
    let t316 = statuses_el273["name"];
    let t165 = { "filing_status": t316, "federal": t144, "fica": t147, "state": t151, "local": t156, "total": t160, "after_tax": t268, "retirement_contrib": t315, "take_home": t271 };
    arr321.push(t165);
  }
  return arr321;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t124 = input["statuses"];
  let t142 = input["income"];
  let t143 = 1.0;
  let acc1 = Math.max(t142, t143);
  let t150 = 168600.0;
  let acc2 = Math.min(t142, t150);
  let t151 = 0.062;
  let t62 = acc2 * t151;
  let t152 = 0.0145;
  let t65 = t142 * t152;
  let t66 = t62 + t65;
  let t159 = input["state_rate"];
  let t93 = t142 * t159;
  let t94 = { "marginal": t159, "effective": t159, "tax": t93 };
  let t160 = input["local_rate"];
  let t100 = t142 * t160;
  let t101 = { "marginal": t160, "effective": t160, "tax": t100 };
  let arr173 = [];
  for (let statuses_i126 = 0; statuses_i126 < t124.length; statuses_i126++) {
    let statuses_el125 = t124[statuses_i126];
    let t127 = input["income"];
    let t128 = statuses_el125["std"];
    let t14 = t127 - t128;
    let t129 = 0;
    let acc0 = Math.max(t14, t129);
    let t130 = statuses_el125["rates"];
    let acc138 = 0.0;
    let acc141 = 0.0;
    for (let rates_i132 = 0; rates_i132 < t130.length; rates_i132++) {
      let rates_el131 = t130[rates_i132];
      let t133 = rates_el131["lo"];
      let t25 = acc0 >= t133;
      let t134 = rates_el131["hi"];
      let t135 = -1;
      let t34 = t134 === t135;
      let t136 = 100000000000.0;
      let t37 = t34 ? t136 : t134;
      let t38 = acc0 < t37;
      let t39 = t25 && t38;
      if (t39) {
        let t137 = rates_el131["rate"];
        acc138 += t137;
      }
      let t43 = acc0 - t133;
      let t46 = t37 - t133;
      let t139 = 0;
      let t47 = Math.min(Math.max(t43, t139), t46);
      let t140 = rates_el131["rate"];
      let t48 = t47 * t140;
      acc141 += t48;
    }
    let t55 = acc141 / acc1;
    let t56 = { "marginal": acc138, "effective": t55, "tax": acc141 };
    let t155 = input["income"];
    let t156 = statuses_el125["addl_threshold"];
    let t73 = t155 - t156;
    let t157 = 0;
    let acc3 = Math.max(t73, t157);
    let t158 = 0.009;
    let t80 = acc3 * t158;
    let t81 = t66 + t80;
    let t87 = t81 / acc1;
    let t88 = { "effective": t87, "tax": t81 };
    let t103 = acc141 + t81;
    let t105 = t103 + t93;
    let t107 = t105 + t100;
    let t113 = t107 / acc1;
    let t114 = { "effective": t113, "tax": t107 };
    let t166 = input["income"];
    let t117 = t166 - t107;
    let t167 = input["retirement_contrib"];
    let t122 = t117 - t167;
    let t168 = statuses_el125["name"];
    let t123 = { "filing_status": t168, "federal": t56, "fica": t88, "state": t94, "local": t101, "total": t114, "after_tax": t117, "retirement_contrib": t167, "take_home": t122 };
    arr173.push(t123);
  }
  let joint_result = { "summary": arr173 };
  return joint_result;
}

