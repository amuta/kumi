const __kumiInputContract = {"regions":{"kind":"array","element":{"kind":"hash","fields":{"offices":{"kind":"array","element":{"kind":"hash","fields":{"teams":{"kind":"array","element":{"kind":"hash","fields":{"performance_score":{"kind":"float"},"employees":{"kind":"array","element":{"kind":"hash","fields":{"salary":{"kind":"float"},"rating":{"kind":"float"},"level":{"kind":"string"}}}}}}}}}}}}}};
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
export function _high_performer(input) {
  let t13 = input["regions"];
  let arr27 = [];
  for (let regions_i15 = 0; regions_i15 < t13.length; regions_i15++) {
    let regions_el14 = t13[regions_i15];
    let t16 = regions_el14["offices"];
    let arr28 = [];
    for (let offices_i18 = 0; offices_i18 < t16.length; offices_i18++) {
      let offices_el17 = t16[offices_i18];
      let t19 = offices_el17["teams"];
      let arr29 = [];
      for (let teams_i21 = 0; teams_i21 < t19.length; teams_i21++) {
        let teams_el20 = t19[teams_i21];
        let t22 = teams_el20["employees"];
        let arr30 = [];
        for (let employees_i24 = 0; employees_i24 < t22.length; employees_i24++) {
          let employees_el23 = t22[employees_i24];
          let t25 = employees_el23["rating"];
          let t26 = 4.5;
          let t12 = t25 >= t26;
          arr30.push(t12);
        }
        arr29.push(arr30);
      }
      arr28.push(arr29);
    }
    arr27.push(arr28);
  }
  return arr27;
}

export function _senior_level(input) {
  let t25 = input["regions"];
  let arr39 = [];
  for (let regions_i27 = 0; regions_i27 < t25.length; regions_i27++) {
    let regions_el26 = t25[regions_i27];
    let t28 = regions_el26["offices"];
    let arr40 = [];
    for (let offices_i30 = 0; offices_i30 < t28.length; offices_i30++) {
      let offices_el29 = t28[offices_i30];
      let t31 = offices_el29["teams"];
      let arr41 = [];
      for (let teams_i33 = 0; teams_i33 < t31.length; teams_i33++) {
        let teams_el32 = t31[teams_i33];
        let t34 = teams_el32["employees"];
        let arr42 = [];
        for (let employees_i36 = 0; employees_i36 < t34.length; employees_i36++) {
          let employees_el35 = t34[employees_i36];
          let t37 = employees_el35["level"];
          let t38 = "senior";
          let t24 = t37 === t38;
          arr42.push(t24);
        }
        arr41.push(arr42);
      }
      arr40.push(arr41);
    }
    arr39.push(arr40);
  }
  return arr39;
}

export function _top_team(input) {
  let t35 = input["regions"];
  let arr46 = [];
  for (let regions_i37 = 0; regions_i37 < t35.length; regions_i37++) {
    let regions_el36 = t35[regions_i37];
    let t38 = regions_el36["offices"];
    let arr47 = [];
    for (let offices_i40 = 0; offices_i40 < t38.length; offices_i40++) {
      let offices_el39 = t38[offices_i40];
      let t41 = offices_el39["teams"];
      let arr48 = [];
      for (let teams_i43 = 0; teams_i43 < t41.length; teams_i43++) {
        let teams_el42 = t41[teams_i43];
        let t44 = teams_el42["performance_score"];
        let t45 = 0.9;
        let t34 = t44 >= t45;
        arr48.push(t34);
      }
      arr47.push(arr48);
    }
    arr46.push(arr47);
  }
  return arr46;
}

export function _employee_bonus(input) {
  let t117 = input["regions"];
  let arr151 = [];
  for (let regions_i119 = 0; regions_i119 < t117.length; regions_i119++) {
    let regions_el118 = t117[regions_i119];
    let t120 = regions_el118["offices"];
    let arr138 = [];
    let arr143 = [];
    let arr152 = [];
    for (let offices_i122 = 0; offices_i122 < t120.length; offices_i122++) {
      let offices_el121 = t120[offices_i122];
      let t123 = offices_el121["teams"];
      let arr139 = [];
      let arr144 = [];
      let arr153 = [];
      for (let teams_i125 = 0; teams_i125 < t123.length; teams_i125++) {
        let teams_el124 = t123[teams_i125];
        let t126 = teams_el124["employees"];
        let arr140 = [];
        let arr145 = [];
        for (let employees_i128 = 0; employees_i128 < t126.length; employees_i128++) {
          let employees_el127 = t126[employees_i128];
          let t129 = employees_el127["rating"];
          let t130 = 4.5;
          let t94 = t129 >= t130;
          arr145.push(t94);
          let t131 = employees_el127["level"];
          let t132 = "senior";
          let t106 = t131 === t132;
          arr140.push(t106);
        }
        arr144.push(arr145);
        arr139.push(arr140);
        let t133 = teams_el124["performance_score"];
        let t134 = 0.9;
        let t116 = t133 >= t134;
        let arr154 = [];
        for (let employees_i136 = 0; employees_i136 < t126.length; employees_i136++) {
          let employees_el135 = t126[employees_i136];
          let t141 = arr140[employees_i136];
          let t39 = t141 && t116;
          let t146 = arr145[employees_i136];
          let t40 = t146 && t39;
          let t147 = employees_el135["salary"];
          let t148 = 0.3;
          let t52 = t147 * t148;
          let t56 = t146 && t116;
          let t149 = 0.2;
          let t68 = t147 * t149;
          let t150 = 0.05;
          let t80 = t147 * t150;
          let t81 = t56 ? t68 : t80;
          let t82 = t40 ? t52 : t81;
          arr154.push(t82);
        }
        arr153.push(arr154);
      }
      arr152.push(arr153);
      arr143.push(arr144);
      arr138.push(arr139);
    }
    arr151.push(arr152);
  }
  return arr151;
}

export function evaluate(input, { validate = false } = {}) {
  if (validate) { const violations = __kumiValidate(input); if (violations.length) throw new KumiInputError(violations); }
  let t78 = input["regions"];
  let arr112 = [];
  for (let regions_i80 = 0; regions_i80 < t78.length; regions_i80++) {
    let regions_el79 = t78[regions_i80];
    let t81 = regions_el79["offices"];
    let arr99 = [];
    let arr104 = [];
    let arr113 = [];
    for (let offices_i83 = 0; offices_i83 < t81.length; offices_i83++) {
      let offices_el82 = t81[offices_i83];
      let t84 = offices_el82["teams"];
      let arr100 = [];
      let arr105 = [];
      let arr114 = [];
      for (let teams_i86 = 0; teams_i86 < t84.length; teams_i86++) {
        let teams_el85 = t84[teams_i86];
        let t87 = teams_el85["employees"];
        let arr101 = [];
        let arr106 = [];
        for (let employees_i89 = 0; employees_i89 < t87.length; employees_i89++) {
          let employees_el88 = t87[employees_i89];
          let t90 = employees_el88["rating"];
          let t91 = 4.5;
          let t12 = t90 >= t91;
          arr106.push(t12);
          let t92 = employees_el88["level"];
          let t93 = "senior";
          let t24 = t92 === t93;
          arr101.push(t24);
        }
        arr105.push(arr106);
        arr100.push(arr101);
        let t94 = teams_el85["performance_score"];
        let t95 = 0.9;
        let t34 = t94 >= t95;
        let arr115 = [];
        for (let employees_i97 = 0; employees_i97 < t87.length; employees_i97++) {
          let employees_el96 = t87[employees_i97];
          let t102 = arr101[employees_i97];
          let t36 = t102 && t34;
          let t107 = arr106[employees_i97];
          let t37 = t107 && t36;
          let t108 = employees_el96["salary"];
          let t109 = 0.3;
          let t49 = t108 * t109;
          let t51 = t107 && t34;
          let t110 = 0.2;
          let t63 = t108 * t110;
          let t111 = 0.05;
          let t75 = t108 * t111;
          let t76 = t51 ? t63 : t75;
          let t77 = t37 ? t49 : t76;
          arr115.push(t77);
        }
        arr114.push(arr115);
      }
      arr113.push(arr114);
      arr104.push(arr105);
      arr99.push(arr100);
    }
    arr112.push(arr113);
  }
  let joint_result = { "employee_bonus": arr112 };
  return joint_result;
}

