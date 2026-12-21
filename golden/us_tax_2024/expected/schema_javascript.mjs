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
  let t14 = input["statuses"];
  let arr20 = [];
  for (let statuses_i16 = 0; statuses_i16 < t14.length; statuses_i16++) {
    let statuses_el15 = t14[statuses_i16];
    let t17 = input["income"];
    let t18 = statuses_el15["std"];
    let t12 = t17 - t18;
    let t19 = 0;
    let acc0 = Math.max(t12, t19);
    arr20.push(acc0);
  }
  return arr20;
}

export function _lo(input) {
  let t21 = input["statuses"];
  let arr29 = [];
  for (let statuses_i23 = 0; statuses_i23 < t21.length; statuses_i23++) {
    let statuses_el22 = t21[statuses_i23];
    let t24 = statuses_el22["rates"];
    let arr30 = [];
    for (let rates_i26 = 0; rates_i26 < t24.length; rates_i26++) {
      let rates_el25 = t24[rates_i26];
      let t27 = rates_el25["lo"];
      arr30.push(t27);
    }
    arr29.push(arr30);
  }
  return arr29;
}

export function _hi(input) {
  let t26 = input["statuses"];
  let arr34 = [];
  for (let statuses_i28 = 0; statuses_i28 < t26.length; statuses_i28++) {
    let statuses_el27 = t26[statuses_i28];
    let t29 = statuses_el27["rates"];
    let arr35 = [];
    for (let rates_i31 = 0; rates_i31 < t29.length; rates_i31++) {
      let rates_el30 = t29[rates_i31];
      let t32 = rates_el30["hi"];
      arr35.push(t32);
    }
    arr34.push(arr35);
  }
  return arr34;
}

export function _rate(input) {
  let t31 = input["statuses"];
  let arr39 = [];
  for (let statuses_i33 = 0; statuses_i33 < t31.length; statuses_i33++) {
    let statuses_el32 = t31[statuses_i33];
    let t34 = statuses_el32["rates"];
    let arr40 = [];
    for (let rates_i36 = 0; rates_i36 < t34.length; rates_i36++) {
      let rates_el35 = t34[rates_i36];
      let t37 = rates_el35["rate"];
      arr40.push(t37);
    }
    arr39.push(arr40);
  }
  return arr39;
}

export function _big_hi(input) {
  let t32 = 100000000000.0;
  return t32;
}

export function _hi_eff(input) {
  let t45 = input["statuses"];
  let arr54 = [];
  for (let statuses_i47 = 0; statuses_i47 < t45.length; statuses_i47++) {
    let statuses_el46 = t45[statuses_i47];
    let t48 = statuses_el46["rates"];
    let arr55 = [];
    for (let rates_i50 = 0; rates_i50 < t48.length; rates_i50++) {
      let rates_el49 = t48[rates_i50];
      let t51 = rates_el49["hi"];
      let t52 = -1;
      let t35 = t51 === t52;
      let t53 = 100000000000.0;
      let t39 = t35 ? t53 : t51;
      arr55.push(t39);
    }
    arr54.push(arr55);
  }
  return arr54;
}

export function _amt(input) {
  let t75 = input["statuses"];
  let arr89 = [];
  for (let statuses_i77 = 0; statuses_i77 < t75.length; statuses_i77++) {
    let statuses_el76 = t75[statuses_i77];
    let t78 = input["income"];
    let t79 = statuses_el76["std"];
    let t55 = t78 - t79;
    let t80 = 0;
    let acc0 = Math.max(t55, t80);
    let t81 = statuses_el76["rates"];
    let arr90 = [];
    for (let rates_i83 = 0; rates_i83 < t81.length; rates_i83++) {
      let rates_el82 = t81[rates_i83];
      let t84 = rates_el82["lo"];
      let t43 = acc0 - t84;
      let t85 = rates_el82["hi"];
      let t86 = -1;
      let t71 = t85 === t86;
      let t87 = 100000000000.0;
      let t74 = t71 ? t87 : t85;
      let t48 = t74 - t84;
      let t88 = 0;
      let t49 = Math.min(Math.max(t43, t88), t48);
      arr90.push(t49);
    }
    arr89.push(arr90);
  }
  return arr89;
}

export function _fed_tax(input) {
  let t90 = input["statuses"];
  let arr106 = [];
  for (let statuses_i92 = 0; statuses_i92 < t90.length; statuses_i92++) {
    let statuses_el91 = t90[statuses_i92];
    let t93 = input["income"];
    let t94 = statuses_el91["std"];
    let t59 = t93 - t94;
    let t95 = 0;
    let acc0 = Math.max(t59, t95);
    let t96 = statuses_el91["rates"];
    let acc105 = 0.0;
    for (let rates_i98 = 0; rates_i98 < t96.length; rates_i98++) {
      let rates_el97 = t96[rates_i98];
      let t99 = rates_el97["lo"];
      let t69 = acc0 - t99;
      let t100 = rates_el97["hi"];
      let t101 = -1;
      let t79 = t100 === t101;
      let t102 = 100000000000.0;
      let t82 = t79 ? t102 : t100;
      let t83 = t82 - t99;
      let t103 = 0;
      let t84 = Math.min(Math.max(t69, t103), t83);
      let t104 = rates_el97["rate"];
      let t52 = t84 * t104;
      acc105 += t52;
    }
    arr106.push(acc105);
  }
  return arr106;
}

export function _in_br(input) {
  let t88 = input["statuses"];
  let arr101 = [];
  for (let statuses_i90 = 0; statuses_i90 < t88.length; statuses_i90++) {
    let statuses_el89 = t88[statuses_i90];
    let t91 = input["income"];
    let t92 = statuses_el89["std"];
    let t68 = t91 - t92;
    let t93 = 0;
    let acc0 = Math.max(t68, t93);
    let t94 = statuses_el89["rates"];
    let arr102 = [];
    for (let rates_i96 = 0; rates_i96 < t94.length; rates_i96++) {
      let rates_el95 = t94[rates_i96];
      let t97 = rates_el95["lo"];
      let t57 = acc0 >= t97;
      let t98 = rates_el95["hi"];
      let t99 = -1;
      let t84 = t98 === t99;
      let t100 = 100000000000.0;
      let t87 = t84 ? t100 : t98;
      let t61 = acc0 < t87;
      let t62 = t57 && t61;
      arr102.push(t62);
    }
    arr101.push(arr102);
  }
  return arr101;
}

export function _fed_marg(input) {
  let t104 = input["statuses"];
  let arr120 = [];
  for (let statuses_i106 = 0; statuses_i106 < t104.length; statuses_i106++) {
    let statuses_el105 = t104[statuses_i106];
    let t107 = input["income"];
    let t108 = statuses_el105["std"];
    let t74 = t107 - t108;
    let t109 = 0;
    let acc0 = Math.max(t74, t109);
    let t110 = statuses_el105["rates"];
    let acc119 = 0.0;
    for (let rates_i112 = 0; rates_i112 < t110.length; rates_i112++) {
      let rates_el111 = t110[rates_i112];
      let t113 = rates_el111["lo"];
      let t84 = acc0 >= t113;
      let t114 = rates_el111["hi"];
      let t115 = -1;
      let t93 = t114 === t115;
      let t116 = 100000000000.0;
      let t96 = t93 ? t116 : t114;
      let t97 = acc0 < t96;
      let t98 = t84 && t97;
      let t117 = rates_el111["rate"];
      let t118 = 0;
      let t67 = t98 ? t117 : t118;
      acc119 += t67;
    }
    arr120.push(acc119);
  }
  return arr120;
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
    let t81 = t117 - t118;
    let t119 = 0;
    let acc0 = Math.max(t81, t119);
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
    let t75 = acc129 / acc1;
    arr136.push(t75);
  }
  return arr136;
}

export function _ss_wage_base(input) {
  let t77 = 168600.0;
  return t77;
}

export function _ss_rate(input) {
  let t78 = 0.062;
  return t78;
}

export function _ss_tax(input) {
  let t84 = input["income"];
  let t85 = 168600.0;
  let acc0 = Math.min(t84, t85);
  let t86 = 0.062;
  let t83 = acc0 * t86;
  return t83;
}

export function _med_base_rate(input) {
  let t85 = 0.0145;
  return t85;
}

export function _med_tax(input) {
  let t88 = input["income"];
  let t89 = 0.0145;
  let t87 = t88 * t89;
  return t87;
}

export function _addl_med_rate(input) {
  let t89 = 0.009;
  return t89;
}

export function _addl_med_tax(input) {
  let t101 = input["statuses"];
  let arr108 = [];
  for (let statuses_i103 = 0; statuses_i103 < t101.length; statuses_i103++) {
    let statuses_el102 = t101[statuses_i103];
    let t104 = input["income"];
    let t105 = statuses_el102["addl_threshold"];
    let t94 = t104 - t105;
    let t106 = 0;
    let acc0 = Math.max(t94, t106);
    let t107 = 0.009;
    let t100 = acc0 * t107;
    arr108.push(t100);
  }
  return arr108;
}

export function _fica_tax(input) {
  let t128 = input["income"];
  let t129 = 168600.0;
  let acc0 = Math.min(t128, t129);
  let t130 = 0.062;
  let t112 = acc0 * t130;
  let t131 = 0.0145;
  let t115 = t128 * t131;
  let t103 = t112 + t115;
  let t132 = input["statuses"];
  let arr139 = [];
  for (let statuses_i134 = 0; statuses_i134 < t132.length; statuses_i134++) {
    let statuses_el133 = t132[statuses_i134];
    let t135 = input["income"];
    let t136 = statuses_el133["addl_threshold"];
    let t121 = t135 - t136;
    let t137 = 0;
    let acc1 = Math.max(t121, t137);
    let t138 = 0.009;
    let t127 = acc1 * t138;
    let t106 = t103 + t127;
    arr139.push(t106);
  }
  return arr139;
}

export function _fica_eff(input) {
  let t138 = input["income"];
  let t139 = 168600.0;
  let acc0 = Math.min(t138, t139);
  let t140 = 0.062;
  let t119 = acc0 * t140;
  let t141 = 0.0145;
  let t122 = t138 * t141;
  let t123 = t119 + t122;
  let t142 = input["statuses"];
  let t149 = 1.0;
  let acc2 = Math.max(t138, t149);
  let arr154 = [];
  for (let statuses_i144 = 0; statuses_i144 < t142.length; statuses_i144++) {
    let statuses_el143 = t142[statuses_i144];
    let t145 = input["income"];
    let t146 = statuses_el143["addl_threshold"];
    let t130 = t145 - t146;
    let t147 = 0;
    let acc1 = Math.max(t130, t147);
    let t148 = 0.009;
    let t136 = acc1 * t148;
    let t137 = t123 + t136;
    let t113 = t137 / acc2;
    arr154.push(t113);
  }
  return arr154;
}

export function _total_tax(input) {
  let t191 = input["statuses"];
  let t207 = input["income"];
  let t208 = 168600.0;
  let acc1 = Math.min(t207, t208);
  let t209 = 0.062;
  let t166 = acc1 * t209;
  let t210 = 0.0145;
  let t169 = t207 * t210;
  let t170 = t166 + t169;
  let t219 = input["state_rate"];
  let t187 = t207 * t219;
  let t224 = input["local_rate"];
  let t190 = t207 * t224;
  let arr229 = [];
  for (let statuses_i193 = 0; statuses_i193 < t191.length; statuses_i193++) {
    let statuses_el192 = t191[statuses_i193];
    let t194 = input["income"];
    let t195 = statuses_el192["std"];
    let t128 = t194 - t195;
    let t196 = 0;
    let acc0 = Math.max(t128, t196);
    let t197 = statuses_el192["rates"];
    let acc206 = 0.0;
    for (let rates_i199 = 0; rates_i199 < t197.length; rates_i199++) {
      let rates_el198 = t197[rates_i199];
      let t200 = rates_el198["lo"];
      let t138 = acc0 - t200;
      let t201 = rates_el198["hi"];
      let t202 = -1;
      let t148 = t201 === t202;
      let t203 = 100000000000.0;
      let t151 = t148 ? t203 : t201;
      let t152 = t151 - t200;
      let t204 = 0;
      let t153 = Math.min(Math.max(t138, t204), t152);
      let t205 = rates_el198["rate"];
      let t159 = t153 * t205;
      acc206 += t159;
    }
    let t213 = input["income"];
    let t214 = statuses_el192["addl_threshold"];
    let t177 = t213 - t214;
    let t215 = 0;
    let acc2 = Math.max(t177, t215);
    let t216 = 0.009;
    let t183 = acc2 * t216;
    let t184 = t170 + t183;
    let t116 = acc206 + t184;
    let t119 = t116 + t187;
    let t122 = t119 + t190;
    arr229.push(t122);
  }
  return arr229;
}

export function _total_eff(input) {
  let t203 = input["statuses"];
  let t219 = input["income"];
  let t220 = 168600.0;
  let acc1 = Math.min(t219, t220);
  let t221 = 0.062;
  let t173 = acc1 * t221;
  let t222 = 0.0145;
  let t176 = t219 * t222;
  let t177 = t173 + t176;
  let t231 = input["state_rate"];
  let t195 = t219 * t231;
  let t236 = input["local_rate"];
  let t200 = t219 * t236;
  let t241 = 1.0;
  let acc3 = Math.max(t219, t241);
  let arr246 = [];
  for (let statuses_i205 = 0; statuses_i205 < t203.length; statuses_i205++) {
    let statuses_el204 = t203[statuses_i205];
    let t206 = input["income"];
    let t207 = statuses_el204["std"];
    let t135 = t206 - t207;
    let t208 = 0;
    let acc0 = Math.max(t135, t208);
    let t209 = statuses_el204["rates"];
    let acc218 = 0.0;
    for (let rates_i211 = 0; rates_i211 < t209.length; rates_i211++) {
      let rates_el210 = t209[rates_i211];
      let t212 = rates_el210["lo"];
      let t145 = acc0 - t212;
      let t213 = rates_el210["hi"];
      let t214 = -1;
      let t155 = t213 === t214;
      let t215 = 100000000000.0;
      let t158 = t155 ? t215 : t213;
      let t159 = t158 - t212;
      let t216 = 0;
      let t160 = Math.min(Math.max(t145, t216), t159);
      let t217 = rates_el210["rate"];
      let t166 = t160 * t217;
      acc218 += t166;
    }
    let t225 = input["income"];
    let t226 = statuses_el204["addl_threshold"];
    let t184 = t225 - t226;
    let t227 = 0;
    let acc2 = Math.max(t184, t227);
    let t228 = 0.009;
    let t190 = acc2 * t228;
    let t191 = t177 + t190;
    let t192 = acc218 + t191;
    let t197 = t192 + t195;
    let t202 = t197 + t200;
    let t129 = t202 / acc3;
    arr246.push(t129);
  }
  return arr246;
}

export function _after_tax(input) {
  let t207 = input["statuses"];
  let t223 = input["income"];
  let t224 = 168600.0;
  let acc1 = Math.min(t223, t224);
  let t225 = 0.062;
  let t177 = acc1 * t225;
  let t226 = 0.0145;
  let t180 = t223 * t226;
  let t181 = t177 + t180;
  let t235 = input["state_rate"];
  let t199 = t223 * t235;
  let t240 = input["local_rate"];
  let t204 = t223 * t240;
  let arr246 = [];
  for (let statuses_i209 = 0; statuses_i209 < t207.length; statuses_i209++) {
    let statuses_el208 = t207[statuses_i209];
    let t210 = input["income"];
    let t211 = statuses_el208["std"];
    let t139 = t210 - t211;
    let t212 = 0;
    let acc0 = Math.max(t139, t212);
    let t213 = statuses_el208["rates"];
    let acc222 = 0.0;
    for (let rates_i215 = 0; rates_i215 < t213.length; rates_i215++) {
      let rates_el214 = t213[rates_i215];
      let t216 = rates_el214["lo"];
      let t149 = acc0 - t216;
      let t217 = rates_el214["hi"];
      let t218 = -1;
      let t159 = t217 === t218;
      let t219 = 100000000000.0;
      let t162 = t159 ? t219 : t217;
      let t163 = t162 - t216;
      let t220 = 0;
      let t164 = Math.min(Math.max(t149, t220), t163);
      let t221 = rates_el214["rate"];
      let t170 = t164 * t221;
      acc222 += t170;
    }
    let t229 = input["income"];
    let t230 = statuses_el208["addl_threshold"];
    let t188 = t229 - t230;
    let t231 = 0;
    let acc2 = Math.max(t188, t231);
    let t232 = 0.009;
    let t194 = acc2 * t232;
    let t195 = t181 + t194;
    let t196 = acc222 + t195;
    let t201 = t196 + t199;
    let t206 = t201 + t204;
    let t245 = input["income"];
    let t133 = t245 - t206;
    arr246.push(t133);
  }
  return arr246;
}

export function _take_home(input) {
  let t214 = input["statuses"];
  let t230 = input["income"];
  let t231 = 168600.0;
  let acc1 = Math.min(t230, t231);
  let t232 = 0.062;
  let t183 = acc1 * t232;
  let t233 = 0.0145;
  let t186 = t230 * t233;
  let t187 = t183 + t186;
  let t242 = input["state_rate"];
  let t205 = t230 * t242;
  let t247 = input["local_rate"];
  let t210 = t230 * t247;
  let arr254 = [];
  for (let statuses_i216 = 0; statuses_i216 < t214.length; statuses_i216++) {
    let statuses_el215 = t214[statuses_i216];
    let t217 = input["income"];
    let t218 = statuses_el215["std"];
    let t145 = t217 - t218;
    let t219 = 0;
    let acc0 = Math.max(t145, t219);
    let t220 = statuses_el215["rates"];
    let acc229 = 0.0;
    for (let rates_i222 = 0; rates_i222 < t220.length; rates_i222++) {
      let rates_el221 = t220[rates_i222];
      let t223 = rates_el221["lo"];
      let t155 = acc0 - t223;
      let t224 = rates_el221["hi"];
      let t225 = -1;
      let t165 = t224 === t225;
      let t226 = 100000000000.0;
      let t168 = t165 ? t226 : t224;
      let t169 = t168 - t223;
      let t227 = 0;
      let t170 = Math.min(Math.max(t155, t227), t169);
      let t228 = rates_el221["rate"];
      let t176 = t170 * t228;
      acc229 += t176;
    }
    let t236 = input["income"];
    let t237 = statuses_el215["addl_threshold"];
    let t194 = t236 - t237;
    let t238 = 0;
    let acc2 = Math.max(t194, t238);
    let t239 = 0.009;
    let t200 = acc2 * t239;
    let t201 = t187 + t200;
    let t202 = acc229 + t201;
    let t207 = t202 + t205;
    let t212 = t207 + t210;
    let t252 = input["income"];
    let t213 = t252 - t212;
    let t253 = input["retirement_contrib"];
    let t137 = t213 - t253;
    arr254.push(t137);
  }
  return arr254;
}

export function _summary(input) {
  let t269 = input["statuses"];
  let t286 = input["income"];
  let t287 = 1.0;
  let acc1 = Math.max(t286, t287);
  let t294 = 168600.0;
  let acc2 = Math.min(t286, t294);
  let t295 = 0.062;
  let t221 = acc2 * t295;
  let t296 = 0.0145;
  let t224 = t286 * t296;
  let t225 = t221 + t224;
  let t303 = input["state_rate"];
  let t248 = t286 * t303;
  let t151 = { "marginal": t303, "effective": t303, "tax": t248 };
  let t304 = input["local_rate"];
  let t251 = t286 * t304;
  let t155 = { "marginal": t304, "effective": t304, "tax": t251 };
  let arr317 = [];
  for (let statuses_i271 = 0; statuses_i271 < t269.length; statuses_i271++) {
    let statuses_el270 = t269[statuses_i271];
    let t272 = input["income"];
    let t273 = statuses_el270["std"];
    let t168 = t272 - t273;
    let t274 = 0;
    let acc0 = Math.max(t168, t274);
    let t275 = statuses_el270["rates"];
    let acc284 = 0.0;
    let acc285 = 0.0;
    for (let rates_i277 = 0; rates_i277 < t275.length; rates_i277++) {
      let rates_el276 = t275[rates_i277];
      let t278 = rates_el276["lo"];
      let t178 = acc0 >= t278;
      let t279 = rates_el276["hi"];
      let t280 = -1;
      let t187 = t279 === t280;
      let t281 = 100000000000.0;
      let t190 = t187 ? t281 : t279;
      let t191 = acc0 < t190;
      let t192 = t178 && t191;
      let t282 = rates_el276["rate"];
      let t283 = 0;
      let t200 = t192 ? t282 : t283;
      acc284 += t200;
      let t203 = acc0 - t278;
      let t206 = t190 - t278;
      let t207 = Math.min(Math.max(t203, t283), t206);
      let t208 = t207 * t282;
      acc285 += t208;
    }
    let t215 = acc285 / acc1;
    let t144 = { "marginal": acc284, "effective": t215, "tax": acc285 };
    let t299 = input["income"];
    let t300 = statuses_el270["addl_threshold"];
    let t232 = t299 - t300;
    let t301 = 0;
    let acc3 = Math.max(t232, t301);
    let t302 = 0.009;
    let t238 = acc3 * t302;
    let t239 = t225 + t238;
    let t245 = t239 / acc1;
    let t147 = { "effective": t245, "tax": t239 };
    let t252 = acc285 + t239;
    let t254 = t252 + t248;
    let t256 = t254 + t251;
    let t262 = t256 / acc1;
    let t158 = { "effective": t262, "tax": t256 };
    let t310 = input["income"];
    let t265 = t310 - t256;
    let t311 = input["retirement_contrib"];
    let t268 = t265 - t311;
    let t312 = statuses_el270["name"];
    let t162 = { "filing_status": t312, "federal": t144, "fica": t147, "state": t151, "local": t155, "total": t158, "after_tax": t265, "retirement_contrib": t311, "take_home": t268 };
    arr317.push(t162);
  }
  return arr317;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t121 = input["statuses"];
  let t138 = input["income"];
  let t139 = 1.0;
  let acc1 = Math.max(t138, t139);
  let t146 = 168600.0;
  let acc2 = Math.min(t138, t146);
  let t147 = 0.062;
  let t63 = acc2 * t147;
  let t148 = 0.0145;
  let t66 = t138 * t148;
  let t67 = t63 + t66;
  let t155 = input["state_rate"];
  let t93 = t138 * t155;
  let t94 = { "marginal": t155, "effective": t155, "tax": t93 };
  let t156 = input["local_rate"];
  let t99 = t138 * t156;
  let t100 = { "marginal": t156, "effective": t156, "tax": t99 };
  let arr169 = [];
  for (let statuses_i123 = 0; statuses_i123 < t121.length; statuses_i123++) {
    let statuses_el122 = t121[statuses_i123];
    let t124 = input["income"];
    let t125 = statuses_el122["std"];
    let t9 = t124 - t125;
    let t126 = 0;
    let acc0 = Math.max(t9, t126);
    let t127 = statuses_el122["rates"];
    let acc136 = 0.0;
    let acc137 = 0.0;
    for (let rates_i129 = 0; rates_i129 < t127.length; rates_i129++) {
      let rates_el128 = t127[rates_i129];
      let t130 = rates_el128["lo"];
      let t19 = acc0 >= t130;
      let t131 = rates_el128["hi"];
      let t132 = -1;
      let t28 = t131 === t132;
      let t133 = 100000000000.0;
      let t31 = t28 ? t133 : t131;
      let t32 = acc0 < t31;
      let t33 = t19 && t32;
      let t134 = rates_el128["rate"];
      let t135 = 0;
      let t41 = t33 ? t134 : t135;
      acc136 += t41;
      let t44 = acc0 - t130;
      let t47 = t31 - t130;
      let t48 = Math.min(Math.max(t44, t135), t47);
      let t49 = t48 * t134;
      acc137 += t49;
    }
    let t56 = acc137 / acc1;
    let t57 = { "marginal": acc136, "effective": t56, "tax": acc137 };
    let t151 = input["income"];
    let t152 = statuses_el122["addl_threshold"];
    let t74 = t151 - t152;
    let t153 = 0;
    let acc3 = Math.max(t74, t153);
    let t154 = 0.009;
    let t80 = acc3 * t154;
    let t81 = t67 + t80;
    let t87 = t81 / acc1;
    let t88 = { "effective": t87, "tax": t81 };
    let t101 = acc137 + t81;
    let t103 = t101 + t93;
    let t105 = t103 + t99;
    let t111 = t105 / acc1;
    let t112 = { "effective": t111, "tax": t105 };
    let t162 = input["income"];
    let t115 = t162 - t105;
    let t163 = input["retirement_contrib"];
    let t119 = t115 - t163;
    let t164 = statuses_el122["name"];
    let t120 = { "filing_status": t164, "federal": t57, "fica": t88, "state": t94, "local": t100, "total": t112, "after_tax": t115, "retirement_contrib": t163, "take_home": t119 };
    arr169.push(t120);
  }
  let joint_result = { "summary": arr169 };
  return joint_result;
}

