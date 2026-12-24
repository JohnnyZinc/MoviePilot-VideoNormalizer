import { t as __exportAll } from "./rolldown-runtime-D3KUYPsf.js";
import { C as __mf_40, D as __mf_50, E as __mf_48, F as __mf_80, H as __mf_93, O as __mf_52, T as __mf_45, V as __mf_91, a as __mf_119, d as __mf_160, f as __mf_161, i as __mf_118, l as __mf_134, n as __mf_104, p as __mf_162, r as __mf_112, t as __mf_101, w as __mf_43, x as __mf_31 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-CjG80Rq7.js";
// node_modules/vuetify/lib/composables/toggleScope.mjs
function useToggleScope(source, fn) {
	let scope;
	function start() {
		scope = __mf_31();
		scope.run(() => fn.length ? fn(() => {
			scope?.stop();
			start();
		}) : fn());
	}
	__mf_161(source, (active) => {
		if (active && !scope) start();
		else if (!active) {
			scope?.stop();
			scope = void 0;
		}
	}, { immediate: true });
	__mf_40(() => {
		scope?.stop();
	});
}
// node_modules/vuetify/lib/util/globals.mjs
var IN_BROWSER = typeof window !== "undefined";
IN_BROWSER && "IntersectionObserver" in window;
var SUPPORTS_TOUCH = IN_BROWSER && ("ontouchstart" in window || window.navigator.maxTouchPoints > 0);
IN_BROWSER && "EyeDropper" in window;
// node_modules/vuetify/lib/util/helpers.mjs
function getNestedValue(obj, path, fallback) {
	const last = path.length - 1;
	if (last < 0) return obj === void 0 ? fallback : obj;
	for (let i = 0; i < last; i++) {
		if (obj == null) return fallback;
		obj = obj[path[i]];
	}
	if (obj == null) return fallback;
	return obj[path[last]] === void 0 ? fallback : obj[path[last]];
}
function getObjectValueByPath(obj, path, fallback) {
	if (obj == null || !path || typeof path !== "string") return fallback;
	if (obj[path] !== void 0) return obj[path];
	path = path.replace(/\[(\w+)\]/g, ".$1");
	path = path.replace(/^\./, "");
	return getNestedValue(obj, path.split("."), fallback);
}
function createRange(length) {
	let start = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : 0;
	return Array.from({ length }, (v, k) => start + k);
}
function isPlainObject(obj) {
	let proto;
	return obj !== null && typeof obj === "object" && ((proto = Object.getPrototypeOf(obj)) === Object.prototype || proto === null);
}
function refElement(obj) {
	if (obj && "$el" in obj) {
		const el = obj.$el;
		if (el?.nodeType === Node.TEXT_NODE) return el.nextElementSibling;
		return el;
	}
	return obj;
}
Object.freeze({
	enter: 13,
	tab: 9,
	delete: 46,
	esc: 27,
	space: 32,
	up: 38,
	down: 40,
	left: 37,
	right: 39,
	end: 35,
	home: 36,
	del: 46,
	backspace: 8,
	insert: 45,
	pageup: 33,
	pagedown: 34,
	shift: 16
});
Object.freeze({
	enter: "Enter",
	tab: "Tab",
	delete: "Delete",
	esc: "Escape",
	space: "Space",
	up: "ArrowUp",
	down: "ArrowDown",
	left: "ArrowLeft",
	right: "ArrowRight",
	end: "End",
	home: "Home",
	del: "Delete",
	backspace: "Backspace",
	insert: "Insert",
	pageup: "PageUp",
	pagedown: "PageDown",
	shift: "Shift"
});
function has(obj, key) {
	return key.every((k) => obj.hasOwnProperty(k));
}
function pick(obj, paths) {
	const found = {};
	const keys = new Set(Object.keys(obj));
	for (const path of paths) if (keys.has(path)) found[path] = obj[path];
	return found;
}
function clamp(value) {
	let min = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : 0;
	let max = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : 1;
	return Math.max(min, Math.min(max, value));
}
function padEnd(str, length) {
	return str + (arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : "0").repeat(Math.max(0, length - str.length));
}
function padStart(str, length) {
	return (arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : "0").repeat(Math.max(0, length - str.length)) + str;
}
function chunk(str) {
	let size = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : 1;
	const chunked = [];
	let index = 0;
	while (index < str.length) {
		chunked.push(str.substr(index, size));
		index += size;
	}
	return chunked;
}
function mergeDeep() {
	let source = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
	let target = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
	let arrayFn = arguments.length > 2 ? arguments[2] : void 0;
	const out = {};
	for (const key in source) out[key] = source[key];
	for (const key in target) {
		const sourceProperty = source[key];
		const targetProperty = target[key];
		if (isPlainObject(sourceProperty) && isPlainObject(targetProperty)) {
			out[key] = mergeDeep(sourceProperty, targetProperty, arrayFn);
			continue;
		}
		if (arrayFn && Array.isArray(sourceProperty) && Array.isArray(targetProperty)) {
			out[key] = arrayFn(sourceProperty, targetProperty);
			continue;
		}
		out[key] = targetProperty;
	}
	return out;
}
function toKebabCase() {
	let str = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : "";
	if (toKebabCase.cache.has(str)) return toKebabCase.cache.get(str);
	const kebab = str.replace(/[^a-z]/gi, "-").replace(/\B([A-Z])/g, "-$1").toLowerCase();
	toKebabCase.cache.set(str, kebab);
	return kebab;
}
toKebabCase.cache = /* @__PURE__ */ new Map();
// node_modules/vuetify/lib/util/color/APCA.mjs
/**
* WCAG 3.0 APCA perceptual contrast algorithm from https://github.com/Myndex/SAPC-APCA
* @licence https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
* @see https://www.w3.org/WAI/GL/task-forces/silver/wiki/Visual_Contrast_of_Text_Subgroup
*/
var mainTRC = 2.4;
var Rco = .2126729;
var Gco = .7151522;
var Bco = .072175;
var normBG = .55;
var normTXT = .58;
var revTXT = .57;
var revBG = .62;
var blkThrs = .03;
var blkClmp = 1.45;
var deltaYmin = 5e-4;
var scaleBoW = 1.25;
var scaleWoB = 1.25;
var loConThresh = .078;
var loConFactor = 12.82051282051282;
var loConOffset = .06;
var loClip = .001;
function APCAcontrast(text, background) {
	const Rtxt = (text.r / 255) ** mainTRC;
	const Gtxt = (text.g / 255) ** mainTRC;
	const Btxt = (text.b / 255) ** mainTRC;
	const Rbg = (background.r / 255) ** mainTRC;
	const Gbg = (background.g / 255) ** mainTRC;
	const Bbg = (background.b / 255) ** mainTRC;
	let Ytxt = Rtxt * Rco + Gtxt * Gco + Btxt * Bco;
	let Ybg = Rbg * Rco + Gbg * Gco + Bbg * Bco;
	if (Ytxt <= blkThrs) Ytxt += (blkThrs - Ytxt) ** blkClmp;
	if (Ybg <= blkThrs) Ybg += (blkThrs - Ybg) ** blkClmp;
	if (Math.abs(Ybg - Ytxt) < deltaYmin) return 0;
	let outputContrast;
	if (Ybg > Ytxt) {
		const SAPC = (Ybg ** normBG - Ytxt ** normTXT) * scaleBoW;
		outputContrast = SAPC < loClip ? 0 : SAPC < loConThresh ? SAPC - SAPC * loConFactor * loConOffset : SAPC - loConOffset;
	} else {
		const SAPC = (Ybg ** revBG - Ytxt ** revTXT) * scaleWoB;
		outputContrast = SAPC > -.001 ? 0 : SAPC > -.078 ? SAPC - SAPC * loConFactor * loConOffset : SAPC + loConOffset;
	}
	return outputContrast * 100;
}
// node_modules/vuetify/lib/util/console.mjs
function consoleWarn(message) {
	__mf_160(`Vuetify: ${message}`);
}
function consoleError(message) {
	__mf_160(`Vuetify error: ${message}`);
}
// node_modules/vuetify/lib/util/color/transformCIELAB.mjs
var delta = .20689655172413793;
var cielabForwardTransform = (t) => t > delta ** 3 ? Math.cbrt(t) : t / (3 * delta ** 2) + 4 / 29;
var cielabReverseTransform = (t) => t > delta ? t ** 3 : 3 * delta ** 2 * (t - 4 / 29);
function fromXYZ$1(xyz) {
	const transform = cielabForwardTransform;
	const transformedY = transform(xyz[1]);
	return [
		116 * transformedY - 16,
		500 * (transform(xyz[0] / .95047) - transformedY),
		200 * (transformedY - transform(xyz[2] / 1.08883))
	];
}
function toXYZ$1(lab) {
	const transform = cielabReverseTransform;
	const Ln = (lab[0] + 16) / 116;
	return [
		transform(Ln + lab[1] / 500) * .95047,
		transform(Ln),
		transform(Ln - lab[2] / 200) * 1.08883
	];
}
// node_modules/vuetify/lib/util/color/transformSRGB.mjs
var srgbForwardMatrix = [
	[
		3.2406,
		-1.5372,
		-.4986
	],
	[
		-.9689,
		1.8758,
		.0415
	],
	[
		.0557,
		-.204,
		1.057
	]
];
var srgbForwardTransform = (C) => C <= .0031308 ? C * 12.92 : 1.055 * C ** (1 / 2.4) - .055;
var srgbReverseMatrix = [
	[
		.4124,
		.3576,
		.1805
	],
	[
		.2126,
		.7152,
		.0722
	],
	[
		.0193,
		.1192,
		.9505
	]
];
var srgbReverseTransform = (C) => C <= .04045 ? C / 12.92 : ((C + .055) / 1.055) ** 2.4;
function fromXYZ(xyz) {
	const rgb = Array(3);
	const transform = srgbForwardTransform;
	const matrix = srgbForwardMatrix;
	for (let i = 0; i < 3; ++i) rgb[i] = Math.round(clamp(transform(matrix[i][0] * xyz[0] + matrix[i][1] * xyz[1] + matrix[i][2] * xyz[2])) * 255);
	return {
		r: rgb[0],
		g: rgb[1],
		b: rgb[2]
	};
}
function toXYZ(_ref) {
	let { r, g, b } = _ref;
	const xyz = [
		0,
		0,
		0
	];
	const transform = srgbReverseTransform;
	const matrix = srgbReverseMatrix;
	r = transform(r / 255);
	g = transform(g / 255);
	b = transform(b / 255);
	for (let i = 0; i < 3; ++i) xyz[i] = matrix[i][0] * r + matrix[i][1] * g + matrix[i][2] * b;
	return xyz;
}
// node_modules/vuetify/lib/util/colorUtils.mjs
var cssColorRe = /^(?<fn>(?:rgb|hsl)a?)\((?<values>.+)\)/;
var mappers = {
	rgb: (r, g, b, a) => ({
		r,
		g,
		b,
		a
	}),
	rgba: (r, g, b, a) => ({
		r,
		g,
		b,
		a
	}),
	hsl: (h, s, l, a) => HSLtoRGB({
		h,
		s,
		l,
		a
	}),
	hsla: (h, s, l, a) => HSLtoRGB({
		h,
		s,
		l,
		a
	}),
	hsv: (h, s, v, a) => HSVtoRGB({
		h,
		s,
		v,
		a
	}),
	hsva: (h, s, v, a) => HSVtoRGB({
		h,
		s,
		v,
		a
	})
};
function parseColor(color) {
	if (typeof color === "number") {
		if (isNaN(color) || color < 0 || color > 0xffffff) consoleWarn(`'${color}' is not a valid hex color`);
		return {
			r: (color & 0xff0000) >> 16,
			g: (color & 65280) >> 8,
			b: color & 255
		};
	} else if (typeof color === "string" && cssColorRe.test(color)) {
		const { groups } = color.match(cssColorRe);
		const { fn, values } = groups;
		const realValues = values.split(/,\s*/).map((v) => {
			if (v.endsWith("%") && [
				"hsl",
				"hsla",
				"hsv",
				"hsva"
			].includes(fn)) return parseFloat(v) / 100;
			else return parseFloat(v);
		});
		return mappers[fn](...realValues);
	} else if (typeof color === "string") {
		let hex = color.startsWith("#") ? color.slice(1) : color;
		if ([3, 4].includes(hex.length)) hex = hex.split("").map((char) => char + char).join("");
		else if (![6, 8].includes(hex.length)) consoleWarn(`'${color}' is not a valid hex(a) color`);
		const int = parseInt(hex, 16);
		if (isNaN(int) || int < 0 || int > 0xffffffff) consoleWarn(`'${color}' is not a valid hex(a) color`);
		return HexToRGB(hex);
	} else if (typeof color === "object") {
		if (has(color, [
			"r",
			"g",
			"b"
		])) return color;
		else if (has(color, [
			"h",
			"s",
			"l"
		])) return HSVtoRGB(HSLtoHSV(color));
		else if (has(color, [
			"h",
			"s",
			"v"
		])) return HSVtoRGB(color);
	}
	throw new TypeError(`Invalid color: ${color == null ? color : String(color) || color.constructor.name}\nExpected #hex, #hexa, rgb(), rgba(), hsl(), hsla(), object or number`);
}
/** Converts HSVA to RGBA. Based on formula from https://en.wikipedia.org/wiki/HSL_and_HSV */
function HSVtoRGB(hsva) {
	const { h, s, v, a } = hsva;
	const f = (n) => {
		const k = (n + h / 60) % 6;
		return v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
	};
	const rgb = [
		f(5),
		f(3),
		f(1)
	].map((v) => Math.round(v * 255));
	return {
		r: rgb[0],
		g: rgb[1],
		b: rgb[2],
		a
	};
}
function HSLtoRGB(hsla) {
	return HSVtoRGB(HSLtoHSV(hsla));
}
function HSLtoHSV(hsl) {
	const { h, s, l, a } = hsl;
	const v = l + s * Math.min(l, 1 - l);
	return {
		h,
		s: v === 0 ? 0 : 2 - 2 * l / v,
		v,
		a
	};
}
function toHex(v) {
	const h = Math.round(v).toString(16);
	return ("00".substr(0, 2 - h.length) + h).toUpperCase();
}
function RGBtoHex(_ref2) {
	let { r, g, b, a } = _ref2;
	return `#${[
		toHex(r),
		toHex(g),
		toHex(b),
		a !== void 0 ? toHex(Math.round(a * 255)) : ""
	].join("")}`;
}
function HexToRGB(hex) {
	hex = parseHex(hex);
	let [r, g, b, a] = chunk(hex, 2).map((c) => parseInt(c, 16));
	a = a === void 0 ? a : a / 255;
	return {
		r,
		g,
		b,
		a
	};
}
function parseHex(hex) {
	if (hex.startsWith("#")) hex = hex.slice(1);
	hex = hex.replace(/([^0-9a-f])/gi, "F");
	if (hex.length === 3 || hex.length === 4) hex = hex.split("").map((x) => x + x).join("");
	if (hex.length !== 6) hex = padEnd(padEnd(hex, 6), 8, "F");
	return hex;
}
function lighten(value, amount) {
	const lab = fromXYZ$1(toXYZ(value));
	lab[0] = lab[0] + amount * 10;
	return fromXYZ(toXYZ$1(lab));
}
function darken(value, amount) {
	const lab = fromXYZ$1(toXYZ(value));
	lab[0] = lab[0] - amount * 10;
	return fromXYZ(toXYZ$1(lab));
}
/**
* Calculate the relative luminance of a given color
* @see https://www.w3.org/TR/WCAG20/#relativeluminancedef
*/
function getLuma(color) {
	return toXYZ(parseColor(color))[1];
}
function getForeground(color) {
	const blackContrast = Math.abs(APCAcontrast(parseColor(0), parseColor(color)));
	return Math.abs(APCAcontrast(parseColor(0xffffff), parseColor(color))) > Math.min(blackContrast, 50) ? "#fff" : "#000";
}
// node_modules/vuetify/lib/util/propsFactory.mjs
/**
* Creates a factory function for props definitions.
* This is used to define props in a composable then override
* default values in an implementing component.
*
* @example Simplified signature
* (props: Props) => (defaults?: Record<keyof props, any>) => Props
*
* @example Usage
* const makeProps = propsFactory({
*   foo: String,
* })
*
* defineComponent({
*   props: {
*     ...makeProps({
*       foo: 'a',
*     }),
*   },
*   setup (props) {
*     // would be "string | undefined", now "string" because a default has been provided
*     props.foo
*   },
* }
*/
function propsFactory(props, source) {
	return (defaults) => {
		return Object.keys(props).reduce((obj, prop) => {
			const definition = typeof props[prop] === "object" && props[prop] != null && !Array.isArray(props[prop]) ? props[prop] : { type: props[prop] };
			if (defaults && prop in defaults) obj[prop] = {
				...definition,
				default: defaults[prop]
			};
			else obj[prop] = definition;
			if (source && !obj[prop].source) obj[prop].source = source;
			return obj;
		}, {});
	};
}
/**
* Like `Partial<T>` but doesn't care what the value is
*/
// node_modules/vuetify/lib/util/getCurrentInstance.mjs
function getCurrentInstance(name, message) {
	const vm = __mf_101();
	if (!vm) throw new Error(`[Vuetify] ${name} ${message || "must be called from inside a setup function"}`);
	return vm;
}
function getCurrentInstanceName() {
	const vm = getCurrentInstance(arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : "composables").type;
	return toKebabCase(vm?.aliasName || vm?.name);
}
var _uid = 0;
var _map = /* @__PURE__ */ new WeakMap();
function getUid() {
	const vm = getCurrentInstance("getUid");
	if (_map.has(vm)) return _map.get(vm);
	else {
		const uid = _uid++;
		_map.set(vm, uid);
		return uid;
	}
}
getUid.reset = () => {
	_uid = 0;
	_map = /* @__PURE__ */ new WeakMap();
};
// node_modules/vuetify/lib/util/injectSelf.mjs
function injectSelf(key) {
	const { provides } = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : getCurrentInstance("injectSelf");
	if (provides && key in provides) return provides[key];
}
// node_modules/vuetify/lib/composables/defaults.mjs
var DefaultsSymbol = Symbol.for("vuetify:defaults");
function createDefaults(options) {
	return __mf_45(options);
}
function injectDefaults() {
	const defaults = __mf_112(DefaultsSymbol);
	if (!defaults) throw new Error("[Vuetify] Could not find defaults instance");
	return defaults;
}
function propIsDefined(vnode, prop) {
	return typeof vnode.props?.[prop] !== "undefined" || typeof vnode.props?.[toKebabCase(prop)] !== "undefined";
}
function internalUseDefaults() {
	let props = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
	let name = arguments.length > 1 ? arguments[1] : void 0;
	let defaults = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : injectDefaults();
	const vm = getCurrentInstance("useDefaults");
	name = name ?? vm.type.name ?? vm.type.__name;
	if (!name) throw new Error("[Vuetify] Could not determine component name");
	const componentDefaults = __mf_80(() => defaults.value?.[props._as ?? name]);
	const _props = new Proxy(props, { get(target, prop) {
		const propValue = Reflect.get(target, prop);
		if (prop === "class" || prop === "style") return [componentDefaults.value?.[prop], propValue].filter((v) => v != null);
		else if (typeof prop === "string" && !propIsDefined(vm.vnode, prop)) return componentDefaults.value?.[prop] !== void 0 ? componentDefaults.value?.[prop] : defaults.value?.global?.[prop] !== void 0 ? defaults.value?.global?.[prop] : propValue;
		return propValue;
	} });
	const _subcomponentDefaults = __mf_48();
	__mf_162(() => {
		if (componentDefaults.value) {
			const subComponents = Object.entries(componentDefaults.value).filter((_ref) => {
				let [key] = _ref;
				return key.startsWith(key[0].toUpperCase());
			});
			_subcomponentDefaults.value = subComponents.length ? Object.fromEntries(subComponents) : void 0;
		} else _subcomponentDefaults.value = void 0;
	});
	function provideSubDefaults() {
		const injected = injectSelf(DefaultsSymbol, vm);
		__mf_134(DefaultsSymbol, __mf_80(() => {
			return _subcomponentDefaults.value ? mergeDeep(injected?.value ?? {}, _subcomponentDefaults.value) : injected?.value;
		}));
	}
	return {
		props: _props,
		provideSubDefaults
	};
}
function useDefaults() {
	const { props: _props, provideSubDefaults } = internalUseDefaults(arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {}, arguments.length > 1 ? arguments[1] : void 0);
	provideSubDefaults();
	return _props;
}
// node_modules/vuetify/lib/util/defineComponent.mjs
function defineComponent(options) {
	options._setup = options._setup ?? options.setup;
	if (!options.name) {
		consoleWarn("The component is missing an explicit name, unable to generate default prop value");
		return options;
	}
	if (options._setup) {
		options.props = propsFactory(options.props ?? {}, options.name)();
		const propKeys = Object.keys(options.props).filter((key) => key !== "class" && key !== "style");
		options.filterProps = function filterProps(props) {
			return pick(props, propKeys);
		};
		options.props._as = String;
		options.setup = function setup(props, ctx) {
			const defaults = injectDefaults();
			if (!defaults.value) return options._setup(props, ctx);
			const { props: _props, provideSubDefaults } = internalUseDefaults(props, props._as ?? options.name, defaults);
			const setupBindings = options._setup(_props, ctx);
			provideSubDefaults();
			return setupBindings;
		};
	}
	return options;
}
function genericComponent() {
	let exposeDefaults = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : true;
	return (options) => (exposeDefaults ? defineComponent : __mf_93)(options);
}
// node_modules/vuetify/lib/composables/proxiedModel.mjs
function useProxiedModel(props, prop, defaultValue) {
	let transformIn = arguments.length > 3 && arguments[3] !== void 0 ? arguments[3] : (v) => v;
	let transformOut = arguments.length > 4 && arguments[4] !== void 0 ? arguments[4] : (v) => v;
	const vm = getCurrentInstance("useProxiedModel");
	const internal = __mf_45(props[prop] !== void 0 ? props[prop] : defaultValue);
	const kebabProp = toKebabCase(prop);
	const isControlled = kebabProp !== prop ? __mf_80(() => {
		props[prop];
		return !!((vm.vnode.props?.hasOwnProperty(prop) || vm.vnode.props?.hasOwnProperty(kebabProp)) && (vm.vnode.props?.hasOwnProperty(`onUpdate:${prop}`) || vm.vnode.props?.hasOwnProperty(`onUpdate:${kebabProp}`)));
	}) : __mf_80(() => {
		props[prop];
		return !!(vm.vnode.props?.hasOwnProperty(prop) && vm.vnode.props?.hasOwnProperty(`onUpdate:${prop}`));
	});
	useToggleScope(() => !isControlled.value, () => {
		__mf_161(() => props[prop], (val) => {
			internal.value = val;
		});
	});
	const model = __mf_80({
		get() {
			const externalValue = props[prop];
			return transformIn(isControlled.value ? externalValue : internal.value);
		},
		set(internalValue) {
			const newValue = transformOut(internalValue);
			const value = __mf_50(isControlled.value ? props[prop] : internal.value);
			if (value === newValue || transformIn(value) === internalValue) return;
			internal.value = newValue;
			vm?.emit(`update:${prop}`, newValue);
		}
	});
	Object.defineProperty(model, "externalValue", { get: () => isControlled.value ? props[prop] : internal.value });
	return model;
}
// node_modules/vuetify/lib/locale/en.mjs
var en_default = {
	badge: "Badge",
	open: "Open",
	close: "Close",
	dismiss: "Dismiss",
	confirmEdit: {
		ok: "OK",
		cancel: "Cancel"
	},
	dataIterator: {
		noResultsText: "No matching records found",
		loadingText: "Loading items..."
	},
	dataTable: {
		itemsPerPageText: "Rows per page:",
		ariaLabel: {
			sortDescending: "Sorted descending.",
			sortAscending: "Sorted ascending.",
			sortNone: "Not sorted.",
			activateNone: "Activate to remove sorting.",
			activateDescending: "Activate to sort descending.",
			activateAscending: "Activate to sort ascending."
		},
		sortBy: "Sort by"
	},
	dataFooter: {
		itemsPerPageText: "Items per page:",
		itemsPerPageAll: "All",
		nextPage: "Next page",
		prevPage: "Previous page",
		firstPage: "First page",
		lastPage: "Last page",
		pageText: "{0}-{1} of {2}"
	},
	dateRangeInput: { divider: "to" },
	datePicker: {
		itemsSelected: "{0} selected",
		range: {
			title: "Select dates",
			header: "Enter dates"
		},
		title: "Select date",
		header: "Enter date",
		input: { placeholder: "Enter date" }
	},
	noDataText: "No data available",
	carousel: {
		prev: "Previous visual",
		next: "Next visual",
		ariaLabel: { delimiter: "Carousel slide {0} of {1}" }
	},
	calendar: {
		moreEvents: "{0} more",
		today: "Today"
	},
	input: {
		clear: "Clear {0}",
		prependAction: "{0} prepended action",
		appendAction: "{0} appended action",
		otp: "Please enter OTP character {0}"
	},
	fileInput: {
		counter: "{0} files",
		counterSize: "{0} files ({1} in total)"
	},
	timePicker: {
		am: "AM",
		pm: "PM",
		title: "Select Time"
	},
	pagination: { ariaLabel: {
		root: "Pagination Navigation",
		next: "Next page",
		previous: "Previous page",
		page: "Go to page {0}",
		currentPage: "Page {0}, Current page",
		first: "First page",
		last: "Last page"
	} },
	stepper: {
		next: "Next",
		prev: "Previous"
	},
	rating: { ariaLabel: { item: "Rating {0} of {1}" } },
	loading: "Loading...",
	infiniteScroll: {
		loadMore: "Load more",
		empty: "No more"
	}
};
// node_modules/vuetify/lib/locale/adapters/vuetify.mjs
var LANG_PREFIX = "$vuetify.";
var replace = (str, params) => {
	return str.replace(/\{(\d+)\}/g, (match, index) => {
		return String(params[+index]);
	});
};
var createTranslateFunction = (current, fallback, messages) => {
	return function(key) {
		for (var _len = arguments.length, params = new Array(_len > 1 ? _len - 1 : 0), _key = 1; _key < _len; _key++) params[_key - 1] = arguments[_key];
		if (!key.startsWith(LANG_PREFIX)) return replace(key, params);
		const shortKey = key.replace(LANG_PREFIX, "");
		const currentLocale = current.value && messages.value[current.value];
		const fallbackLocale = fallback.value && messages.value[fallback.value];
		let str = getObjectValueByPath(currentLocale, shortKey, null);
		if (!str) {
			consoleWarn(`Translation key "${key}" not found in "${current.value}", trying fallback locale`);
			str = getObjectValueByPath(fallbackLocale, shortKey, null);
		}
		if (!str) {
			consoleError(`Translation key "${key}" not found in fallback`);
			str = key;
		}
		if (typeof str !== "string") {
			consoleError(`Translation key "${key}" has a non-string value`);
			str = key;
		}
		return replace(str, params);
	};
};
function createNumberFunction(current, fallback) {
	return (value, options) => {
		return new Intl.NumberFormat([current.value, fallback.value], options).format(value);
	};
}
function useProvided(props, prop, provided) {
	const internal = useProxiedModel(props, prop, props[prop] ?? provided.value);
	internal.value = props[prop] ?? provided.value;
	__mf_161(provided, (v) => {
		if (props[prop] == null) internal.value = provided.value;
	});
	return internal;
}
function createProvideFunction(state) {
	return (props) => {
		const current = useProvided(props, "locale", state.current);
		const fallback = useProvided(props, "fallback", state.fallback);
		const messages = useProvided(props, "messages", state.messages);
		return {
			name: "vuetify",
			current,
			fallback,
			messages,
			t: createTranslateFunction(current, fallback, messages),
			n: createNumberFunction(current, fallback),
			provide: createProvideFunction({
				current,
				fallback,
				messages
			})
		};
	};
}
function createVuetifyAdapter(options) {
	const current = __mf_48(options?.locale ?? "en");
	const fallback = __mf_48(options?.fallback ?? "en");
	const messages = __mf_45({
		en: en_default,
		...options?.messages
	});
	return {
		name: "vuetify",
		current,
		fallback,
		messages,
		t: createTranslateFunction(current, fallback, messages),
		n: createNumberFunction(current, fallback),
		provide: createProvideFunction({
			current,
			fallback,
			messages
		})
	};
}
// node_modules/vuetify/lib/composables/locale.mjs
var LocaleSymbol = Symbol.for("vuetify:locale");
function isLocaleInstance(obj) {
	return obj.name != null;
}
function createLocale(options) {
	const i18n = options?.adapter && isLocaleInstance(options?.adapter) ? options?.adapter : createVuetifyAdapter(options);
	const rtl = createRtl(i18n, options);
	return {
		...i18n,
		...rtl
	};
}
function useLocale() {
	const locale = __mf_112(LocaleSymbol);
	if (!locale) throw new Error("[Vuetify] Could not find injected locale instance");
	return locale;
}
function genDefaults$3() {
	return {
		af: false,
		ar: true,
		bg: false,
		ca: false,
		ckb: false,
		cs: false,
		de: false,
		el: false,
		en: false,
		es: false,
		et: false,
		fa: true,
		fi: false,
		fr: false,
		hr: false,
		hu: false,
		he: true,
		id: false,
		it: false,
		ja: false,
		km: false,
		ko: false,
		lv: false,
		lt: false,
		nl: false,
		no: false,
		pl: false,
		pt: false,
		ro: false,
		ru: false,
		sk: false,
		sl: false,
		srCyrl: false,
		srLatn: false,
		sv: false,
		th: false,
		tr: false,
		az: false,
		uk: false,
		vi: false,
		zhHans: false,
		zhHant: false
	};
}
function createRtl(i18n, options) {
	const rtl = __mf_45(options?.rtl ?? genDefaults$3());
	const isRtl = __mf_80(() => rtl.value[i18n.current.value] ?? false);
	return {
		isRtl,
		rtl,
		rtlClasses: __mf_80(() => `v-locale--is-${isRtl.value ? "rtl" : "ltr"}`)
	};
}
function useRtl() {
	const locale = __mf_112(LocaleSymbol);
	if (!locale) throw new Error("[Vuetify] Could not find injected rtl instance");
	return {
		isRtl: locale.isRtl,
		rtlClasses: locale.rtlClasses
	};
}
// node_modules/vuetify/lib/composables/date/adapters/vuetify.mjs
var firstDay = {
	"001": 1,
	AD: 1,
	AE: 6,
	AF: 6,
	AG: 0,
	AI: 1,
	AL: 1,
	AM: 1,
	AN: 1,
	AR: 1,
	AS: 0,
	AT: 1,
	AU: 1,
	AX: 1,
	AZ: 1,
	BA: 1,
	BD: 0,
	BE: 1,
	BG: 1,
	BH: 6,
	BM: 1,
	BN: 1,
	BR: 0,
	BS: 0,
	BT: 0,
	BW: 0,
	BY: 1,
	BZ: 0,
	CA: 0,
	CH: 1,
	CL: 1,
	CM: 1,
	CN: 1,
	CO: 0,
	CR: 1,
	CY: 1,
	CZ: 1,
	DE: 1,
	DJ: 6,
	DK: 1,
	DM: 0,
	DO: 0,
	DZ: 6,
	EC: 1,
	EE: 1,
	EG: 6,
	ES: 1,
	ET: 0,
	FI: 1,
	FJ: 1,
	FO: 1,
	FR: 1,
	GB: 1,
	"GB-alt-variant": 0,
	GE: 1,
	GF: 1,
	GP: 1,
	GR: 1,
	GT: 0,
	GU: 0,
	HK: 0,
	HN: 0,
	HR: 1,
	HU: 1,
	ID: 0,
	IE: 1,
	IL: 0,
	IN: 0,
	IQ: 6,
	IR: 6,
	IS: 1,
	IT: 1,
	JM: 0,
	JO: 6,
	JP: 0,
	KE: 0,
	KG: 1,
	KH: 0,
	KR: 0,
	KW: 6,
	KZ: 1,
	LA: 0,
	LB: 1,
	LI: 1,
	LK: 1,
	LT: 1,
	LU: 1,
	LV: 1,
	LY: 6,
	MC: 1,
	MD: 1,
	ME: 1,
	MH: 0,
	MK: 1,
	MM: 0,
	MN: 1,
	MO: 0,
	MQ: 1,
	MT: 0,
	MV: 5,
	MX: 0,
	MY: 1,
	MZ: 0,
	NI: 0,
	NL: 1,
	NO: 1,
	NP: 0,
	NZ: 1,
	OM: 6,
	PA: 0,
	PE: 0,
	PH: 0,
	PK: 0,
	PL: 1,
	PR: 0,
	PT: 0,
	PY: 0,
	QA: 6,
	RE: 1,
	RO: 1,
	RS: 1,
	RU: 1,
	SA: 0,
	SD: 6,
	SE: 1,
	SG: 0,
	SI: 1,
	SK: 1,
	SM: 1,
	SV: 0,
	SY: 6,
	TH: 0,
	TJ: 1,
	TM: 1,
	TR: 1,
	TT: 0,
	TW: 0,
	UA: 1,
	UM: 0,
	US: 0,
	UY: 1,
	UZ: 1,
	VA: 1,
	VE: 0,
	VI: 0,
	VN: 1,
	WS: 0,
	XK: 1,
	YE: 0,
	ZA: 0,
	ZW: 0
};
function getWeekArray(date, locale, firstDayOfWeek) {
	const weeks = [];
	let currentWeek = [];
	const firstDayOfMonth = startOfMonth(date);
	const lastDayOfMonth = endOfMonth(date);
	const first = firstDayOfWeek ?? firstDay[locale.slice(-2).toUpperCase()] ?? 0;
	const firstDayWeekIndex = (firstDayOfMonth.getDay() - first + 7) % 7;
	const lastDayWeekIndex = (lastDayOfMonth.getDay() - first + 7) % 7;
	for (let i = 0; i < firstDayWeekIndex; i++) {
		const adjacentDay = new Date(firstDayOfMonth);
		adjacentDay.setDate(adjacentDay.getDate() - (firstDayWeekIndex - i));
		currentWeek.push(adjacentDay);
	}
	for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
		const day = new Date(date.getFullYear(), date.getMonth(), i);
		currentWeek.push(day);
		if (currentWeek.length === 7) {
			weeks.push(currentWeek);
			currentWeek = [];
		}
	}
	for (let i = 1; i < 7 - lastDayWeekIndex; i++) {
		const adjacentDay = new Date(lastDayOfMonth);
		adjacentDay.setDate(adjacentDay.getDate() + i);
		currentWeek.push(adjacentDay);
	}
	if (currentWeek.length > 0) weeks.push(currentWeek);
	return weeks;
}
function startOfWeek(date, locale, firstDayOfWeek) {
	const day = firstDayOfWeek ?? firstDay[locale.slice(-2).toUpperCase()] ?? 0;
	const d = new Date(date);
	while (d.getDay() !== day) d.setDate(d.getDate() - 1);
	return d;
}
function endOfWeek(date, locale) {
	const d = new Date(date);
	const lastDay = ((firstDay[locale.slice(-2).toUpperCase()] ?? 0) + 6) % 7;
	while (d.getDay() !== lastDay) d.setDate(d.getDate() + 1);
	return d;
}
function startOfMonth(date) {
	return new Date(date.getFullYear(), date.getMonth(), 1);
}
function endOfMonth(date) {
	return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}
function parseLocalDate(value) {
	const parts = value.split("-").map(Number);
	return new Date(parts[0], parts[1] - 1, parts[2]);
}
var _YYYMMDD = /^([12]\d{3}-([1-9]|0[1-9]|1[0-2])-([1-9]|0[1-9]|[12]\d|3[01]))$/;
function date(value) {
	if (value == null) return /* @__PURE__ */ new Date();
	if (value instanceof Date) return value;
	if (typeof value === "string") {
		let parsed;
		if (_YYYMMDD.test(value)) return parseLocalDate(value);
		else parsed = Date.parse(value);
		if (!isNaN(parsed)) return new Date(parsed);
	}
	return null;
}
var sundayJanuarySecond2000 = new Date(2e3, 0, 2);
function getWeekdays(locale, firstDayOfWeek) {
	const daysFromSunday = firstDayOfWeek ?? firstDay[locale.slice(-2).toUpperCase()] ?? 0;
	return createRange(7).map((i) => {
		const weekday = new Date(sundayJanuarySecond2000);
		weekday.setDate(sundayJanuarySecond2000.getDate() + daysFromSunday + i);
		return new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(weekday);
	});
}
function format(value, formatString, locale, formats) {
	const newDate = date(value) ?? /* @__PURE__ */ new Date();
	const customFormat = formats?.[formatString];
	if (typeof customFormat === "function") return customFormat(newDate, formatString, locale);
	let options = {};
	switch (formatString) {
		case "fullDate":
			options = {
				year: "numeric",
				month: "long",
				day: "numeric"
			};
			break;
		case "fullDateWithWeekday":
			options = {
				weekday: "long",
				year: "numeric",
				month: "long",
				day: "numeric"
			};
			break;
		case "normalDate": return `${newDate.getDate()} ${new Intl.DateTimeFormat(locale, { month: "long" }).format(newDate)}`;
		case "normalDateWithWeekday":
			options = {
				weekday: "short",
				day: "numeric",
				month: "short"
			};
			break;
		case "shortDate":
			options = {
				month: "short",
				day: "numeric"
			};
			break;
		case "year":
			options = { year: "numeric" };
			break;
		case "month":
			options = { month: "long" };
			break;
		case "monthShort":
			options = { month: "short" };
			break;
		case "monthAndYear":
			options = {
				month: "long",
				year: "numeric"
			};
			break;
		case "monthAndDate":
			options = {
				month: "long",
				day: "numeric"
			};
			break;
		case "weekday":
			options = { weekday: "long" };
			break;
		case "weekdayShort":
			options = { weekday: "short" };
			break;
		case "dayOfMonth": return new Intl.NumberFormat(locale).format(newDate.getDate());
		case "hours12h":
			options = {
				hour: "numeric",
				hour12: true
			};
			break;
		case "hours24h":
			options = {
				hour: "numeric",
				hour12: false
			};
			break;
		case "minutes":
			options = { minute: "numeric" };
			break;
		case "seconds":
			options = { second: "numeric" };
			break;
		case "fullTime":
			options = {
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: true
			};
			break;
		case "fullTime12h":
			options = {
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: true
			};
			break;
		case "fullTime24h":
			options = {
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: false
			};
			break;
		case "fullDateTime":
			options = {
				year: "numeric",
				month: "long",
				day: "numeric",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: true
			};
			break;
		case "fullDateTime12h":
			options = {
				year: "numeric",
				month: "long",
				day: "numeric",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: true
			};
			break;
		case "fullDateTime24h":
			options = {
				year: "numeric",
				month: "long",
				day: "numeric",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: false
			};
			break;
		case "keyboardDate":
			options = {
				year: "numeric",
				month: "2-digit",
				day: "2-digit"
			};
			break;
		case "keyboardDateTime":
			options = {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: false
			};
			break;
		case "keyboardDateTime12h":
			options = {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: true
			};
			break;
		case "keyboardDateTime24h":
			options = {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "numeric",
				minute: "numeric",
				second: "numeric",
				hour12: false
			};
			break;
		default: options = customFormat ?? {
			timeZone: "UTC",
			timeZoneName: "short"
		};
	}
	return new Intl.DateTimeFormat(locale, options).format(newDate);
}
function toISO(adapter, value) {
	const date = adapter.toJsDate(value);
	return `${date.getFullYear()}-${padStart(String(date.getMonth() + 1), 2, "0")}-${padStart(String(date.getDate()), 2, "0")}`;
}
function parseISO(value) {
	const [year, month, day] = value.split("-").map(Number);
	return new Date(year, month - 1, day);
}
function addMinutes(date, amount) {
	const d = new Date(date);
	d.setMinutes(d.getMinutes() + amount);
	return d;
}
function addHours(date, amount) {
	const d = new Date(date);
	d.setHours(d.getHours() + amount);
	return d;
}
function addDays(date, amount) {
	const d = new Date(date);
	d.setDate(d.getDate() + amount);
	return d;
}
function addWeeks(date, amount) {
	const d = new Date(date);
	d.setDate(d.getDate() + amount * 7);
	return d;
}
function addMonths(date, amount) {
	const d = new Date(date);
	d.setDate(1);
	d.setMonth(d.getMonth() + amount);
	return d;
}
function getYear(date) {
	return date.getFullYear();
}
function getMonth(date) {
	return date.getMonth();
}
function getDate(date) {
	return date.getDate();
}
function getNextMonth(date) {
	return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}
function getPreviousMonth(date) {
	return new Date(date.getFullYear(), date.getMonth() - 1, 1);
}
function getHours(date) {
	return date.getHours();
}
function getMinutes(date) {
	return date.getMinutes();
}
function startOfYear(date) {
	return new Date(date.getFullYear(), 0, 1);
}
function endOfYear(date) {
	return new Date(date.getFullYear(), 11, 31);
}
function isWithinRange(date, range) {
	return isAfter(date, range[0]) && isBefore(date, range[1]);
}
function isValid(date) {
	const d = new Date(date);
	return d instanceof Date && !isNaN(d.getTime());
}
function isAfter(date, comparing) {
	return date.getTime() > comparing.getTime();
}
function isAfterDay(date, comparing) {
	return isAfter(startOfDay(date), startOfDay(comparing));
}
function isBefore(date, comparing) {
	return date.getTime() < comparing.getTime();
}
function isEqual(date, comparing) {
	return date.getTime() === comparing.getTime();
}
function isSameDay(date, comparing) {
	return date.getDate() === comparing.getDate() && date.getMonth() === comparing.getMonth() && date.getFullYear() === comparing.getFullYear();
}
function isSameMonth(date, comparing) {
	return date.getMonth() === comparing.getMonth() && date.getFullYear() === comparing.getFullYear();
}
function isSameYear(date, comparing) {
	return date.getFullYear() === comparing.getFullYear();
}
function getDiff(date, comparing, unit) {
	const d = new Date(date);
	const c = new Date(comparing);
	switch (unit) {
		case "years": return d.getFullYear() - c.getFullYear();
		case "quarters": return Math.floor((d.getMonth() - c.getMonth() + (d.getFullYear() - c.getFullYear()) * 12) / 4);
		case "months": return d.getMonth() - c.getMonth() + (d.getFullYear() - c.getFullYear()) * 12;
		case "weeks": return Math.floor((d.getTime() - c.getTime()) / 6048e5);
		case "days": return Math.floor((d.getTime() - c.getTime()) / 864e5);
		case "hours": return Math.floor((d.getTime() - c.getTime()) / 36e5);
		case "minutes": return Math.floor((d.getTime() - c.getTime()) / 6e4);
		case "seconds": return Math.floor((d.getTime() - c.getTime()) / 1e3);
		default: return d.getTime() - c.getTime();
	}
}
function setHours(date, count) {
	const d = new Date(date);
	d.setHours(count);
	return d;
}
function setMinutes(date, count) {
	const d = new Date(date);
	d.setMinutes(count);
	return d;
}
function setMonth(date, count) {
	const d = new Date(date);
	d.setMonth(count);
	return d;
}
function setDate(date, day) {
	const d = new Date(date);
	d.setDate(day);
	return d;
}
function setYear(date, year) {
	const d = new Date(date);
	d.setFullYear(year);
	return d;
}
function startOfDay(date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}
function endOfDay(date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}
var VuetifyDateAdapter = class {
	constructor(options) {
		this.locale = options.locale;
		this.formats = options.formats;
	}
	date(value) {
		return date(value);
	}
	toJsDate(date) {
		return date;
	}
	toISO(date) {
		return toISO(this, date);
	}
	parseISO(date) {
		return parseISO(date);
	}
	addMinutes(date, amount) {
		return addMinutes(date, amount);
	}
	addHours(date, amount) {
		return addHours(date, amount);
	}
	addDays(date, amount) {
		return addDays(date, amount);
	}
	addWeeks(date, amount) {
		return addWeeks(date, amount);
	}
	addMonths(date, amount) {
		return addMonths(date, amount);
	}
	getWeekArray(date, firstDayOfWeek) {
		return getWeekArray(date, this.locale, firstDayOfWeek ? Number(firstDayOfWeek) : void 0);
	}
	startOfWeek(date, firstDayOfWeek) {
		return startOfWeek(date, this.locale, firstDayOfWeek ? Number(firstDayOfWeek) : void 0);
	}
	endOfWeek(date) {
		return endOfWeek(date, this.locale);
	}
	startOfMonth(date) {
		return startOfMonth(date);
	}
	endOfMonth(date) {
		return endOfMonth(date);
	}
	format(date, formatString) {
		return format(date, formatString, this.locale, this.formats);
	}
	isEqual(date, comparing) {
		return isEqual(date, comparing);
	}
	isValid(date) {
		return isValid(date);
	}
	isWithinRange(date, range) {
		return isWithinRange(date, range);
	}
	isAfter(date, comparing) {
		return isAfter(date, comparing);
	}
	isAfterDay(date, comparing) {
		return isAfterDay(date, comparing);
	}
	isBefore(date, comparing) {
		return !isAfter(date, comparing) && !isEqual(date, comparing);
	}
	isSameDay(date, comparing) {
		return isSameDay(date, comparing);
	}
	isSameMonth(date, comparing) {
		return isSameMonth(date, comparing);
	}
	isSameYear(date, comparing) {
		return isSameYear(date, comparing);
	}
	setMinutes(date, count) {
		return setMinutes(date, count);
	}
	setHours(date, count) {
		return setHours(date, count);
	}
	setMonth(date, count) {
		return setMonth(date, count);
	}
	setDate(date, day) {
		return setDate(date, day);
	}
	setYear(date, year) {
		return setYear(date, year);
	}
	getDiff(date, comparing, unit) {
		return getDiff(date, comparing, unit);
	}
	getWeekdays(firstDayOfWeek) {
		return getWeekdays(this.locale, firstDayOfWeek ? Number(firstDayOfWeek) : void 0);
	}
	getYear(date) {
		return getYear(date);
	}
	getMonth(date) {
		return getMonth(date);
	}
	getDate(date) {
		return getDate(date);
	}
	getNextMonth(date) {
		return getNextMonth(date);
	}
	getPreviousMonth(date) {
		return getPreviousMonth(date);
	}
	getHours(date) {
		return getHours(date);
	}
	getMinutes(date) {
		return getMinutes(date);
	}
	startOfDay(date) {
		return startOfDay(date);
	}
	endOfDay(date) {
		return endOfDay(date);
	}
	startOfYear(date) {
		return startOfYear(date);
	}
	endOfYear(date) {
		return endOfYear(date);
	}
};
// node_modules/vuetify/lib/composables/date/date.mjs
var DateOptionsSymbol = Symbol.for("vuetify:date-options");
var DateAdapterSymbol = Symbol.for("vuetify:date-adapter");
function createDate(options, locale) {
	const _options = mergeDeep({
		adapter: VuetifyDateAdapter,
		locale: {
			af: "af-ZA",
			bg: "bg-BG",
			ca: "ca-ES",
			ckb: "",
			cs: "cs-CZ",
			de: "de-DE",
			el: "el-GR",
			en: "en-US",
			et: "et-EE",
			fa: "fa-IR",
			fi: "fi-FI",
			hr: "hr-HR",
			hu: "hu-HU",
			he: "he-IL",
			id: "id-ID",
			it: "it-IT",
			ja: "ja-JP",
			ko: "ko-KR",
			lv: "lv-LV",
			lt: "lt-LT",
			nl: "nl-NL",
			no: "no-NO",
			pl: "pl-PL",
			pt: "pt-PT",
			ro: "ro-RO",
			ru: "ru-RU",
			sk: "sk-SK",
			sl: "sl-SI",
			srCyrl: "sr-SP",
			srLatn: "sr-SP",
			sv: "sv-SE",
			th: "th-TH",
			tr: "tr-TR",
			az: "az-AZ",
			uk: "uk-UA",
			vi: "vi-VN",
			zhHans: "zh-CN",
			zhHant: "zh-TW"
		}
	}, options);
	return {
		options: _options,
		instance: createInstance(_options, locale)
	};
}
function createInstance(options, locale) {
	const instance = __mf_43(typeof options.adapter === "function" ? new options.adapter({
		locale: options.locale[locale.current.value] ?? locale.current.value,
		formats: options.formats
	}) : options.adapter);
	__mf_161(locale.current, (value) => {
		instance.locale = options.locale[value] ?? value ?? instance.locale;
	});
	return instance;
}
function useDate() {
	const options = __mf_112(DateOptionsSymbol);
	if (!options) throw new Error("[Vuetify] Could not find injected date options");
	return createInstance(options, useLocale());
}
// node_modules/vuetify/lib/composables/display.mjs
var DisplaySymbol = Symbol.for("vuetify:display");
var defaultDisplayOptions = {
	mobileBreakpoint: "lg",
	thresholds: {
		xs: 0,
		sm: 600,
		md: 960,
		lg: 1280,
		xl: 1920,
		xxl: 2560
	}
};
var parseDisplayOptions = function() {
	return mergeDeep(defaultDisplayOptions, arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : defaultDisplayOptions);
};
function getClientWidth(ssr) {
	return IN_BROWSER && !ssr ? window.innerWidth : typeof ssr === "object" && ssr.clientWidth || 0;
}
function getClientHeight(ssr) {
	return IN_BROWSER && !ssr ? window.innerHeight : typeof ssr === "object" && ssr.clientHeight || 0;
}
function getPlatform(ssr) {
	const userAgent = IN_BROWSER && !ssr ? window.navigator.userAgent : "ssr";
	function match(regexp) {
		return Boolean(userAgent.match(regexp));
	}
	return {
		android: match(/android/i),
		ios: match(/iphone|ipad|ipod/i),
		cordova: match(/cordova/i),
		electron: match(/electron/i),
		chrome: match(/chrome/i),
		edge: match(/edge/i),
		firefox: match(/firefox/i),
		opera: match(/opera/i),
		win: match(/win/i),
		mac: match(/mac/i),
		linux: match(/linux/i),
		touch: SUPPORTS_TOUCH,
		ssr: userAgent === "ssr"
	};
}
function createDisplay(options, ssr) {
	const { thresholds, mobileBreakpoint } = parseDisplayOptions(options);
	const height = __mf_48(getClientHeight(ssr));
	const platform = __mf_48(getPlatform(ssr));
	const state = __mf_43({});
	const width = __mf_48(getClientWidth(ssr));
	function updateSize() {
		height.value = getClientHeight();
		width.value = getClientWidth();
	}
	function update() {
		updateSize();
		platform.value = getPlatform();
	}
	__mf_162(() => {
		const xs = width.value < thresholds.sm;
		const sm = width.value < thresholds.md && !xs;
		const md = width.value < thresholds.lg && !(sm || xs);
		const lg = width.value < thresholds.xl && !(md || sm || xs);
		const xl = width.value < thresholds.xxl && !(lg || md || sm || xs);
		const xxl = width.value >= thresholds.xxl;
		const name = xs ? "xs" : sm ? "sm" : md ? "md" : lg ? "lg" : xl ? "xl" : "xxl";
		const breakpointValue = typeof mobileBreakpoint === "number" ? mobileBreakpoint : thresholds[mobileBreakpoint];
		const mobile = width.value < breakpointValue;
		state.xs = xs;
		state.sm = sm;
		state.md = md;
		state.lg = lg;
		state.xl = xl;
		state.xxl = xxl;
		state.smAndUp = !xs;
		state.mdAndUp = !(xs || sm);
		state.lgAndUp = !(xs || sm || md);
		state.xlAndUp = !(xs || sm || md || lg);
		state.smAndDown = !(md || lg || xl || xxl);
		state.mdAndDown = !(lg || xl || xxl);
		state.lgAndDown = !(xl || xxl);
		state.xlAndDown = !xxl;
		state.name = name;
		state.height = height.value;
		state.width = width.value;
		state.mobile = mobile;
		state.mobileBreakpoint = mobileBreakpoint;
		state.platform = platform.value;
		state.thresholds = thresholds;
	});
	if (IN_BROWSER) window.addEventListener("resize", updateSize, { passive: true });
	return {
		...__mf_52(state),
		update,
		ssr: !!ssr
	};
}
function useDisplay() {
	let props = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
	let name = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : getCurrentInstanceName();
	const display = __mf_112(DisplaySymbol);
	if (!display) throw new Error("Could not find Vuetify display injection");
	const mobile = __mf_80(() => {
		if (props.mobile != null) return props.mobile;
		if (!props.mobileBreakpoint) return display.mobile.value;
		const breakpointValue = typeof props.mobileBreakpoint === "number" ? props.mobileBreakpoint : display.thresholds.value[props.mobileBreakpoint];
		return display.width.value < breakpointValue;
	});
	const displayClasses = __mf_80(() => {
		if (!name) return {};
		return { [`${name}--mobile`]: mobile.value };
	});
	return {
		...display,
		displayClasses,
		mobile
	};
}
// node_modules/vuetify/lib/composables/goto.mjs
var GoToSymbol = Symbol.for("vuetify:goto");
function genDefaults$2() {
	return {
		container: void 0,
		duration: 300,
		layout: false,
		offset: 0,
		easing: "easeInOutCubic",
		patterns: {
			linear: (t) => t,
			easeInQuad: (t) => t ** 2,
			easeOutQuad: (t) => t * (2 - t),
			easeInOutQuad: (t) => t < .5 ? 2 * t ** 2 : -1 + (4 - 2 * t) * t,
			easeInCubic: (t) => t ** 3,
			easeOutCubic: (t) => --t ** 3 + 1,
			easeInOutCubic: (t) => t < .5 ? 4 * t ** 3 : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
			easeInQuart: (t) => t ** 4,
			easeOutQuart: (t) => 1 - --t ** 4,
			easeInOutQuart: (t) => t < .5 ? 8 * t ** 4 : 1 - 8 * --t ** 4,
			easeInQuint: (t) => t ** 5,
			easeOutQuint: (t) => 1 + --t ** 5,
			easeInOutQuint: (t) => t < .5 ? 16 * t ** 5 : 1 + 16 * --t ** 5
		}
	};
}
function getContainer(el) {
	return getTarget(el) ?? (document.scrollingElement || document.body);
}
function getTarget(el) {
	return typeof el === "string" ? document.querySelector(el) : refElement(el);
}
function getOffset(target, horizontal, rtl) {
	if (typeof target === "number") return horizontal && rtl ? -target : target;
	let el = getTarget(target);
	let totalOffset = 0;
	while (el) {
		totalOffset += horizontal ? el.offsetLeft : el.offsetTop;
		el = el.offsetParent;
	}
	return totalOffset;
}
function createGoTo(options, locale) {
	return {
		rtl: locale.isRtl,
		options: mergeDeep(genDefaults$2(), options)
	};
}
async function scrollTo(_target, _options, horizontal, goTo) {
	const property = horizontal ? "scrollLeft" : "scrollTop";
	const options = mergeDeep(goTo?.options ?? genDefaults$2(), _options);
	const rtl = goTo?.rtl.value;
	const target = (typeof _target === "number" ? _target : getTarget(_target)) ?? 0;
	const container = options.container === "parent" && target instanceof HTMLElement ? target.parentElement : getContainer(options.container);
	const ease = typeof options.easing === "function" ? options.easing : options.patterns[options.easing];
	if (!ease) throw new TypeError(`Easing function "${options.easing}" not found.`);
	let targetLocation;
	if (typeof target === "number") targetLocation = getOffset(target, horizontal, rtl);
	else {
		targetLocation = getOffset(target, horizontal, rtl) - getOffset(container, horizontal, rtl);
		if (options.layout) {
			const layoutOffset = window.getComputedStyle(target).getPropertyValue("--v-layout-top");
			if (layoutOffset) targetLocation -= parseInt(layoutOffset, 10);
		}
	}
	targetLocation += options.offset;
	targetLocation = clampTarget(container, targetLocation, !!rtl, !!horizontal);
	const startLocation = container[property] ?? 0;
	if (targetLocation === startLocation) return Promise.resolve(targetLocation);
	const startTime = performance.now();
	return new Promise((resolve) => requestAnimationFrame(function step(currentTime) {
		const progress = (currentTime - startTime) / options.duration;
		const location = Math.floor(startLocation + (targetLocation - startLocation) * ease(clamp(progress, 0, 1)));
		container[property] = location;
		if (progress >= 1 && Math.abs(location - container[property]) < 10) return resolve(targetLocation);
		else if (progress > 2) {
			consoleWarn("Scroll target is not reachable");
			return resolve(container[property]);
		}
		requestAnimationFrame(step);
	}));
}
function useGoTo() {
	let _options = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
	const goToInstance = __mf_112(GoToSymbol);
	const { isRtl } = useRtl();
	if (!goToInstance) throw new Error("[Vuetify] Could not find injected goto instance");
	const goTo = {
		...goToInstance,
		rtl: __mf_80(() => goToInstance.rtl.value || isRtl.value)
	};
	async function go(target, options) {
		return scrollTo(target, mergeDeep(_options, options), false, goTo);
	}
	go.horizontal = async (target, options) => {
		return scrollTo(target, mergeDeep(_options, options), true, goTo);
	};
	return go;
}
/**
* Clamp target value to achieve a smooth scroll animation
* when the value goes outside the scroll container size
*/
function clampTarget(container, value, rtl, horizontal) {
	const { scrollWidth, scrollHeight } = container;
	const [containerWidth, containerHeight] = container === document.scrollingElement ? [window.innerWidth, window.innerHeight] : [container.offsetWidth, container.offsetHeight];
	let min;
	let max;
	if (horizontal) {
		if (rtl) {
			min = -(scrollWidth - containerWidth);
			max = 0;
		} else {
			min = 0;
			max = scrollWidth - containerWidth;
		}
	} else {
		min = 0;
		max = scrollHeight + -containerHeight;
	}
	return Math.max(Math.min(value, max), min);
}
// node_modules/vuetify/lib/iconsets/mdi.mjs
var aliases = {
	collapse: "mdi-chevron-up",
	complete: "mdi-check",
	cancel: "mdi-close-circle",
	close: "mdi-close",
	delete: "mdi-close-circle",
	clear: "mdi-close-circle",
	success: "mdi-check-circle",
	info: "mdi-information",
	warning: "mdi-alert-circle",
	error: "mdi-close-circle",
	prev: "mdi-chevron-left",
	next: "mdi-chevron-right",
	checkboxOn: "mdi-checkbox-marked",
	checkboxOff: "mdi-checkbox-blank-outline",
	checkboxIndeterminate: "mdi-minus-box",
	delimiter: "mdi-circle",
	sortAsc: "mdi-arrow-up",
	sortDesc: "mdi-arrow-down",
	expand: "mdi-chevron-down",
	menu: "mdi-menu",
	subgroup: "mdi-menu-down",
	dropdown: "mdi-menu-down",
	radioOn: "mdi-radiobox-marked",
	radioOff: "mdi-radiobox-blank",
	edit: "mdi-pencil",
	ratingEmpty: "mdi-star-outline",
	ratingFull: "mdi-star",
	ratingHalf: "mdi-star-half-full",
	loading: "mdi-cached",
	first: "mdi-page-first",
	last: "mdi-page-last",
	unfold: "mdi-unfold-more-horizontal",
	file: "mdi-paperclip",
	plus: "mdi-plus",
	minus: "mdi-minus",
	calendar: "mdi-calendar",
	treeviewCollapse: "mdi-menu-down",
	treeviewExpand: "mdi-menu-right",
	eyeDropper: "mdi-eyedropper"
};
var mdi = { component: (props) => __mf_104(VClassIcon, {
	...props,
	class: "mdi"
}) };
// node_modules/vuetify/lib/composables/icons.mjs
var IconValue = [
	String,
	Function,
	Object,
	Array
];
var IconSymbol = Symbol.for("vuetify:icons");
var makeIconProps = propsFactory({
	icon: { type: IconValue },
	tag: {
		type: String,
		required: true
	}
}, "icon");
genericComponent()({
	name: "VComponentIcon",
	props: makeIconProps(),
	setup(props, _ref) {
		let { slots } = _ref;
		return () => {
			const Icon = props.icon;
			return __mf_91(props.tag, null, { default: () => [props.icon ? __mf_91(Icon, null, null) : slots.default?.()] });
		};
	}
});
var VSvgIcon = defineComponent({
	name: "VSvgIcon",
	inheritAttrs: false,
	props: makeIconProps(),
	setup(props, _ref2) {
		let { attrs } = _ref2;
		return () => {
			return __mf_91(props.tag, __mf_118(attrs, { "style": null }), { default: () => [__mf_91("svg", {
				"class": "v-icon__svg",
				"xmlns": "http://www.w3.org/2000/svg",
				"viewBox": "0 0 24 24",
				"role": "img",
				"aria-hidden": "true"
			}, [Array.isArray(props.icon) ? props.icon.map((path) => Array.isArray(path) ? __mf_91("path", {
				"d": path[0],
				"fill-opacity": path[1]
			}, null) : __mf_91("path", { "d": path }, null)) : __mf_91("path", { "d": props.icon }, null)])] });
		};
	}
});
defineComponent({
	name: "VLigatureIcon",
	props: makeIconProps(),
	setup(props) {
		return () => {
			return __mf_91(props.tag, null, { default: () => [props.icon] });
		};
	}
});
var VClassIcon = defineComponent({
	name: "VClassIcon",
	props: makeIconProps(),
	setup(props) {
		return () => {
			return __mf_91(props.tag, { "class": props.icon }, null);
		};
	}
});
function genDefaults$1() {
	return {
		svg: { component: VSvgIcon },
		class: { component: VClassIcon }
	};
}
function createIcons(options) {
	const sets = genDefaults$1();
	const defaultSet = options?.defaultSet ?? "mdi";
	if (defaultSet === "mdi" && !sets.mdi) sets.mdi = mdi;
	return mergeDeep({
		defaultSet,
		sets,
		aliases: {
			...aliases,
			vuetify: ["M8.2241 14.2009L12 21L22 3H14.4459L8.2241 14.2009Z", ["M7.26303 12.4733L7.00113 12L2 3H12.5261C12.5261 3 12.5261 3 12.5261 3L7.26303 12.4733Z", .6]],
			"vuetify-outline": "svg:M7.26 12.47 12.53 3H2L7.26 12.47ZM14.45 3 8.22 14.2 12 21 22 3H14.45ZM18.6 5 12 16.88 10.51 14.2 15.62 5ZM7.26 8.35 5.4 5H9.13L7.26 8.35Z",
			"vuetify-play": ["m6.376 13.184-4.11-7.192C1.505 4.66 2.467 3 4.003 3h8.532l-.953 1.576-.006.01-.396.677c-.429.732-.214 1.507.194 2.015.404.503 1.092.878 1.869.806a3.72 3.72 0 0 1 1.005.022c.276.053.434.143.523.237.138.146.38.635-.25 2.09-.893 1.63-1.553 1.722-1.847 1.677-.213-.033-.468-.158-.756-.406a4.95 4.95 0 0 1-.8-.927c-.39-.564-1.04-.84-1.66-.846-.625-.006-1.316.27-1.693.921l-.478.826-.911 1.506Z", ["M9.093 11.552c.046-.079.144-.15.32-.148a.53.53 0 0 1 .43.207c.285.414.636.847 1.046 1.2.405.35.914.662 1.516.754 1.334.205 2.502-.698 3.48-2.495l.014-.028.013-.03c.687-1.574.774-2.852-.005-3.675-.37-.391-.861-.586-1.333-.676a5.243 5.243 0 0 0-1.447-.044c-.173.016-.393-.073-.54-.257-.145-.18-.127-.316-.082-.392l.393-.672L14.287 3h5.71c1.536 0 2.499 1.659 1.737 2.992l-7.997 13.996c-.768 1.344-2.706 1.344-3.473 0l-3.037-5.314 1.377-2.278.004-.006.004-.007.481-.831Z", .6]]
		}
	}, options);
}
// node_modules/vuetify/lib/composables/theme.mjs
var ThemeSymbol = Symbol.for("vuetify:theme");
function genDefaults() {
	return {
		defaultTheme: "light",
		variations: {
			colors: [],
			lighten: 0,
			darken: 0
		},
		themes: {
			light: {
				dark: false,
				colors: {
					background: "#FFFFFF",
					surface: "#FFFFFF",
					"surface-bright": "#FFFFFF",
					"surface-light": "#EEEEEE",
					"surface-variant": "#424242",
					"on-surface-variant": "#EEEEEE",
					primary: "#1867C0",
					"primary-darken-1": "#1F5592",
					secondary: "#48A9A6",
					"secondary-darken-1": "#018786",
					error: "#B00020",
					info: "#2196F3",
					success: "#4CAF50",
					warning: "#FB8C00"
				},
				variables: {
					"border-color": "#000000",
					"border-opacity": .12,
					"high-emphasis-opacity": .87,
					"medium-emphasis-opacity": .6,
					"disabled-opacity": .38,
					"idle-opacity": .04,
					"hover-opacity": .04,
					"focus-opacity": .12,
					"selected-opacity": .08,
					"activated-opacity": .12,
					"pressed-opacity": .12,
					"dragged-opacity": .08,
					"theme-kbd": "#212529",
					"theme-on-kbd": "#FFFFFF",
					"theme-code": "#F5F5F5",
					"theme-on-code": "#000000"
				}
			},
			dark: {
				dark: true,
				colors: {
					background: "#121212",
					surface: "#212121",
					"surface-bright": "#ccbfd6",
					"surface-light": "#424242",
					"surface-variant": "#a3a3a3",
					"on-surface-variant": "#424242",
					primary: "#2196F3",
					"primary-darken-1": "#277CC1",
					secondary: "#54B6B2",
					"secondary-darken-1": "#48A9A6",
					error: "#CF6679",
					info: "#2196F3",
					success: "#4CAF50",
					warning: "#FB8C00"
				},
				variables: {
					"border-color": "#FFFFFF",
					"border-opacity": .12,
					"high-emphasis-opacity": 1,
					"medium-emphasis-opacity": .7,
					"disabled-opacity": .5,
					"idle-opacity": .1,
					"hover-opacity": .04,
					"focus-opacity": .12,
					"selected-opacity": .08,
					"activated-opacity": .12,
					"pressed-opacity": .16,
					"dragged-opacity": .08,
					"theme-kbd": "#212529",
					"theme-on-kbd": "#FFFFFF",
					"theme-code": "#343434",
					"theme-on-code": "#CCCCCC"
				}
			}
		}
	};
}
function parseThemeOptions() {
	let options = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : genDefaults();
	const defaults = genDefaults();
	if (!options) return {
		...defaults,
		isDisabled: true
	};
	const themes = {};
	for (const [key, theme] of Object.entries(options.themes ?? {})) themes[key] = mergeDeep(theme.dark || key === "dark" ? defaults.themes?.dark : defaults.themes?.light, theme);
	return mergeDeep(defaults, {
		...options,
		themes
	});
}
function createTheme(options) {
	const parsedOptions = parseThemeOptions(options);
	const name = __mf_45(parsedOptions.defaultTheme);
	const themes = __mf_45(parsedOptions.themes);
	const computedThemes = __mf_80(() => {
		const acc = {};
		for (const [name, original] of Object.entries(themes.value)) {
			const theme = acc[name] = {
				...original,
				colors: { ...original.colors }
			};
			if (parsedOptions.variations) for (const name of parsedOptions.variations.colors) {
				const color = theme.colors[name];
				if (!color) continue;
				for (const variation of ["lighten", "darken"]) {
					const fn = variation === "lighten" ? lighten : darken;
					for (const amount of createRange(parsedOptions.variations[variation], 1)) theme.colors[`${name}-${variation}-${amount}`] = RGBtoHex(fn(parseColor(color), amount));
				}
			}
			for (const color of Object.keys(theme.colors)) {
				if (/^on-[a-z]/.test(color) || theme.colors[`on-${color}`]) continue;
				const onColor = `on-${color}`;
				const colorVal = parseColor(theme.colors[color]);
				theme.colors[onColor] = getForeground(colorVal);
			}
		}
		return acc;
	});
	const current = __mf_80(() => computedThemes.value[name.value]);
	const styles = __mf_80(() => {
		const lines = [];
		if (current.value?.dark) createCssClass(lines, ":root", ["color-scheme: dark"]);
		createCssClass(lines, ":root", genCssVariables(current.value));
		for (const [themeName, theme] of Object.entries(computedThemes.value)) createCssClass(lines, `.v-theme--${themeName}`, [`color-scheme: ${theme.dark ? "dark" : "normal"}`, ...genCssVariables(theme)]);
		const bgLines = [];
		const fgLines = [];
		const colors = new Set(Object.values(computedThemes.value).flatMap((theme) => Object.keys(theme.colors)));
		for (const key of colors) if (/^on-[a-z]/.test(key)) createCssClass(fgLines, `.${key}`, [`color: rgb(var(--v-theme-${key})) !important`]);
		else {
			createCssClass(bgLines, `.bg-${key}`, [
				`--v-theme-overlay-multiplier: var(--v-theme-${key}-overlay-multiplier)`,
				`background-color: rgb(var(--v-theme-${key})) !important`,
				`color: rgb(var(--v-theme-on-${key})) !important`
			]);
			createCssClass(fgLines, `.text-${key}`, [`color: rgb(var(--v-theme-${key})) !important`]);
			createCssClass(fgLines, `.border-${key}`, [`--v-border-color: var(--v-theme-${key})`]);
		}
		lines.push(...bgLines, ...fgLines);
		return lines.map((str, i) => i === 0 ? str : `    ${str}`).join("");
	});
	function getHead() {
		return { style: [{
			children: styles.value,
			id: "vuetify-theme-stylesheet",
			nonce: parsedOptions.cspNonce || false
		}] };
	}
	function install(app) {
		if (parsedOptions.isDisabled) return;
		const head = app._context.provides.usehead;
		if (head) {
			if (head.push) {
				const entry = head.push(getHead);
				if (IN_BROWSER) __mf_161(styles, () => {
					entry.patch(getHead);
				});
			} else if (IN_BROWSER) {
				head.addHeadObjs(__mf_80(getHead));
				__mf_162(() => head.updateDOM());
			} else head.addHeadObjs(getHead());
		} else {
			let styleEl = IN_BROWSER ? document.getElementById("vuetify-theme-stylesheet") : null;
			if (IN_BROWSER) __mf_161(styles, updateStyles, { immediate: true });
			else updateStyles();
			function updateStyles() {
				if (typeof document !== "undefined" && !styleEl) {
					const el = document.createElement("style");
					el.type = "text/css";
					el.id = "vuetify-theme-stylesheet";
					if (parsedOptions.cspNonce) el.setAttribute("nonce", parsedOptions.cspNonce);
					styleEl = el;
					document.head.appendChild(styleEl);
				}
				if (styleEl) styleEl.innerHTML = styles.value;
			}
		}
	}
	const themeClasses = __mf_80(() => parsedOptions.isDisabled ? void 0 : `v-theme--${name.value}`);
	return {
		install,
		isDisabled: parsedOptions.isDisabled,
		name,
		themes,
		current,
		computedThemes,
		themeClasses,
		styles,
		global: {
			name,
			current
		}
	};
}
function useTheme() {
	getCurrentInstance("useTheme");
	const theme = __mf_112(ThemeSymbol, null);
	if (!theme) throw new Error("Could not find Vuetify theme injection");
	return theme;
}
function createCssClass(lines, selector, content) {
	lines.push(`${selector} {\n`, ...content.map((line) => `  ${line};\n`), "}\n");
}
function genCssVariables(theme) {
	const lightOverlay = theme.dark ? 2 : 1;
	const darkOverlay = theme.dark ? 1 : 2;
	const variables = [];
	for (const [key, value] of Object.entries(theme.colors)) {
		const rgb = parseColor(value);
		variables.push(`--v-theme-${key}: ${rgb.r},${rgb.g},${rgb.b}`);
		if (!key.startsWith("on-")) variables.push(`--v-theme-${key}-overlay-multiplier: ${getLuma(value) > .18 ? lightOverlay : darkOverlay}`);
	}
	for (const [key, value] of Object.entries(theme.variables)) {
		const color = typeof value === "string" && value.startsWith("#") ? parseColor(value) : void 0;
		const rgb = color ? `${color.r}, ${color.g}, ${color.b}` : void 0;
		variables.push(`--v-${key}: ${rgb ?? value}`);
	}
	return variables;
}
// node_modules/vuetify/lib/composables/layout.mjs
var VuetifyLayoutKey = Symbol.for("vuetify:layout");
function useLayout() {
	const layout = __mf_112(VuetifyLayoutKey);
	if (!layout) throw new Error("[Vuetify] Could not find injected layout");
	return {
		getLayoutItem: layout.getLayoutItem,
		mainRect: layout.mainRect,
		mainStyles: layout.mainStyles
	};
}
// node_modules/vuetify/lib/framework.mjs
var framework_exports = /* @__PURE__ */ __exportAll({
	createVuetify: () => createVuetify,
	useDate: () => useDate,
	useDefaults: () => useDefaults,
	useDisplay: () => useDisplay,
	useGoTo: () => useGoTo,
	useLayout: () => useLayout,
	useLocale: () => useLocale,
	useRtl: () => useRtl,
	useTheme: () => useTheme,
	version: () => version
});
function createVuetify() {
	const { blueprint, ...rest } = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
	const options = mergeDeep(blueprint, rest);
	const { aliases = {}, components = {}, directives = {} } = options;
	const defaults = createDefaults(options.defaults);
	const display = createDisplay(options.display, options.ssr);
	const theme = createTheme(options.theme);
	const icons = createIcons(options.icons);
	const locale = createLocale(options.locale);
	const date = createDate(options.date, locale);
	const goTo = createGoTo(options.goTo, locale);
	const install = (app) => {
		for (const key in directives) app.directive(key, directives[key]);
		for (const key in components) app.component(key, components[key]);
		for (const key in aliases) app.component(key, defineComponent({
			...aliases[key],
			name: key,
			aliasName: aliases[key].name
		}));
		theme.install(app);
		app.provide(DefaultsSymbol, defaults);
		app.provide(DisplaySymbol, display);
		app.provide(ThemeSymbol, theme);
		app.provide(IconSymbol, icons);
		app.provide(LocaleSymbol, locale);
		app.provide(DateOptionsSymbol, date.options);
		app.provide(DateAdapterSymbol, date.instance);
		app.provide(GoToSymbol, goTo);
		if (IN_BROWSER && options.ssr) {
			if (app.$nuxt) app.$nuxt.hook("app:suspense:resolve", () => {
				display.update();
			});
			else {
				const { mount } = app;
				app.mount = function() {
					const vm = mount(...arguments);
					__mf_119(() => display.update());
					app.mount = mount;
					return vm;
				};
			}
		}
		getUid.reset();
		app.mixin({ computed: { $vuetify() {
			return __mf_43({
				defaults: inject.call(this, DefaultsSymbol),
				display: inject.call(this, DisplaySymbol),
				theme: inject.call(this, ThemeSymbol),
				icons: inject.call(this, IconSymbol),
				locale: inject.call(this, LocaleSymbol),
				date: inject.call(this, DateAdapterSymbol)
			});
		} } });
	};
	return {
		install,
		defaults,
		display,
		theme,
		icons,
		locale,
		date,
		goTo
	};
}
var version = "3.7.3";
createVuetify.version = version;
function inject(key) {
	const vm = this.$;
	const provides = vm.parent?.provides ?? vm.vnode.appContext?.provides;
	if (provides && key in provides) return provides[key];
}
// \0virtual:mf:__mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify__prebuild__.js
var __mfPrebuildExports = framework_exports;
var __mf_0 = __mfPrebuildExports["createVuetify"];
var __mf_1 = __mfPrebuildExports["version"];
var __mf_2 = __mfPrebuildExports["useDate"];
var __mf_3 = __mfPrebuildExports["useDefaults"];
var __mf_4 = __mfPrebuildExports["useDisplay"];
var __mf_5 = __mfPrebuildExports["useGoTo"];
var __mf_6 = __mfPrebuildExports["useLayout"];
var __mf_7 = __mfPrebuildExports["useLocale"];
var __mf_8 = __mfPrebuildExports["useRtl"];
var __mf_9 = __mfPrebuildExports["useTheme"];
var _virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify__prebuild___default = Reflect.get(framework_exports, "default") ?? framework_exports;
export { __mf_0 as createVuetify, _virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify__prebuild___default as default, __mf_2 as useDate, __mf_3 as useDefaults, __mf_4 as useDisplay, __mf_5 as useGoTo, __mf_6 as useLayout, __mf_7 as useLocale, __mf_8 as useRtl, __mf_9 as useTheme, __mf_1 as version };
