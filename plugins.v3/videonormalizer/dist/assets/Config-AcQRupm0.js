import { F as __mf_83, I as __mf_84, N as __mf_80, P as __mf_82, R as __mf_90, _ as __mf_21, c as __mf_132, f as __mf_161, h as __mf_17, j as __mf_61, m as __mf_168, w as __mf_45 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-EvZwpBaY.js";
import { a as rootsToText, o as textToRoots, t as _plugin_vue_export_helper_default } from "./_plugin-vue_export-helper-CzALKcTb.js";
// src/components/Config.vue
var _hoisted_1 = { class: "vn-config-root" };
var _hoisted_2 = { class: "vn-check" };
var _hoisted_3 = { class: "vn-config-field" };
var _hoisted_4 = {
	class: "vn-config-label",
	for: "vn-config-roots"
};
var _hoisted_5 = { class: "vn-config-count" };
var _hoisted_6 = {
	key: 0,
	class: "vn-config-warn"
};
var _hoisted_7 = {
	key: 0,
	class: "vn-config-note"
};
var _hoisted_8 = { class: "vn-config-actions" };
var Config_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "Config",
	props: {
		initialConfig: {
			type: Object,
			default: () => ({})
		},
		api: {
			type: Object,
			default: () => ({})
		},
		pluginId: {
			type: String,
			default: "VideoNormalizer"
		},
		sourcePluginId: {
			type: String,
			default: ""
		}
	},
	emits: [
		"save",
		"close",
		"switch"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const enabled = __mf_45(false);
		const rootsText = __mf_45("");
		const submitted = __mf_45("");
		__mf_161(() => props.initialConfig, (cfg) => {
			const c = cfg || {};
			enabled.value = c.enabled === true;
			rootsText.value = rootsToText(c.allowed_roots);
			submitted.value = "";
		}, {
			immediate: true,
			deep: true
		});
		const rootList = __mf_80(() => textToRoots(rootsText.value));
		const invalidRoots = __mf_80(() => rootList.value.filter((p) => !p.startsWith("/")));
		function doSave() {
			const allowed_roots = textToRoots(rootsText.value);
			emit("save", {
				...props.initialConfig || {},
				enabled: enabled.value,
				allowed_roots
			});
			submitted.value = `已提交 ${allowed_roots.length} 个允许根目录，等待宿主保存…`;
		}
		function reset() {
			const c = props.initialConfig || {};
			enabled.value = c.enabled === true;
			rootsText.value = rootsToText(c.allowed_roots);
			submitted.value = "";
		}
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", _hoisted_1, [
				_cache[6] || (_cache[6] = __mf_84("header", { class: "vn-config-head" }, [__mf_84("div", {
					class: "vn-config-mark",
					"aria-hidden": "true"
				}, "VN"), __mf_84("div", null, [__mf_84("h2", null, "视频规范命名 · 插件配置"), __mf_84("p", null, "设置是否启用，以及允许预览与重命名的根目录。")])], -1)),
				__mf_84("label", _hoisted_2, [__mf_168(__mf_84("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => enabled.value = $event),
					type: "checkbox"
				}, null, 512), [[__mf_17, enabled.value]]), _cache[3] || (_cache[3] = __mf_84("span", { class: "vn-check-text" }, [__mf_84("strong", null, "启用 VideoNormalizer"), __mf_84("small", null, "关闭后仍可查看页面，但不会执行改名。")], -1))]),
				__mf_84("div", _hoisted_3, [
					__mf_84("label", _hoisted_4, [_cache[4] || (_cache[4] = __mf_90(" 允许操作的根目录 ", -1)), __mf_84("span", _hoisted_5, __mf_61(rootList.value.length) + " 个", 1)]),
					__mf_168(__mf_84("textarea", {
						id: "vn-config-roots",
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => rootsText.value = $event),
						class: "vn-config-textarea vn-config-mono",
						rows: "7",
						spellcheck: "false",
						placeholder: "/mnt/user/media/影视库\n/mnt/user/media/downloads/pending_scrape"
					}, null, 512), [[__mf_21, rootsText.value]]),
					_cache[5] || (_cache[5] = __mf_84("p", { class: "vn-config-hint" }, "每行一个绝对路径。只有这些目录及其子目录下的文件可以被预览和改名。留空时无法预览或改名。", -1)),
					invalidRoots.value.length ? (__mf_132(), __mf_83("p", _hoisted_6, " 以下路径不是以 / 开头的绝对路径，请确认：" + __mf_61(invalidRoots.value.join("、")), 1)) : __mf_82("", true)
				]),
				submitted.value ? (__mf_132(), __mf_83("div", _hoisted_7, __mf_61(submitted.value), 1)) : __mf_82("", true),
				__mf_84("div", _hoisted_8, [
					__mf_84("button", {
						type: "button",
						class: "vn-btn vn-btn-primary",
						onClick: doSave
					}, "保存"),
					__mf_84("button", {
						type: "button",
						class: "vn-btn",
						onClick: _cache[2] || (_cache[2] = ($event) => emit("close"))
					}, "取消"),
					__mf_84("button", {
						type: "button",
						class: "vn-btn vn-btn-ghost",
						onClick: reset
					}, "恢复已保存的值")
				])
			]);
		};
	}
}, [["__scopeId", "data-v-beb137fe"]]);
export { Config_default as default };
