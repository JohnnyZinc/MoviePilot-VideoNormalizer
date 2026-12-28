import { H as __mf_83, I as __mf_61, U as __mf_84, V as __mf_82, W as __mf_90, _ as __mf_168, c as __mf_132, k as __mf_45, m as __mf_161, v as __mf_17, y as __mf_20 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-DkSFqj1r.js";
import { t as _plugin_vue_export_helper_default } from "./_plugin-vue_export-helper-DjkACiAr.js";
// src/components/Config.vue
var _hoisted_1 = { class: "vn-config-root" };
var _hoisted_2 = { class: "vn-check" };
var _hoisted_3 = { class: "vn-extra-option" };
var _hoisted_4 = {
	key: 0,
	class: "vn-config-note"
};
var _hoisted_5 = { class: "vn-config-actions" };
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
		const extrasMode = __mf_45("organize");
		const readMode = (cfg) => cfg?.extras_mode === "preserve" ? "preserve" : "organize";
		const submitted = __mf_45("");
		__mf_161(() => props.initialConfig, (cfg) => {
			extrasMode.value = readMode(cfg);
			enabled.value = !!(cfg && cfg.enabled === true);
			submitted.value = "";
		}, {
			immediate: true,
			deep: true
		});
		function doSave() {
			const next = {
				...props.initialConfig || {},
				enabled: enabled.value,
				extras_mode: extrasMode.value
			};
			delete next.allowed_roots;
			emit("save", next);
			submitted.value = "已提交，等待宿主保存…";
		}
		function reset() {
			extrasMode.value = readMode(props.initialConfig);
			enabled.value = !!(props.initialConfig && props.initialConfig.enabled === true);
			submitted.value = "";
		}
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", _hoisted_1, [
				_cache[7] || (_cache[7] = __mf_84("header", { class: "vn-config-head" }, [__mf_84("div", {
					class: "vn-config-mark",
					"aria-hidden": "true"
				}, "VN"), __mf_84("div", null, [__mf_84("h2", null, "视频规范命名 · 插件配置"), __mf_84("p", null, "设置后台命名时如何处理电影附加视频。")])], -1)),
				__mf_84("label", _hoisted_2, [__mf_168(__mf_84("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => enabled.value = $event),
					type: "checkbox"
				}, null, 512), [[__mf_17, enabled.value]]), _cache[3] || (_cache[3] = __mf_84("span", { class: "vn-check-text" }, [__mf_84("strong", null, "启用 VideoNormalizer"), __mf_84("small", null, "关闭后插件不会出现在侧栏，也不会执行浏览、预览或改名。")], -1))]),
				__mf_84("label", _hoisted_3, [
					_cache[5] || (_cache[5] = __mf_84("strong", null, "电影附加内容", -1)),
					__mf_168(__mf_84("select", { "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => extrasMode.value = $event) }, [..._cache[4] || (_cache[4] = [__mf_84("option", { value: "organize" }, "自动归类到影片子目录", -1), __mf_84("option", { value: "preserve" }, "保留原位，跳过正片识别", -1)])], 512), [[__mf_20, extrasMode.value]]),
					_cache[6] || (_cache[6] = __mf_84("small", null, "直接命名时，访谈、预告片和花絮可分别移入 Interviews、Trailers 和 Behind The Scenes。样片保留原位。可从任务记录恢复位置。", -1))
				]),
				_cache[8] || (_cache[8] = __mf_84("p", { class: "vn-config-note vn-config-info" }, [
					__mf_90(" 默认允许访问 MoviePilot 容器内所有可达路径：以 "),
					__mf_84("code", null, "/"),
					__mf_90(" 为根的绝对路径都可以在「文件管理」页中点击「本地」输入或通过面包屑、目录树浏览。 网页端调用接口仍需 MoviePilot 登录权限；插件不会绕过容器的文件系统权限。 ")
				], -1)),
				submitted.value ? (__mf_132(), __mf_83("div", _hoisted_4, __mf_61(submitted.value), 1)) : __mf_82("", true),
				__mf_84("div", _hoisted_5, [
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
}, [["__scopeId", "data-v-c8781166"]]);
export { Config_default as default };
