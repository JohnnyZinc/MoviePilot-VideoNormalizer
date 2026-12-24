import { R as __mf_83, V as __mf_91, c as __mf_132 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-CjG80Rq7.js";
import { t as VideoNormalizerPanel_default } from "./VideoNormalizerPanel-0hbDYISa.js";
import { t as _plugin_vue_export_helper_default } from "./_plugin-vue_export-helper-DjkACiAr.js";
// src/components/Page.vue
var _hoisted_1 = { class: "vn-page-shell" };
var Page_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "Page",
	props: {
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
		"action",
		"switch",
		"close"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", _hoisted_1, [__mf_91(VideoNormalizerPanel_default, {
				api: props.api,
				"plugin-id": props.pluginId,
				"source-plugin-id": props.sourcePluginId,
				view: "page",
				onAction: _cache[0] || (_cache[0] = ($event) => emit("action"))
			}, null, 8, [
				"api",
				"plugin-id",
				"source-plugin-id"
			])]);
		};
	}
}, [["__scopeId", "data-v-f0a9de6a"]]);
export { Page_default as t };
