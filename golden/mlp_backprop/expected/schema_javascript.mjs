const __kumiInputContract = {"hidden":{"kind":"array","element":{"kind":"hash","fields":{"w2":{"kind":"float"},"b1":{"kind":"float"},"win":{"kind":"array","element":{"kind":"hash","fields":{"w":{"kind":"float"},"x":{"kind":"float"}}}}}}},"b_out":{"kind":"float"},"y":{"kind":"float"}};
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
export function _pre(input) {
  let t17 = input["hidden"];
  let arr27 = [];
  for (let hidden_i19 = 0; hidden_i19 < t17.length; hidden_i19++) {
    let hidden_el18 = t17[hidden_i19];
    let t20 = hidden_el18["win"];
    let acc25 = 0.0;
    for (let win_i22 = 0; win_i22 < t20.length; win_i22++) {
      let win_el21 = t20[win_i22];
      let t23 = win_el21["w"];
      let t24 = win_el21["x"];
      let t11 = t23 * t24;
      acc25 += t11;
    }
    let t26 = hidden_el18["b1"];
    let t16 = acc25 + t26;
    arr27.push(t16);
  }
  return arr27;
}

export function _h(input) {
  let t35 = input["hidden"];
  let arr45 = [];
  for (let hidden_i37 = 0; hidden_i37 < t35.length; hidden_i37++) {
    let hidden_el36 = t35[hidden_i37];
    let t38 = hidden_el36["win"];
    let acc43 = 0.0;
    for (let win_i40 = 0; win_i40 < t38.length; win_i40++) {
      let win_el39 = t38[win_i40];
      let t41 = win_el39["w"];
      let t42 = win_el39["x"];
      let t29 = t41 * t42;
      acc43 += t29;
    }
    let t44 = hidden_el36["b1"];
    let t34 = acc43 + t44;
    let t18 = Math.tanh(t34);
    arr45.push(t18);
  }
  return arr45;
}

export function _o_pre(input) {
  let t44 = input["hidden"];
  let acc55 = 0.0;
  for (let hidden_i46 = 0; hidden_i46 < t44.length; hidden_i46++) {
    let hidden_el45 = t44[hidden_i46];
    let t47 = hidden_el45["win"];
    let acc52 = 0.0;
    for (let win_i49 = 0; win_i49 < t47.length; win_i49++) {
      let win_el48 = t47[win_i49];
      let t50 = win_el48["w"];
      let t51 = win_el48["x"];
      let t37 = t50 * t51;
      acc52 += t37;
    }
    let t53 = hidden_el45["b1"];
    let t42 = acc52 + t53;
    let t43 = Math.tanh(t42);
    let t54 = hidden_el45["w2"];
    let t23 = t54 * t43;
    acc55 += t23;
  }
  let t56 = input["b_out"];
  let t26 = acc55 + t56;
  return t26;
}

export function _o(input) {
  let t59 = input["hidden"];
  let acc70 = 0.0;
  for (let hidden_i61 = 0; hidden_i61 < t59.length; hidden_i61++) {
    let hidden_el60 = t59[hidden_i61];
    let t62 = hidden_el60["win"];
    let acc67 = 0.0;
    for (let win_i64 = 0; win_i64 < t62.length; win_i64++) {
      let win_el63 = t62[win_i64];
      let t65 = win_el63["w"];
      let t66 = win_el63["x"];
      let t48 = t65 * t66;
      acc67 += t48;
    }
    let t68 = hidden_el60["b1"];
    let t53 = acc67 + t68;
    let t54 = Math.tanh(t53);
    let t69 = hidden_el60["w2"];
    let t55 = t69 * t54;
    acc70 += t55;
  }
  let t71 = input["b_out"];
  let t58 = acc70 + t71;
  let t72 = 0.0;
  let t31 = t72 - t58;
  let t32 = Math.exp(t31);
  let t73 = 1.0;
  let t33 = t73 + t32;
  let t34 = t73 / t33;
  return t34;
}

export function _output(input) {
  let t67 = input["hidden"];
  let acc78 = 0.0;
  for (let hidden_i69 = 0; hidden_i69 < t67.length; hidden_i69++) {
    let hidden_el68 = t67[hidden_i69];
    let t70 = hidden_el68["win"];
    let acc75 = 0.0;
    for (let win_i72 = 0; win_i72 < t70.length; win_i72++) {
      let win_el71 = t70[win_i72];
      let t73 = win_el71["w"];
      let t74 = win_el71["x"];
      let t52 = t73 * t74;
      acc75 += t52;
    }
    let t76 = hidden_el68["b1"];
    let t57 = acc75 + t76;
    let t58 = Math.tanh(t57);
    let t77 = hidden_el68["w2"];
    let t59 = t77 * t58;
    acc78 += t59;
  }
  let t79 = input["b_out"];
  let t62 = acc78 + t79;
  let t80 = 0.0;
  let t63 = t80 - t62;
  let t64 = Math.exp(t63);
  let t81 = 1.0;
  let t65 = t81 + t64;
  let t66 = t81 / t65;
  return t66;
}

export function _oc(input) {
  let t71 = input["hidden"];
  let acc82 = 0.0;
  for (let hidden_i73 = 0; hidden_i73 < t71.length; hidden_i73++) {
    let hidden_el72 = t71[hidden_i73];
    let t74 = hidden_el72["win"];
    let acc79 = 0.0;
    for (let win_i76 = 0; win_i76 < t74.length; win_i76++) {
      let win_el75 = t74[win_i76];
      let t77 = win_el75["w"];
      let t78 = win_el75["x"];
      let t56 = t77 * t78;
      acc79 += t56;
    }
    let t80 = hidden_el72["b1"];
    let t61 = acc79 + t80;
    let t62 = Math.tanh(t61);
    let t81 = hidden_el72["w2"];
    let t63 = t81 * t62;
    acc82 += t63;
  }
  let t83 = input["b_out"];
  let t66 = acc82 + t83;
  let t84 = 0.0;
  let t67 = t84 - t66;
  let t68 = Math.exp(t67);
  let t85 = 1.0;
  let t69 = t85 + t68;
  let t70 = t85 / t69;
  let t86 = 1.0e-06;
  let t87 = 0.999999;
  let t39 = Math.min(Math.max(t70, t86), t87);
  return t39;
}

export function _loss(input) {
  let t89 = input["hidden"];
  let acc100 = 0.0;
  for (let hidden_i91 = 0; hidden_i91 < t89.length; hidden_i91++) {
    let hidden_el90 = t89[hidden_i91];
    let t92 = hidden_el90["win"];
    let acc97 = 0.0;
    for (let win_i94 = 0; win_i94 < t92.length; win_i94++) {
      let win_el93 = t92[win_i94];
      let t95 = win_el93["w"];
      let t96 = win_el93["x"];
      let t71 = t95 * t96;
      acc97 += t71;
    }
    let t98 = hidden_el90["b1"];
    let t76 = acc97 + t98;
    let t77 = Math.tanh(t76);
    let t99 = hidden_el90["w2"];
    let t78 = t99 * t77;
    acc100 += t78;
  }
  let t101 = input["b_out"];
  let t81 = acc100 + t101;
  let t102 = 0.0;
  let t82 = t102 - t81;
  let t83 = Math.exp(t82);
  let t103 = 1.0;
  let t84 = t103 + t83;
  let t85 = t103 / t84;
  let t104 = 1.0e-06;
  let t105 = 0.999999;
  let t88 = Math.min(Math.max(t85, t104), t105);
  let t43 = Math.log(t88);
  let t106 = input["y"];
  let t44 = t106 * t43;
  let t47 = t103 - t106;
  let t50 = t103 - t88;
  let t51 = Math.log(t50);
  let t52 = t47 * t51;
  let t53 = t44 + t52;
  let t54 = t102 - t53;
  return t54;
}

export function _dpre_out(input) {
  let t89 = input["hidden"];
  let acc100 = 0.0;
  for (let hidden_i91 = 0; hidden_i91 < t89.length; hidden_i91++) {
    let hidden_el90 = t89[hidden_i91];
    let t92 = hidden_el90["win"];
    let acc97 = 0.0;
    for (let win_i94 = 0; win_i94 < t92.length; win_i94++) {
      let win_el93 = t92[win_i94];
      let t95 = win_el93["w"];
      let t96 = win_el93["x"];
      let t74 = t95 * t96;
      acc97 += t74;
    }
    let t98 = hidden_el90["b1"];
    let t79 = acc97 + t98;
    let t80 = Math.tanh(t79);
    let t99 = hidden_el90["w2"];
    let t81 = t99 * t80;
    acc100 += t81;
  }
  let t101 = input["b_out"];
  let t84 = acc100 + t101;
  let t102 = 0.0;
  let t85 = t102 - t84;
  let t86 = Math.exp(t85);
  let t103 = 1.0;
  let t87 = t103 + t86;
  let t88 = t103 / t87;
  let t104 = input["y"];
  let t57 = t88 - t104;
  return t57;
}

export function _dh(input) {
  let t97 = input["hidden"];
  let acc108 = 0.0;
  for (let hidden_i99 = 0; hidden_i99 < t97.length; hidden_i99++) {
    let hidden_el98 = t97[hidden_i99];
    let t100 = hidden_el98["win"];
    let acc105 = 0.0;
    for (let win_i102 = 0; win_i102 < t100.length; win_i102++) {
      let win_el101 = t100[win_i102];
      let t103 = win_el101["w"];
      let t104 = win_el101["x"];
      let t80 = t103 * t104;
      acc105 += t80;
    }
    let t106 = hidden_el98["b1"];
    let t85 = acc105 + t106;
    let t86 = Math.tanh(t85);
    let t107 = hidden_el98["w2"];
    let t87 = t107 * t86;
    acc108 += t87;
  }
  let t109 = input["b_out"];
  let t90 = acc108 + t109;
  let t110 = 0.0;
  let t91 = t110 - t90;
  let t92 = Math.exp(t91);
  let t111 = 1.0;
  let t93 = t111 + t92;
  let t94 = t111 / t93;
  let t112 = input["y"];
  let t96 = t94 - t112;
  let arr116 = [];
  for (let hidden_i114 = 0; hidden_i114 < t97.length; hidden_i114++) {
    let hidden_el113 = t97[hidden_i114];
    let t115 = hidden_el113["w2"];
    let t63 = t96 * t115;
    arr116.push(t63);
  }
  return arr116;
}

export function _dpre(input) {
  let t110 = input["hidden"];
  let acc121 = 0.0;
  let arr129 = [];
  for (let hidden_i112 = 0; hidden_i112 < t110.length; hidden_i112++) {
    let hidden_el111 = t110[hidden_i112];
    let t113 = hidden_el111["win"];
    let acc118 = 0.0;
    for (let win_i115 = 0; win_i115 < t113.length; win_i115++) {
      let win_el114 = t113[win_i115];
      let t116 = win_el114["w"];
      let t117 = win_el114["x"];
      let t88 = t116 * t117;
      acc118 += t88;
    }
    let t119 = hidden_el111["b1"];
    let t93 = acc118 + t119;
    let t94 = Math.tanh(t93);
    arr129.push(t94);
    let t120 = hidden_el111["w2"];
    let t95 = t120 * t94;
    acc121 += t95;
  }
  let t122 = input["b_out"];
  let t98 = acc121 + t122;
  let t123 = 0.0;
  let t99 = t123 - t98;
  let t100 = Math.exp(t99);
  let t124 = 1.0;
  let t101 = t124 + t100;
  let t102 = t124 / t101;
  let t125 = input["y"];
  let t104 = t102 - t125;
  let arr132 = [];
  for (let hidden_i127 = 0; hidden_i127 < t110.length; hidden_i127++) {
    let hidden_el126 = t110[hidden_i127];
    let t128 = hidden_el126["w2"];
    let t109 = t104 * t128;
    let t130 = arr129[hidden_i127];
    let t69 = t130 * t130;
    let t131 = 1.0;
    let t70 = t131 - t69;
    let t71 = t109 * t70;
    arr132.push(t71);
  }
  return arr132;
}

export function _grad_b_out(input) {
  let t106 = input["hidden"];
  let acc117 = 0.0;
  for (let hidden_i108 = 0; hidden_i108 < t106.length; hidden_i108++) {
    let hidden_el107 = t106[hidden_i108];
    let t109 = hidden_el107["win"];
    let acc114 = 0.0;
    for (let win_i111 = 0; win_i111 < t109.length; win_i111++) {
      let win_el110 = t109[win_i111];
      let t112 = win_el110["w"];
      let t113 = win_el110["x"];
      let t89 = t112 * t113;
      acc114 += t89;
    }
    let t115 = hidden_el107["b1"];
    let t94 = acc114 + t115;
    let t95 = Math.tanh(t94);
    let t116 = hidden_el107["w2"];
    let t96 = t116 * t95;
    acc117 += t96;
  }
  let t118 = input["b_out"];
  let t99 = acc117 + t118;
  let t119 = 0.0;
  let t100 = t119 - t99;
  let t101 = Math.exp(t100);
  let t120 = 1.0;
  let t102 = t120 + t101;
  let t103 = t120 / t102;
  let t121 = input["y"];
  let t105 = t103 - t121;
  return t105;
}

export function _grad_w2(input) {
  let t110 = input["hidden"];
  let acc121 = 0.0;
  let arr128 = [];
  for (let hidden_i112 = 0; hidden_i112 < t110.length; hidden_i112++) {
    let hidden_el111 = t110[hidden_i112];
    let t113 = hidden_el111["win"];
    let acc118 = 0.0;
    for (let win_i115 = 0; win_i115 < t113.length; win_i115++) {
      let win_el114 = t113[win_i115];
      let t116 = win_el114["w"];
      let t117 = win_el114["x"];
      let t93 = t116 * t117;
      acc118 += t93;
    }
    let t119 = hidden_el111["b1"];
    let t98 = acc118 + t119;
    let t99 = Math.tanh(t98);
    arr128.push(t99);
    let t120 = hidden_el111["w2"];
    let t100 = t120 * t99;
    acc121 += t100;
  }
  let t122 = input["b_out"];
  let t103 = acc121 + t122;
  let t123 = 0.0;
  let t104 = t123 - t103;
  let t105 = Math.exp(t104);
  let t124 = 1.0;
  let t106 = t124 + t105;
  let t107 = t124 / t106;
  let t125 = input["y"];
  let t109 = t107 - t125;
  let arr130 = [];
  for (let hidden_i127 = 0; hidden_i127 < t110.length; hidden_i127++) {
    let hidden_el126 = t110[hidden_i127];
    let t129 = arr128[hidden_i127];
    let t76 = t109 * t129;
    arr130.push(t76);
  }
  return arr130;
}

export function _grad_b1(input) {
  let t121 = input["hidden"];
  let acc132 = 0.0;
  let arr140 = [];
  for (let hidden_i123 = 0; hidden_i123 < t121.length; hidden_i123++) {
    let hidden_el122 = t121[hidden_i123];
    let t124 = hidden_el122["win"];
    let acc129 = 0.0;
    for (let win_i126 = 0; win_i126 < t124.length; win_i126++) {
      let win_el125 = t124[win_i126];
      let t127 = win_el125["w"];
      let t128 = win_el125["x"];
      let t94 = t127 * t128;
      acc129 += t94;
    }
    let t130 = hidden_el122["b1"];
    let t99 = acc129 + t130;
    let t100 = Math.tanh(t99);
    arr140.push(t100);
    let t131 = hidden_el122["w2"];
    let t101 = t131 * t100;
    acc132 += t101;
  }
  let t133 = input["b_out"];
  let t104 = acc132 + t133;
  let t134 = 0.0;
  let t105 = t134 - t104;
  let t106 = Math.exp(t105);
  let t135 = 1.0;
  let t107 = t135 + t106;
  let t108 = t135 / t107;
  let t136 = input["y"];
  let t110 = t108 - t136;
  let arr143 = [];
  for (let hidden_i138 = 0; hidden_i138 < t121.length; hidden_i138++) {
    let hidden_el137 = t121[hidden_i138];
    let t139 = hidden_el137["w2"];
    let t115 = t110 * t139;
    let t141 = arr140[hidden_i138];
    let t118 = t141 * t141;
    let t142 = 1.0;
    let t119 = t142 - t118;
    let t120 = t115 * t119;
    arr143.push(t120);
  }
  return arr143;
}

export function _grad_w1(input) {
  let t129 = input["hidden"];
  let acc140 = 0.0;
  let arr148 = [];
  for (let hidden_i131 = 0; hidden_i131 < t129.length; hidden_i131++) {
    let hidden_el130 = t129[hidden_i131];
    let t132 = hidden_el130["win"];
    let acc137 = 0.0;
    for (let win_i134 = 0; win_i134 < t132.length; win_i134++) {
      let win_el133 = t132[win_i134];
      let t135 = win_el133["w"];
      let t136 = win_el133["x"];
      let t102 = t135 * t136;
      acc137 += t102;
    }
    let t138 = hidden_el130["b1"];
    let t107 = acc137 + t138;
    let t108 = Math.tanh(t107);
    arr148.push(t108);
    let t139 = hidden_el130["w2"];
    let t109 = t139 * t108;
    acc140 += t109;
  }
  let t141 = input["b_out"];
  let t112 = acc140 + t141;
  let t142 = 0.0;
  let t113 = t142 - t112;
  let t114 = Math.exp(t113);
  let t143 = 1.0;
  let t115 = t143 + t114;
  let t116 = t143 / t115;
  let t144 = input["y"];
  let t118 = t116 - t144;
  let arr155 = [];
  for (let hidden_i146 = 0; hidden_i146 < t129.length; hidden_i146++) {
    let hidden_el145 = t129[hidden_i146];
    let t147 = hidden_el145["w2"];
    let t123 = t118 * t147;
    let t149 = arr148[hidden_i146];
    let t126 = t149 * t149;
    let t150 = 1.0;
    let t127 = t150 - t126;
    let t128 = t123 * t127;
    let t151 = hidden_el145["win"];
    let arr156 = [];
    for (let win_i153 = 0; win_i153 < t151.length; win_i153++) {
      let win_el152 = t151[win_i153];
      let t154 = win_el152["x"];
      let t85 = t128 * t154;
      arr156.push(t85);
    }
    arr155.push(arr156);
  }
  return arr155;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t69 = input["hidden"];
  let acc80 = 0.0;
  let arr89 = [];
  for (let hidden_i71 = 0; hidden_i71 < t69.length; hidden_i71++) {
    let hidden_el70 = t69[hidden_i71];
    let t72 = hidden_el70["win"];
    let acc77 = 0.0;
    for (let win_i74 = 0; win_i74 < t72.length; win_i74++) {
      let win_el73 = t72[win_i74];
      let t75 = win_el73["w"];
      let t76 = win_el73["x"];
      let t17 = t75 * t76;
      acc77 += t17;
    }
    let t78 = hidden_el70["b1"];
    let t22 = acc77 + t78;
    let t23 = Math.tanh(t22);
    arr89.push(t23);
    let t79 = hidden_el70["w2"];
    let t24 = t79 * t23;
    acc80 += t24;
  }
  let t81 = input["b_out"];
  let t27 = acc80 + t81;
  let t82 = 0.0;
  let t28 = t82 - t27;
  let t29 = Math.exp(t28);
  let t83 = 1.0;
  let t30 = t83 + t29;
  let t31 = t83 / t30;
  let t84 = 1.0e-06;
  let t85 = 0.999999;
  let t36 = Math.min(Math.max(t31, t84), t85);
  let t37 = Math.log(t36);
  let t86 = input["y"];
  let t38 = t86 * t37;
  let t41 = t83 - t86;
  let t43 = t83 - t36;
  let t44 = Math.log(t43);
  let t45 = t41 * t44;
  let t46 = t38 + t45;
  let t47 = t82 - t46;
  let t49 = t31 - t86;
  let arr97 = [];
  let arr98 = [];
  let arr99 = [];
  for (let hidden_i88 = 0; hidden_i88 < t69.length; hidden_i88++) {
    let hidden_el87 = t69[hidden_i88];
    let t90 = arr89[hidden_i88];
    let t51 = t49 * t90;
    arr97.push(t51);
    let t91 = hidden_el87["w2"];
    let t56 = t49 * t91;
    let t59 = t90 * t90;
    let t92 = 1.0;
    let t60 = t92 - t59;
    let t61 = t56 * t60;
    arr98.push(t61);
    let t93 = hidden_el87["win"];
    let arr100 = [];
    for (let win_i95 = 0; win_i95 < t93.length; win_i95++) {
      let win_el94 = t93[win_i95];
      let t96 = win_el94["x"];
      let t68 = t61 * t96;
      arr100.push(t68);
    }
    arr99.push(arr100);
  }
  let joint_result = { "output": t31, "loss": t47, "grad_b_out": t49, "grad_w2": arr97, "grad_b1": arr98, "grad_w1": arr99 };
  return joint_result;
}

