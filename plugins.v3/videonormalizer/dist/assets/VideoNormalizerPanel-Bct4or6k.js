import { B as __mf_83, C as __mf_37, D as __mf_45, E as __mf_43, F as __mf_69, H as __mf_90, I as __mf_73, L as __mf_80, M as __mf_58, N as __mf_60, P as __mf_61, R as __mf_81, U as __mf_91, V as __mf_84, _ as __mf_20, a as __mf_119, b as __mf_23, c as __mf_132, d as __mf_140, g as __mf_17, h as __mf_168, j as __mf_55, o as __mf_122, r as __mf_112, s as __mf_126, u as __mf_138, v as __mf_21, x as __mf_24, y as __mf_22, z as __mf_82 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-C8Hf3Xoj.js";
import { t as _plugin_vue_export_helper_default } from "./_plugin-vue_export-helper-DjkACiAr.js";
// src/api.js
/**
* Small helpers shared by the VideoNormalizer Vue pages.
*
* The host injects an axios instance (props.api) whose baseURL already ends
* with /api/v1/.  All paths in this frontend therefore start at
* `plugin/${pluginId}` — never prepend api/v1 again.
*/
function unwrap(res) {
	if (res && typeof res === "object" && Object.prototype.hasOwnProperty.call(res, "success")) {
		if (res.success === false) throw new Error(res.message || "操作失败");
		return res.data;
	}
	if (res && typeof res === "object" && Object.prototype.hasOwnProperty.call(res, "data")) return res.data;
	return res;
}
function errText(err) {
	const data = err && err.response ? err.response.data : null;
	if (typeof data === "string" && data.trim()) return data;
	if (data && typeof data === "object") {
		const msg = data.message !== void 0 ? data.message : data.detail !== void 0 ? data.detail : data.error;
		if (typeof msg === "string" && msg) return msg;
		if (Array.isArray(msg) && msg.length) return msg.map((x) => typeof x === "string" ? x : x && (x.msg || x.message) ? x.msg || x.message : JSON.stringify(x)).join("；");
		if (msg !== void 0 && msg !== null) return String(msg);
	}
	if (err && err.message) return err.message;
	return "请求失败";
}
function appendQuery(url, params) {
	if (!params) return url;
	const q = new URLSearchParams();
	for (const key of Object.keys(params)) {
		const value = params[key];
		if (value !== void 0 && value !== null && value !== "") q.set(key, String(value));
	}
	const s = q.toString();
	return s ? `${url}?${s}` : url;
}
function createClient(api, pluginId) {
	const base = `plugin/${pluginId}`;
	const need = () => {
		if (!api || typeof api.get !== "function" || typeof api.post !== "function") throw new Error("宿主 API 不可用，请在 MoviePilot 的插件页面里打开本组件");
	};
	return {
		async get(path, params) {
			need();
			return unwrap(await api.get(appendQuery(`${base}/${path}`, params)));
		},
		async post(path, body) {
			need();
			return unwrap(await api.post(`${base}/${path}`, body == null ? {} : body));
		},
		async putConfig(payload) {
			need();
			if (typeof api.put !== "function") throw new Error("当前宿主不支持保存配置，请到插件配置弹窗中修改");
			return unwrap(await api.put(base, payload));
		}
	};
}
function formatSize(size) {
	if (size === null || size === void 0 || size === "") return "";
	const n = Number(size);
	if (!Number.isFinite(n)) return "";
	if (n < 1024) return `${n} B`;
	const units = [
		"KB",
		"MB",
		"GB",
		"TB"
	];
	let value = n;
	let i = -1;
	do {
		value /= 1024;
		i += 1;
	} while (value >= 1024 && i < units.length - 1);
	return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[i]}`;
}
// src/components/RenameWorkspace.vue
var _hoisted_1$2 = { class: "vn-rename" };
var _hoisted_2$2 = { class: "vn-file-manager" };
var _hoisted_3$2 = { class: "vn-fm-browser-toolbar" };
var _hoisted_4$2 = {
	class: "vn-fm-crumbs",
	"aria-label": "当前目录"
};
var _hoisted_5$2 = ["title"];
var _hoisted_6$2 = ["title", "onClick"];
var _hoisted_7$1 = {
	key: 1,
	class: "vn-fm-path-edit"
};
var _hoisted_8$1 = ["disabled"];
var _hoisted_9$1 = ["disabled"];
var _hoisted_10$1 = { class: "vn-fm-toolbar" };
var _hoisted_11$1 = ["aria-pressed"];
var _hoisted_12$1 = { class: "vn-fm-search" };
var _hoisted_13$1 = ["aria-pressed", "aria-label"];
var _hoisted_14$1 = ["aria-pressed"];
var _hoisted_15$1 = {
	key: 0,
	class: "vn-fm-selection-bar"
};
var _hoisted_16$1 = { class: "vn-fm-selected-count num" };
var _hoisted_17$1 = { class: "vn-fm-selection-actions" };
var _hoisted_18$1 = ["disabled"];
var _hoisted_19$1 = {
	key: 1,
	class: "vn-error vn-fm-error"
};
var _hoisted_20$1 = { class: "vn-fm-body" };
var _hoisted_21$1 = {
	key: 0,
	class: "vn-fm-tree",
	"aria-label": "目录树"
};
var _hoisted_22$1 = { class: "vn-fm-tree-scroll" };
var _hoisted_23$1 = { class: "vn-fm-tree-folder" };
var _hoisted_24$1 = ["aria-label", "onClick"];
var _hoisted_25$1 = ["title", "onClick"];
var _hoisted_26$1 = { class: "vn-fm-tree-name" };
var _hoisted_27$1 = {
	key: 0,
	class: "vn-fm-tree-empty"
};
var _hoisted_28$1 = { class: "vn-fm-list" };
var _hoisted_29$1 = {
	class: "vn-fm-columns",
	role: "row"
};
var _hoisted_30$1 = ["aria-sort"];
var _hoisted_31$1 = ["aria-sort"];
var _hoisted_32$1 = ["aria-sort"];
var _hoisted_33$1 = {
	class: "vn-fm-list-container",
	role: "list"
};
var _hoisted_34$1 = {
	key: 0,
	class: "vn-fm-empty"
};
var _hoisted_35$1 = {
	key: 0,
	class: "vn-fm-empty"
};
var _hoisted_36$1 = {
	key: 1,
	class: "vn-fm-empty"
};
var _hoisted_37$1 = ["onClick", "onKeydown"];
var _hoisted_38$1 = { class: "vn-fm-name" };
var _hoisted_39$1 = [
	"checked",
	"aria-label",
	"onChange"
];
var _hoisted_40$1 = ["title"];
var _hoisted_41$1 = { class: "vn-fm-size num" };
var _hoisted_42$1 = { class: "vn-fm-time num" };
var _hoisted_43$1 = [
	"aria-label",
	"title",
	"onClick"
];
var _hoisted_44$1 = {
	key: 0,
	class: "vn-fm-footer"
};
var _hoisted_45 = { class: "vn-fm-footer-note num" };
var _hoisted_46 = {
	key: 1,
	class: "vn-fm-footer-note vn-fm-truncated"
};
var _hoisted_47 = ["disabled"];
var _hoisted_48 = {
	class: "vn-modal",
	role: "dialog",
	"aria-modal": "true",
	"aria-label": "规范命名预览"
};
var _hoisted_49 = { class: "vn-modal-head" };
var _hoisted_50 = { class: "vn-modal-title" };
var _hoisted_51 = {
	key: 0,
	class: "vn-pill"
};
var _hoisted_52 = ["title"];
var _hoisted_53 = { class: "vn-modal-body" };
var _hoisted_54 = {
	key: 0,
	class: "vn-empty"
};
var _hoisted_55 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_56 = { class: "vn-modal-summary" };
var _hoisted_57 = { class: "vn-stat" };
var _hoisted_58 = { class: "vn-stat vn-stat-ready" };
var _hoisted_59 = {
	key: 0,
	class: "vn-stat vn-stat-warn"
};
var _hoisted_60 = {
	key: 1,
	class: "vn-stat vn-stat-done"
};
var _hoisted_61 = { class: "vn-stat vn-stat-unrec" };
var _hoisted_62 = { class: "vn-stat vn-stat-same" };
var _hoisted_63 = { class: "vn-stat vn-stat-error" };
var _hoisted_64 = {
	key: 2,
	class: "vn-stat vn-stat-warn"
};
var _hoisted_65 = {
	key: 3,
	class: "vn-modal-hint"
};
var _hoisted_66 = {
	key: 0,
	class: "vn-jobbar"
};
var _hoisted_67 = { class: "vn-job-head" };
var _hoisted_68 = { class: "vn-muted vn-small" };
var _hoisted_69 = { class: "vn-job-pct" };
var _hoisted_70 = ["aria-valuenow"];
var _hoisted_71 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_72 = {
	key: 2,
	class: "vn-batch-panel",
	"aria-label": "电视剧批次基准"
};
var _hoisted_73 = { class: "vn-batch-head" };
var _hoisted_74 = {
	key: 0,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_75 = { class: "vn-batch-row" };
var _hoisted_76 = { class: "vn-edit-field vn-batch-baseline" };
var _hoisted_77 = ["disabled"];
var _hoisted_78 = ["value"];
var _hoisted_79 = { class: "vn-edit-field vn-batch-tmdb-id" };
var _hoisted_80 = ["disabled"];
var _hoisted_81 = ["disabled"];
var _hoisted_82 = {
	key: 0,
	class: "vn-batch-series"
};
var _hoisted_83 = { key: 0 };
var _hoisted_84 = {
	key: 1,
	class: "vn-banner vn-banner-error"
};
var _hoisted_85 = { class: "vn-batch-row vn-batch-row-second" };
var _hoisted_86 = { class: "vn-edit-field vn-batch-group" };
var _hoisted_87 = ["disabled"];
var _hoisted_88 = ["value"];
var _hoisted_89 = { class: "vn-edit-field vn-batch-group-season" };
var _hoisted_90 = ["disabled"];
var _hoisted_91 = ["value"];
var _hoisted_92 = { class: "vn-edit-field vn-batch-season-output" };
var _hoisted_93 = ["disabled"];
var _hoisted_94 = {
	key: 1,
	class: "vn-edit-field vn-batch-season"
};
var _hoisted_95 = ["disabled"];
var _hoisted_96 = ["value"];
var _hoisted_97 = {
	key: 2,
	class: "vn-edit-field vn-batch-season-output"
};
var _hoisted_98 = ["disabled"];
var _hoisted_99 = {
	key: 2,
	class: "vn-hint vn-batch-hint"
};
var _hoisted_100 = ["disabled"];
var _hoisted_101 = { class: "vn-edit-grid" };
var _hoisted_102 = { class: "vn-edit-field" };
var _hoisted_103 = { class: "vn-edit-field" };
var _hoisted_104 = { class: "vn-edit-field" };
var _hoisted_105 = { class: "vn-edit-field" };
var _hoisted_106 = { class: "vn-edit-check" };
var _hoisted_107 = { class: "vn-batch-actions" };
var _hoisted_108 = ["disabled"];
var _hoisted_109 = {
	key: 3,
	class: "vn-banner vn-banner-error"
};
var _hoisted_110 = {
	key: 4,
	class: "vn-batch-warning"
};
var _hoisted_111 = {
	key: 5,
	class: "vn-batch-applied"
};
var _hoisted_112 = {
	key: 6,
	class: "vn-batch-warning"
};
var _hoisted_113 = {
	key: 7,
	class: "vn-batch-conflict"
};
var _hoisted_114 = { class: "vn-batch-conflict-actions" };
var _hoisted_115 = ["disabled"];
var _hoisted_116 = ["disabled"];
var _hoisted_117 = {
	key: 3,
	class: "vn-dirrec"
};
var _hoisted_118 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_119 = ["href"];
var _hoisted_120 = {
	key: 4,
	class: "vn-preview-tools"
};
var _hoisted_121 = { class: "vn-preview-tools-row" };
var _hoisted_122 = { class: "vn-filter-row" };
var _hoisted_123 = {
	key: 5,
	class: "vn-empty"
};
var _hoisted_124 = {
	key: 6,
	class: "vn-empty"
};
var _hoisted_125 = { class: "vn-item-list" };
var _hoisted_126 = ["open", "onToggle"];
var _hoisted_127 = { class: "vn-item-summary" };
var _hoisted_128 = { class: "vn-num" };
var _hoisted_129 = ["title"];
var _hoisted_130 = ["title"];
var _hoisted_131 = { class: "vn-open-hint" };
var _hoisted_132 = { class: "vn-item-head" };
var _hoisted_133 = { class: "vn-item-id" };
var _hoisted_134 = ["title"];
var _hoisted_135 = { class: "vn-item-actions" };
var _hoisted_136 = ["onClick"];
var _hoisted_137 = ["onClick"];
var _hoisted_138 = ["disabled", "onClick"];
var _hoisted_139 = {
	key: 3,
	class: "vn-done-mark"
};
var _hoisted_140 = {
	key: 0,
	class: "vn-name-block"
};
var _hoisted_141 = { class: "vn-name-row" };
var _hoisted_142 = { class: "vn-filename vn-mono" };
var _hoisted_143 = { class: "vn-name-row vn-name-new" };
var _hoisted_144 = {
	key: 1,
	class: "vn-lineage-note"
};
var _hoisted_145 = ["title"];
var _hoisted_146 = {
	key: 2,
	class: "vn-manual-name"
};
var _hoisted_147 = ["for"];
var _hoisted_148 = { class: "vn-manual-row" };
var _hoisted_149 = [
	"id",
	"value",
	"onInput"
];
var _hoisted_150 = ["onClick"];
var _hoisted_151 = {
	key: 0,
	class: "vn-manual-error"
};
var _hoisted_152 = {
	key: 1,
	class: "vn-manual-hint"
};
var _hoisted_153 = {
	key: 3,
	class: "vn-banner vn-banner-error"
};
var _hoisted_154 = {
	key: 4,
	class: "vn-warn-list"
};
var _hoisted_155 = {
	key: 5,
	class: "vn-batch-diff-list"
};
var _hoisted_156 = { class: "vn-tags" };
var _hoisted_157 = {
	key: 0,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_158 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_159 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_160 = ["href"];
var _hoisted_161 = {
	key: 4,
	class: "vn-tag vn-tag-amber"
};
var _hoisted_162 = {
	key: 5,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_163 = {
	key: 6,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_164 = {
	key: 7,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_165 = {
	key: 8,
	class: "vn-tag vn-tag-manual"
};
var _hoisted_166 = {
	key: 6,
	class: "vn-correct"
};
var _hoisted_167 = { class: "vn-correct-tmdb" };
var _hoisted_168 = { class: "vn-edit-field vn-edit-tmdb-id" };
var _hoisted_169 = ["onUpdate:modelValue", "onKeydown"];
var _hoisted_170 = { class: "vn-edit-field" };
var _hoisted_171 = ["onUpdate:modelValue"];
var _hoisted_172 = ["disabled", "onClick"];
var _hoisted_173 = { class: "vn-edit-grid" };
var _hoisted_174 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_175 = ["onUpdate:modelValue"];
var _hoisted_176 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_177 = ["onUpdate:modelValue"];
var _hoisted_178 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_179 = ["onUpdate:modelValue"];
var _hoisted_180 = { class: "vn-edit-field" };
var _hoisted_181 = ["onUpdate:modelValue"];
var _hoisted_182 = { class: "vn-edit-field" };
var _hoisted_183 = ["onUpdate:modelValue"];
var _hoisted_184 = { class: "vn-edit-field" };
var _hoisted_185 = ["onUpdate:modelValue"];
var _hoisted_186 = { class: "vn-edit-field" };
var _hoisted_187 = ["onUpdate:modelValue", "disabled"];
var _hoisted_188 = { class: "vn-edit-field" };
var _hoisted_189 = ["onUpdate:modelValue", "disabled"];
var _hoisted_190 = { class: "vn-edit-field" };
var _hoisted_191 = ["onUpdate:modelValue"];
var _hoisted_192 = { class: "vn-edit-field" };
var _hoisted_193 = ["onUpdate:modelValue"];
var _hoisted_194 = { class: "vn-edit-field" };
var _hoisted_195 = ["onUpdate:modelValue"];
var _hoisted_196 = { class: "vn-edit-field" };
var _hoisted_197 = ["onUpdate:modelValue"];
var _hoisted_198 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_199 = ["onUpdate:modelValue"];
var _hoisted_200 = { class: "vn-edit-check" };
var _hoisted_201 = ["onUpdate:modelValue"];
var _hoisted_202 = { class: "vn-correct-actions" };
var _hoisted_203 = ["disabled", "onClick"];
var _hoisted_204 = ["disabled", "onClick"];
var _hoisted_205 = ["disabled", "onClick"];
var _hoisted_206 = {
	key: 0,
	class: "vn-banner vn-banner-error"
};
var _hoisted_207 = {
	class: "vn-details",
	open: ""
};
var _hoisted_208 = { class: "vn-count" };
var _hoisted_209 = { class: "vn-table-scroll" };
var _hoisted_210 = {
	key: 0,
	class: "vn-field-table vn-field-table-five"
};
var _hoisted_211 = { class: "vn-field-label" };
var _hoisted_212 = { class: "vn-field-value vn-mono" };
var _hoisted_213 = { class: "vn-source" };
var _hoisted_214 = { class: "vn-field-candidate vn-mono" };
var _hoisted_215 = { class: "vn-field-candidate vn-mono" };
var _hoisted_216 = {
	key: 0,
	class: "vn-muted vn-pad"
};
var _hoisted_217 = { class: "vn-streams" };
var _hoisted_218 = { class: "vn-stream-title" };
var _hoisted_219 = { class: "vn-count" };
var _hoisted_220 = {
	key: 0,
	class: "vn-audio-list"
};
var _hoisted_221 = { class: "vn-muted" };
var _hoisted_222 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_223 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_224 = {
	key: 1,
	class: "vn-muted vn-small"
};
var _hoisted_225 = { class: "vn-stream-title" };
var _hoisted_226 = { class: "vn-count" };
var _hoisted_227 = {
	key: 2,
	class: "vn-audio-list vn-subtitle-list"
};
var _hoisted_228 = { class: "vn-muted" };
var _hoisted_229 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_230 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_231 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_232 = {
	key: 3,
	class: "vn-muted vn-small"
};
var _hoisted_233 = { class: "vn-hint" };
var _hoisted_234 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_235 = {
	key: 7,
	class: "vn-candidates"
};
var _hoisted_236 = { class: "vn-cand-head" };
var _hoisted_237 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_238 = { class: "vn-cand-search" };
var _hoisted_239 = ["onUpdate:modelValue", "onKeydown"];
var _hoisted_240 = ["disabled", "onClick"];
var _hoisted_241 = ["onClick"];
var _hoisted_242 = {
	key: 0,
	class: "vn-banner vn-banner-error"
};
var _hoisted_243 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_244 = {
	key: 2,
	class: "vn-cand-list"
};
var _hoisted_245 = { class: "vn-cand-main" };
var _hoisted_246 = { key: 0 };
var _hoisted_247 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_248 = { class: "vn-muted vn-small" };
var _hoisted_249 = ["disabled", "onClick"];
var _hoisted_250 = {
	key: 7,
	class: "vn-pager",
	"aria-label": "预览分页"
};
var _hoisted_251 = ["disabled"];
var _hoisted_252 = { class: "vn-pager-info" };
var _hoisted_253 = { class: "vn-muted vn-small" };
var _hoisted_254 = ["disabled"];
var _hoisted_255 = {
	key: 0,
	class: "vn-modal-foot"
};
var _hoisted_256 = ["disabled"];
var RenameWorkspace_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "RenameWorkspace",
	props: {
		api: {
			type: Object,
			default: () => ({})
		},
		pluginId: {
			type: String,
			default: "VideoNormalizer"
		}
	},
	emits: ["changed"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = __mf_112("moviepilot:toast", null);
		const client = __mf_80(() => createClient(props.api, props.pluginId));
		const flash = __mf_45(null);
		let flashSeq = 0;
		let flashTimer = null;
		function notify(kind, text) {
			flash.value = {
				kind,
				text
			};
			const seq = ++flashSeq;
			if (flashTimer) clearTimeout(flashTimer);
			flashTimer = setTimeout(() => {
				if (seq === flashSeq) flash.value = null;
			}, kind === "error" ? 12e3 : 8e3);
			try {
				const fn = toast && toast[kind];
				if (typeof fn === "function") fn(text);
			} catch (e) {}
		}
		const currentPath = __mf_45("");
		const parentPath = __mf_45(null);
		const entries = __mf_45([]);
		const totalEntries = __mf_45(0);
		const truncated = __mf_45(false);
		const browsing = __mf_45(false);
		const browseError = __mf_45("");
		const search = __mf_45("");
		const jumpPath = __mf_45("");
		const selected = __mf_45([]);
		const selectMode = __mf_45(false);
		const ignoreCase = __mf_45(true);
		const sortKey = __mf_45("name");
		const sortOrder = __mf_45("asc");
		const displayLimit = __mf_45(200);
		const showTree = __mf_45(false);
		const treeChildren = __mf_43({});
		const treeExpanded = __mf_43(/* @__PURE__ */ new Set());
		const treeLoading = __mf_43({});
		const pathEditing = __mf_45(false);
		const rowMenu = __mf_43({
			open: false,
			entry: null,
			left: 0,
			top: 0
		});
		let lastSelectedIndex = -1;
		const FILE_ICONS = {
			mp4: "mdi-file-video-outline",
			mkv: "mdi-file-video-outline",
			avi: "mdi-file-video-outline",
			wmv: "mdi-file-video-outline",
			mov: "mdi-file-video-outline",
			m4v: "mdi-file-video-outline",
			flv: "mdi-file-video-outline",
			rmvb: "mdi-file-video-outline",
			ts: "mdi-file-video-outline",
			m2ts: "mdi-file-video-outline",
			strm: "mdi-file-video-outline",
			iso: "mdi-file-video-outline",
			mp3: "mdi-music",
			flac: "mdi-music",
			m4a: "mdi-music",
			wav: "mdi-music",
			aac: "mdi-music",
			srt: "mdi-subtitles-outline",
			ass: "mdi-subtitles-outline",
			ssa: "mdi-subtitles-outline",
			sub: "mdi-subtitles-outline",
			jpg: "mdi-file-jpg-box",
			jpeg: "mdi-file-jpg-box",
			png: "mdi-file-png-box",
			gif: "mdi-file-gif-box",
			webp: "mdi-file-image-box",
			bmp: "mdi-file-image-box",
			pdf: "mdi-file-pdf-box",
			txt: "mdi-file-document-outline",
			nfo: "mdi-file-document-outline",
			md: "mdi-file-document-outline",
			json: "mdi-file-document-outline",
			zip: "mdi-folder-zip-outline",
			rar: "mdi-folder-zip-outline",
			"7z": "mdi-folder-zip-outline"
		};
		const breadcrumbs = __mf_80(() => {
			const s = currentPath.value || "/";
			if (s === "/") return [{
				label: "本地",
				path: "/"
			}];
			const parts = s.split("/").filter(Boolean);
			const out = [{
				label: "本地",
				path: "/"
			}];
			let acc = "";
			for (const part of parts) {
				acc += "/" + part;
				out.push({
					label: part,
					path: acc
				});
			}
			return out;
		});
		function wildcardMatcher(query) {
			const q = String(query || "");
			if (!q) return () => true;
			const caseSensitive = !ignoreCase.value;
			if (!q.includes("*") && !q.includes("?")) {
				const needle = caseSensitive ? q : q.toLowerCase();
				return (name) => {
					const value = String(name || "");
					return (caseSensitive ? value : value.toLowerCase()).includes(needle);
				};
			}
			let pattern = "^";
			for (const ch of q) if (ch === "*") pattern += ".*";
			else if (ch === "?") pattern += ".";
			else pattern += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
			pattern += "$";
			let rx;
			try {
				rx = new RegExp(pattern, caseSensitive ? "" : "i");
			} catch (e) {
				return () => false;
			}
			return (name) => rx.test(String(name || ""));
		}
		const filteredEntries = __mf_80(() => {
			const matcher = wildcardMatcher(search.value.trim());
			const list = entries.value.filter((entry) => matcher(entry.name));
			const dirFirst = (a, b) => {
				if (a.type === b.type) return 0;
				return a.type === "dir" ? -1 : 1;
			};
			const cmp = (a, b) => {
				const d = dirFirst(a, b);
				if (d !== 0) return d;
				let result = 0;
				if (sortKey.value === "size") result = (Number(a.size) || 0) - (Number(b.size) || 0);
				else if (sortKey.value === "time") result = String(a.mtime || "").localeCompare(String(b.mtime || ""));
				else result = String(a.name || "").localeCompare(String(b.name || ""), "zh-CN", {
					numeric: true,
					sensitivity: "base"
				});
				if (result === 0) result = String(a.name || "").localeCompare(String(b.name || ""), "zh-CN", { numeric: true });
				return sortOrder.value === "asc" ? result : -result;
			};
			return list.slice().sort(cmp);
		});
		const displayedEntries = __mf_80(() => filteredEntries.value.slice(0, displayLimit.value));
		const hasMoreEntries = __mf_80(() => filteredEntries.value.length > displayLimit.value);
		const selectableEntries = __mf_80(() => displayedEntries.value.filter((e) => e.type === "dir" || e.type === "file" && e.is_media));
		const allVisibleSelected = __mf_80(() => {
			if (!selectableEntries.value.length) return false;
			return selectableEntries.value.every((e) => selected.value.includes(e.path));
		});
		const selectionCount = __mf_80(() => selected.value.length);
		const treeItems = __mf_80(() => {
			const out = [];
			const walk = (parent, level) => {
				for (const dir of treeChildren[parent] || []) {
					out.push({
						...dir,
						level
					});
					if (treeExpanded.has(dir.path)) walk(dir.path, level + 1);
				}
			};
			walk("/", 0);
			return out;
		});
		function formatTime(value) {
			if (!value) return "—";
			return String(value).replace("T", " ").slice(0, 16);
		}
		const STATUS_LABELS = {
			ready: "可改名",
			unrecognized: "未识别",
			same: "名称已规范",
			error: "错误"
		};
		function statusLabel(status) {
			return STATUS_LABELS[status] || status || "未知";
		}
		function itemStatusKey(item) {
			if (item && item.needs_review && canRenameNow(item)) return "unrecognized";
			if (item && item.status === "same" && canRenameNow(item)) return "ready";
			return item && item.status || "error";
		}
		function itemStatusText(item) {
			if (item && item._renamed) return "已改名";
			if (item && item.needs_review && canRenameNow(item)) return "需确认差异";
			if (item && item.status === "same" && canRenameNow(item)) return "手动改名";
			return statusLabel(item && item.status);
		}
		function showValue(value) {
			if (value === null || value === void 0 || value === "") return "";
			if (typeof value === "boolean") return value ? "是" : "否";
			if (Array.isArray(value)) return value.length ? value.join(" / ") : "";
			return String(value);
		}
		function recognitionLine(r) {
			if (!r) return "未识别";
			const parts = [];
			if (r.title) parts.push(r.title);
			if (r.year) parts.push(`(${r.year})`);
			if (r.type) parts.push(r.type);
			if (r.season_episode) parts.push(r.season_episode);
			else {
				if (r.season !== null && r.season !== void 0) parts.push(`S${String(r.season).padStart(2, "0")}`);
				if (r.episode !== null && r.episode !== void 0) parts.push(`E${String(r.episode).padStart(2, "0")}`);
			}
			if (r.tmdb_id) parts.push(`TMDB ${r.tmdb_id}`);
			return parts.length ? parts.join(" · ") : "未识别";
		}
		function recognitionAlt(r) {
			if (!r) return "";
			const list = [r.en_title, r.original_title].filter(Boolean);
			return Array.from(new Set(list)).filter((x) => x !== r.title).join(" / ");
		}
		function tmdbUrl(recognition) {
			if (!recognition) return "";
			const id = recognition.tmdb_id;
			if (id === null || id === void 0 || id === "") return "";
			return `https://www.themoviedb.org/${recognition.type === "电视剧" ? "tv" : "movie"}/${encodeURIComponent(String(id))}?language=zh-CN`;
		}
		async function loadDirectory(target) {
			if (browsing.value) return;
			browsing.value = true;
			browseError.value = "";
			closeRowMenu();
			pathEditing.value = false;
			displayLimit.value = 200;
			lastSelectedIndex = -1;
			try {
				const data = await client.value.get("browse", target ? { path: target } : void 0);
				currentPath.value = data && data.path || target || "/";
				parentPath.value = data && data.parent ? data.parent : null;
				entries.value = data && Array.isArray(data.entries) ? data.entries : [];
				totalEntries.value = data && data.total !== void 0 ? data.total : entries.value.length;
				truncated.value = !!(data && data.truncated);
				search.value = "";
				jumpPath.value = currentPath.value;
				const validPaths = new Set(entries.value.filter((e) => e.type === "file" && e.is_media).map((e) => e.path));
				selected.value = selected.value.filter((p) => validPaths.has(p));
				if (showTree.value) revealTreePath(currentPath.value);
			} catch (e) {
				browseError.value = errText(e);
				notify("error", "读取目录失败：" + browseError.value);
			} finally {
				browsing.value = false;
			}
		}
		function goParent() {
			if (parentPath.value) loadDirectory(parentPath.value);
		}
		function submitJump() {
			const p = jumpPath.value.trim();
			if (!p) {
				notify("warning", "请输入服务器上的绝对路径");
				return;
			}
			pathEditing.value = false;
			loadDirectory(p);
		}
		function togglePathEditing() {
			pathEditing.value = !pathEditing.value;
			if (pathEditing.value) jumpPath.value = currentPath.value;
			else jumpPath.value = currentPath.value;
		}
		function cancelPathEditing() {
			pathEditing.value = false;
			jumpPath.value = currentPath.value;
		}
		function toggleSelect(entry, shiftKey = false) {
			if (!entry || !(entry.type === "dir" || entry.type === "file" && entry.is_media)) return;
			const visible = selectableEntries.value;
			const index = visible.findIndex((e) => e.path === entry.path);
			const targetSelected = !selected.value.includes(entry.path);
			const next = new Set(selected.value);
			if (shiftKey && lastSelectedIndex >= 0 && index >= 0) {
				const start = Math.min(lastSelectedIndex, index);
				const end = Math.max(lastSelectedIndex, index);
				for (let i = start; i <= end; i += 1) {
					const item = visible[i];
					if (!item) continue;
					if (targetSelected) next.add(item.path);
					else next.delete(item.path);
				}
			} else if (targetSelected) next.add(entry.path);
			else next.delete(entry.path);
			selected.value = Array.from(next);
			lastSelectedIndex = index;
		}
		function toggleSelectAll() {
			const visible = selectableEntries.value.map((e) => e.path);
			if (!visible.length) return;
			if (allVisibleSelected.value) {
				const remove = new Set(visible);
				selected.value = selected.value.filter((p) => !remove.has(p));
			} else {
				const merged = /* @__PURE__ */ new Set([...selected.value, ...visible]);
				selected.value = Array.from(merged);
			}
		}
		function clearSelection() {
			selected.value = [];
			lastSelectedIndex = -1;
		}
		function toggleSelectMode() {
			if (selectMode.value) {
				selectMode.value = false;
				clearSelection();
			} else {
				selectMode.value = true;
				lastSelectedIndex = -1;
			}
		}
		function handleRowClick(entry, event) {
			if (!entry) return;
			if (selectMode.value && (entry.type === "dir" || entry.type === "file" && entry.is_media)) {
				toggleSelect(entry, !!(event && event.shiftKey));
				return;
			}
			if (entry.type === "dir") {
				loadDirectory(entry.path);
				return;
			}
			if (entry.type === "file" && entry.is_media) openFile(entry);
		}
		function onSearchInput() {
			displayLimit.value = 200;
			lastSelectedIndex = -1;
		}
		function toggleSort(key) {
			if (sortKey.value === key) sortOrder.value = sortOrder.value === "asc" ? "desc" : "asc";
			else {
				sortKey.value = key;
				sortOrder.value = "asc";
			}
			displayLimit.value = 200;
			lastSelectedIndex = -1;
		}
		function sortIcon(key) {
			return sortKey.value === key && sortOrder.value === "desc" ? "mdi-arrow-down" : "mdi-arrow-up";
		}
		function loadMoreEntries() {
			displayLimit.value += 200;
		}
		function fileIcon(entry) {
			if (entry && entry.type === "dir") return "mdi-folder";
			const name = String(entry && entry.name || "");
			const dot = name.lastIndexOf(".");
			const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
			if (FILE_ICONS[ext]) return FILE_ICONS[ext];
			return entry && entry.is_media ? "mdi-file-video-outline" : "mdi-file-outline";
		}
		function fileSizeText(entry) {
			if (!entry || entry.type !== "file") return "";
			return formatSize(entry.size) || "";
		}
		async function loadTreeChildren(path) {
			if (treeChildren[path] || treeLoading[path]) return;
			treeLoading[path] = true;
			try {
				const data = await client.value.get("browse", { path });
				treeChildren[path] = (data && Array.isArray(data.entries) ? data.entries : []).filter((entry) => entry.type === "dir");
			} catch (e) {
				treeChildren[path] = [];
			} finally {
				delete treeLoading[path];
			}
		}
		async function revealTreePath(path) {
			if (!showTree.value) return;
			const parts = String(path || "/").split("/").filter(Boolean);
			treeExpanded.add("/");
			await loadTreeChildren("/");
			let acc = "";
			for (let i = 0; i < parts.length - 1; i += 1) {
				acc += "/" + parts[i];
				treeExpanded.add(acc);
				await loadTreeChildren(acc);
			}
		}
		async function toggleTree() {
			showTree.value = !showTree.value;
			if (showTree.value) await revealTreePath(currentPath.value);
		}
		async function toggleTreeNode(dir) {
			if (!dir || dir.type !== "dir") return;
			const path = dir.path;
			if (treeExpanded.has(path)) {
				treeExpanded.delete(path);
				return;
			}
			treeExpanded.add(path);
			await loadTreeChildren(path);
			if (!(treeChildren[path] || []).length) treeExpanded.delete(path);
		}
		function navigateTreeRoot() {
			loadDirectory("/");
		}
		function closeRowMenu() {
			rowMenu.open = false;
			rowMenu.entry = null;
		}
		function openRowMenu(entry, event) {
			if (rowMenu.open && rowMenu.entry && rowMenu.entry.path === entry.path) {
				closeRowMenu();
				return;
			}
			const rect = event.currentTarget.getBoundingClientRect();
			const menuWidth = 172;
			const menuHeight = 46;
			const padding = 8;
			let left = rect.right - menuWidth;
			left = Math.max(padding, Math.min(left, window.innerWidth - menuWidth - padding));
			let top = rect.bottom + 4;
			if (top + menuHeight > window.innerHeight - padding) top = Math.max(padding, rect.top - menuHeight - 4);
			Object.assign(rowMenu, {
				open: true,
				entry,
				left,
				top
			});
		}
		function menuActionDisabled(entry) {
			return !entry || entry.type === "file" && !entry.is_media;
		}
		function runRowMenuAction() {
			const entry = rowMenu.entry;
			closeRowMenu();
			if (!entry) return;
			if (entry.type === "dir") previewDirectoryPath(entry.path);
			else if (entry.is_media) openFile(entry);
		}
		function onDocumentKeydown(event) {
			if (event.key === "Escape") {
				closeRowMenu();
				if (pathEditing.value) cancelPathEditing();
			}
		}
		__mf_126(async () => {
			document.addEventListener("click", closeRowMenu);
			document.addEventListener("keydown", onDocumentKeydown);
			window.addEventListener("resize", closeRowMenu);
			window.addEventListener("scroll", closeRowMenu, true);
			await loadDirectory();
		});
		const modalOpen = __mf_45(false);
		const preview = __mf_45(null);
		const previewLoading = __mf_45(false);
		const previewError = __mf_45("");
		const previewLabel = __mf_45("");
		const renamedAny = __mf_45(false);
		const renamingPath = __mf_45("");
		const batchRenaming = __mf_45(false);
		const batchState = __mf_43({
			done: 0,
			total: 0
		});
		const candState = __mf_43({});
		const editState = __mf_43({});
		const batch = __mf_43({
			jobId: "",
			tmdbId: "",
			options: null,
			loadingOptions: false,
			optionsError: "",
			episodeGroupId: "",
			groupSeason: null,
			season: null,
			baselinePath: "",
			shared: {
				edition: "",
				web_source: "",
				resource_type: "",
				remux: false,
				release_group: ""
			},
			busy: false,
			error: "",
			applied: false,
			appliedInfo: null,
			showConflict: false,
			conflictAnalysis: null
		});
		let batchJobId = "";
		const dirView = __mf_43({
			page: 1,
			pageSize: 20,
			query: "",
			status: "all",
			expanded: ""
		});
		let jobTimer = null;
		let currentJobId = "";
		let previousBodyOverflow = null;
		function lockBodyScroll() {
			if (previousBodyOverflow !== null) return;
			previousBodyOverflow = document.body.style.overflow || "";
			document.body.style.overflow = "hidden";
		}
		function unlockBodyScroll() {
			if (previousBodyOverflow === null) return;
			document.body.style.overflow = previousBodyOverflow;
			previousBodyOverflow = null;
		}
		function clearCandidateStates() {
			for (const key of Object.keys(candState)) delete candState[key];
		}
		function clearEditStates() {
			for (const key of Object.keys(editState)) delete editState[key];
		}
		function resetDirView() {
			dirView.page = 1;
			dirView.query = "";
			dirView.status = "all";
			dirView.expanded = "";
		}
		function stopJobPolling() {
			if (jobTimer) {
				clearTimeout(jobTimer);
				jobTimer = null;
			}
			currentJobId = "";
		}
		function scheduleJobPoll(jobId, delay = 800) {
			if (jobId !== currentJobId) return;
			jobTimer = setTimeout(async () => {
				jobTimer = null;
				if (jobId !== currentJobId) return;
				try {
					const snap = await client.value.get("preview_job", { id: jobId });
					if (jobId !== currentJobId) return;
					preview.value = snap || {};
					syncBatchDefaults();
					if (snap && snap.state === "running") scheduleJobPoll(jobId);
					else if (snap && snap.state === "error") {
						previewError.value = snap.error || "预览任务失败";
						notify("error", previewError.value);
					}
				} catch (e) {
					if (jobId !== currentJobId) return;
					previewError.value = "读取预览进度失败：" + errText(e);
					notify("error", previewError.value);
				}
			}, delay);
		}
		async function beginPreview(requestFactory, label, fresh = true) {
			stopJobPolling();
			modalOpen.value = true;
			lockBodyScroll();
			previewLoading.value = true;
			previewError.value = "";
			preview.value = null;
			previewLabel.value = label || "";
			if (fresh) {
				renamedAny.value = false;
				clearCandidateStates();
			}
			resetDirView();
			try {
				const data = await requestFactory();
				clearEditStates();
				preview.value = data || {};
				syncBatchDefaults();
				if (data && data.job_id && data.state === "running") {
					currentJobId = data.job_id;
					scheduleJobPoll(data.job_id);
				}
			} catch (e) {
				previewError.value = errText(e);
				notify("error", "预览失败：" + previewError.value);
			} finally {
				previewLoading.value = false;
			}
		}
		async function previewSinglePath(path, candidate = null, fresh = true) {
			const body = { path };
			if (candidate) body.candidate = candidate;
			return beginPreview(() => client.value.post("preview", body), path, fresh);
		}
		async function reviseItem(item, options = {}) {
			const body = { path: item.path };
			if (options.candidate) body.candidate = { ...options.candidate };
			if (Object.prototype.hasOwnProperty.call(options, "overrides")) body.overrides = { ...options.overrides };
			if (options.reset_correction) body.reset_correction = true;
			return beginPreview(() => client.value.post("preview", body), item.path, false);
		}
		function makeEditState(item) {
			const r = item && item.recognized || {};
			const p = item && item.provenance || {};
			const type = r.type === "电视剧" ? "电视剧" : "电影";
			return {
				open: true,
				busy: false,
				error: "",
				tmdbId: r.tmdb_id !== null && r.tmdb_id !== void 0 ? String(r.tmdb_id) : "",
				tmdbType: r.type === "电视剧" || r.type === "电影" ? r.type : "auto",
				fields: {
					title: r.title || "",
					original_title: r.original_title || "",
					en_title: r.en_title || "",
					original_language: r.original_language || "",
					year: r.year !== null && r.year !== void 0 ? String(r.year) : "",
					type,
					season: r.season !== null && r.season !== void 0 ? String(r.season) : "",
					episode: r.episode !== null && r.episode !== void 0 ? String(r.episode) : "",
					edition: p.edition || "",
					web_source: p.web_source || "",
					resource_type: p.resource_type || "",
					remux: !!p.remux,
					revision: p.revision || "",
					release_group: p.release_group || ""
				}
			};
		}
		function toggleCorrection(item) {
			if (!editState[item.path]) editState[item.path] = makeEditState(item);
			else editState[item.path].open = !editState[item.path].open;
			if (editState[item.path].open) editState[item.path].error = "";
		}
		function resetEditForm(item) {
			const st = editState[item.path];
			if (!st) return;
			const fresh = makeEditState(item);
			Object.assign(st, fresh, { open: true });
		}
		async function applyTmdbId(item) {
			const st = editState[item.path] || makeEditState(item);
			editState[item.path] = st;
			if (st.busy) return;
			const id = String(st.tmdbId || "").trim();
			if (!/^\d+$/.test(id)) {
				st.error = "TMDB ID 必须是纯数字，例如 226145";
				return;
			}
			const candidate = {
				media_source: "themoviedb",
				media_id: id
			};
			if (st.tmdbType === "电影" || st.tmdbType === "电视剧") candidate.type = st.tmdbType;
			st.busy = true;
			st.error = "";
			try {
				await reviseItem(item, {
					candidate,
					overrides: {}
				});
			} finally {
				st.busy = false;
			}
		}
		async function applyManualFields(item) {
			const st = editState[item.path] || makeEditState(item);
			editState[item.path] = st;
			if (st.busy) return;
			const f = st.fields || {};
			const current = {
				title: String(f.title || "").trim(),
				original_title: String(f.original_title || "").trim(),
				en_title: String(f.en_title || "").trim(),
				original_language: String(f.original_language || "").trim(),
				year: String(f.year || "").trim(),
				type: f.type === "电视剧" ? "电视剧" : "电影",
				season: String(f.season || "").trim(),
				episode: String(f.episode || "").trim(),
				edition: String(f.edition || "").trim(),
				web_source: String(f.web_source || "").trim(),
				resource_type: String(f.resource_type || "").trim(),
				remux: !!f.remux,
				revision: String(f.revision || "").trim(),
				release_group: String(f.release_group || "").trim()
			};
			const base = makeEditState(item).fields;
			const overrides = {};
			for (const key of Object.keys(current)) {
				const oldValue = typeof base[key] === "boolean" ? !!base[key] : String(base[key] || "").trim();
				const newValue = current[key];
				if (newValue !== oldValue || !item.recognized && key === "type") overrides[key] = newValue;
			}
			for (const [key, value] of Object.entries(item.applied_overrides || {})) if (!Object.prototype.hasOwnProperty.call(overrides, key)) overrides[key] = value;
			if (!Object.keys(overrides).length) {
				st.error = "没有修改任何字段";
				return;
			}
			st.busy = true;
			st.error = "";
			try {
				await reviseItem(item, {
					candidate: item.applied_candidate ? { ...item.applied_candidate } : void 0,
					overrides
				});
			} finally {
				st.busy = false;
			}
		}
		async function resetAutoRecognition(item) {
			const st = editState[item.path];
			if (st && st.busy) return;
			if (st) {
				st.busy = true;
				st.error = "";
			}
			try {
				await reviseItem(item, { reset_correction: true });
			} finally {
				if (st) st.busy = false;
			}
		}
		function effectiveNewName(item) {
			if (!item) return "";
			return item._manual_name !== void 0 ? item._manual_name : item.new_name || "";
		}
		function setManualName(item, event) {
			item._manual_name = event.target.value;
			delete item._renameError;
		}
		function resetManualName(item) {
			delete item._manual_name;
			delete item._renameError;
		}
		function manualNameError(item) {
			const name = String(effectiveNewName(item) || "").trim();
			if (!name) return "新文件名不能为空";
			if (/[\\/]/.test(name) || name === "." || name === ".." || name.includes("\0")) return "新文件名不能包含路径分隔符";
			const ext = String(item.ext || "");
			if (ext && !name.toLowerCase().endsWith(ext.toLowerCase())) return `必须保留原扩展名 ${ext}`;
			if (name === item.old_name) return "与当前文件名相同，无需改名";
			return "";
		}
		function canRenameNow(item) {
			if (!item || !item.preview_token || item._renamed) return false;
			return !manualNameError(item);
		}
		const batchAnalysis = __mf_80(() => batch.conflictAnalysis || preview.value && preview.value.batch_analysis || null);
		function fillBatchSharedFromItem(item) {
			const prov = item && item.provenance || {};
			batch.shared.edition = prov.edition || "";
			batch.shared.web_source = prov.web_source || "";
			batch.shared.resource_type = prov.resource_type || "";
			batch.shared.remux = !!prov.remux;
			batch.shared.release_group = prov.release_group || "";
		}
		function syncBatchDefaults() {
			const p = preview.value;
			if (!p || p.mode === "file" || p.state !== "done" || !Array.isArray(p.items) || !p.items.length || !p.job_id) return;
			if (batchJobId === p.job_id && batch.jobId === p.job_id) return;
			batchJobId = p.job_id;
			batch.jobId = p.job_id;
			batch.options = null;
			batch.loadingOptions = false;
			batch.optionsError = "";
			batch.episodeGroupId = "";
			batch.groupSeason = null;
			batch.season = null;
			batch.busy = false;
			batch.error = "";
			batch.applied = false;
			batch.appliedInfo = null;
			batch.showConflict = false;
			batch.conflictAnalysis = null;
			const baseline = p.items[0];
			batch.baselinePath = baseline.path || "";
			fillBatchSharedFromItem(baseline);
			const rec = baseline.recognized || {};
			batch.tmdbId = rec.tmdb_id !== null && rec.tmdb_id !== void 0 ? String(rec.tmdb_id) : "";
			if (rec.season !== null && rec.season !== void 0) batch.season = Number(rec.season);
			else batch.season = 1;
		}
		function onBaselineChange() {
			const item = (preview.value && preview.value.items || []).find((it) => it.path === batch.baselinePath);
			if (!item) return;
			fillBatchSharedFromItem(item);
			const rec = item.recognized || {};
			if (rec.tmdb_id !== null && rec.tmdb_id !== void 0) {
				batch.tmdbId = String(rec.tmdb_id);
				batch.options = null;
				batch.optionsError = "";
				batch.episodeGroupId = "";
				batch.groupSeason = null;
			}
			batch.applied = false;
			batch.showConflict = false;
			batch.error = "";
		}
		function onBatchInput() {
			batch.applied = false;
			batch.showConflict = false;
			batch.error = "";
		}
		async function loadTvOptions(options = {}) {
			if (batch.loadingOptions) return;
			const id = String(batch.tmdbId || "").trim();
			if (!/^\d+$/.test(id)) {
				batch.optionsError = "请输入纯数字的 TMDB 电视剧 ID";
				return;
			}
			batch.loadingOptions = true;
			batch.optionsError = "";
			batch.error = "";
			try {
				const body = { tmdb_id: id };
				if (batch.episodeGroupId) body.episode_group_id = batch.episodeGroupId;
				const data = await client.value.post("tv_options", body);
				batch.options = data || {};
				const groups = Array.isArray(data && data.episode_groups) ? data.episode_groups : [];
				if (batch.episodeGroupId && !groups.some((g) => String(g.id) === String(batch.episodeGroupId))) {
					batch.episodeGroupId = "";
					batch.groupSeason = null;
				}
				const seasons = Array.isArray(data && data.seasons) ? data.seasons : [];
				if (batch.episodeGroupId) {
					const groupSeasons = Array.isArray(data && data.group_seasons) ? data.group_seasons : [];
					if (!groupSeasons.length) batch.groupSeason = null;
					else {
						let chosen = groupSeasons.find((g) => Number(g.order) === Number(batch.groupSeason));
						if (!chosen) {
							chosen = groupSeasons[0];
							batch.groupSeason = Number(chosen.order);
						}
						if (options.selectDefaultSeason || batch.season === null || batch.season === void 0) {
							if (chosen.default_season !== null && chosen.default_season !== void 0) batch.season = Number(chosen.default_season);
							else batch.season = Number(chosen.order);
						}
					}
				} else {
					batch.groupSeason = null;
					if (options.selectDefaultSeason || batch.season === null || batch.season === void 0 || !seasons.some((s) => Number(s.season_number) === Number(batch.season))) {
						const normal = seasons.find((s) => Number(s.season_number) > 0) || seasons[0];
						if (normal) batch.season = Number(normal.season_number);
					}
				}
				batch.applied = false;
				batch.showConflict = false;
			} catch (e) {
				batch.optionsError = errText(e);
				batch.error = batch.optionsError;
			} finally {
				batch.loadingOptions = false;
			}
		}
		async function onBatchGroupChange() {
			batch.applied = false;
			batch.showConflict = false;
			batch.error = "";
			if (!batch.options) return;
			if (batch.episodeGroupId) {
				batch.groupSeason = null;
				await loadTvOptions({ selectDefaultSeason: true });
				return;
			}
			batch.groupSeason = null;
			const seasons = Array.isArray(batch.options.seasons) ? batch.options.seasons : [];
			if (!seasons.some((s) => Number(s.season_number) === Number(batch.season))) {
				const normal = seasons.find((s) => Number(s.season_number) > 0) || seasons[0];
				if (normal) batch.season = Number(normal.season_number);
			}
		}
		function onGroupSeasonChange() {
			batch.applied = false;
			batch.showConflict = false;
			batch.error = "";
			const chosen = (batch.options && batch.options.group_seasons || []).find((g) => Number(g.order) === Number(batch.groupSeason));
			if (!chosen) return;
			if (chosen.default_season !== null && chosen.default_season !== void 0) batch.season = Number(chosen.default_season);
			else batch.season = Number(chosen.order);
		}
		async function applyBatch(confirm = false) {
			const p = preview.value;
			if (!p || !p.job_id || batch.busy) return;
			const id = String(batch.tmdbId || "").trim();
			if (!/^\d+$/.test(id)) {
				batch.error = "请输入纯数字的 TMDB 电视剧 ID";
				return;
			}
			if (batch.season === null || batch.season === void 0 || batch.season === "" || Number.isNaN(Number(batch.season)) || Number(batch.season) < 0) {
				batch.error = "请选择或填写非负整数输出季号";
				return;
			}
			if (batch.episodeGroupId && (batch.groupSeason === null || batch.groupSeason === void 0 || batch.groupSeason === "" || Number.isNaN(Number(batch.groupSeason)))) {
				batch.error = "请选择剧集组内的季";
				return;
			}
			if (!batch.options || String(batch.options.tmdb_id) !== id || batch.episodeGroupId && !Array.isArray(batch.options.group_seasons)) {
				await loadTvOptions({ selectDefaultSeason: true });
				if (batch.optionsError) return;
			}
			batch.busy = true;
			batch.error = "";
			try {
				const data = await client.value.post("batch_apply", {
					job_id: p.job_id,
					tmdb_id: Number(id),
					season: Number(batch.season),
					episode_group_id: batch.episodeGroupId || null,
					group_season: batch.episodeGroupId ? Number(batch.groupSeason) : null,
					baseline_path: batch.baselinePath || void 0,
					shared_provenance: {
						edition: String(batch.shared.edition || "").trim(),
						web_source: String(batch.shared.web_source || "").trim(),
						resource_type: String(batch.shared.resource_type || "").trim(),
						remux: !!batch.shared.remux,
						release_group: String(batch.shared.release_group || "").trim()
					},
					confirm_cross_season: !!confirm
				});
				if (data && data.requires_confirmation) {
					batch.conflictAnalysis = data.batch_analysis || batchAnalysis.value;
					batch.showConflict = true;
					batch.applied = false;
					return;
				}
				preview.value = data || {};
				batch.applied = true;
				batch.appliedInfo = data && data.batch_applied ? data.batch_applied : null;
				batch.showConflict = false;
				batch.conflictAnalysis = null;
				batch.error = "";
			} catch (e) {
				batch.error = errText(e);
				notify("error", "应用批次基准失败：" + batch.error);
			} finally {
				batch.busy = false;
			}
		}
		async function continueBatchUnified() {
			if (batch.busy) return;
			batch.showConflict = false;
			await applyBatch(true);
		}
		function splitBatchInstead() {
			batch.showConflict = false;
			batch.error = "";
			notify("info", "已取消统一应用；请关闭弹窗后缩小选择范围，只保留同一季或同一制作组的剧集再预览。");
			closeModal();
		}
		function batchMappingLabel(item) {
			if (!item || !item.batch_applied) return "";
			const pad = (v) => String(v).padStart(2, "0");
			const ss = item.batch_source_season;
			const se = item.batch_source_episode;
			const ts = item.batch_target_season;
			const te = item.batch_target_episode;
			return `${ss !== null && ss !== void 0 && se !== null && se !== void 0 ? `S${pad(ss)}E${pad(se)}` : se !== null && se !== void 0 ? `E${pad(se)}` : "?"} → ${ts !== null && ts !== void 0 && te !== null && te !== void 0 ? `S${pad(ts)}E${pad(te)}` : "?"}`;
		}
		function openFile(entry) {
			if (!entry || entry.type !== "file") return;
			if (!entry.is_media) {
				notify("warning", "不是受支持的媒体文件");
				return;
			}
			previewSinglePath(entry.path);
		}
		function previewSelected() {
			const paths = selected.value.slice();
			if (!paths.length) return;
			beginPreview(() => client.value.post("preview_selected", { paths }), `已选择 ${paths.length} 项`, true);
		}
		function previewDirectoryPath(path) {
			if (!path) return;
			beginPreview(() => client.value.post("preview", { path }), path, true);
		}
		function closeModal() {
			stopJobPolling();
			unlockBodyScroll();
			modalOpen.value = false;
			preview.value = null;
			previewError.value = "";
			if (renamedAny.value) {
				selected.value = [];
				selectMode.value = false;
				renamedAny.value = false;
				if (currentPath.value) loadDirectory(currentPath.value);
			}
		}
		const isJobRunning = __mf_80(() => !!(preview.value && preview.value.state === "running"));
		const isMultiMode = __mf_80(() => !!(preview.value && preview.value.mode !== "file"));
		const previewModeLabel = __mf_80(() => {
			const mode = preview.value && preview.value.mode;
			if (mode === "file") return "单文件";
			if (mode === "selection") return "多选";
			if (mode === "directory") return "整目录递归";
			return "";
		});
		const jobPercent = __mf_80(() => {
			const p = preview.value || {};
			const total = Number(p.total || 0);
			const done = Number(p.processed || 0);
			if (!total) return 0;
			return Math.max(0, Math.min(100, Math.round(done * 100 / total)));
		});
		const previewSummary = __mf_80(() => {
			const p = preview.value || {};
			const items = p && Array.isArray(p.items) ? p.items : [];
			return {
				total: p.total !== void 0 && p.total !== null ? p.total : items.length,
				ready: items.filter((x) => canRenameNow(x) && !x.needs_review).length,
				review: items.filter((x) => canRenameNow(x) && x.needs_review).length,
				unrecognized: items.filter((x) => x.status === "unrecognized").length,
				same: items.filter((x) => x.status === "same" && !canRenameNow(x)).length,
				error: items.filter((x) => x.status === "error").length,
				renamed: items.filter((x) => x._renamed).length,
				warning_count: items.reduce((n, x) => n + (x.warnings && x.warnings.length || 0), 0)
			};
		});
		const dirStatusCounts = __mf_80(() => {
			const items = preview.value && preview.value.items || [];
			const counts = {
				all: items.length,
				ready: 0,
				review: 0,
				unrecognized: 0,
				same: 0,
				error: 0
			};
			for (const item of items) if (canRenameNow(item) && item.needs_review) counts.review += 1;
			else if (canRenameNow(item)) counts.ready += 1;
			else if (item.status === "same") counts.same += 1;
			else if (item.status === "unrecognized") counts.unrecognized += 1;
			else if (item.status === "error") counts.error += 1;
			return counts;
		});
		const filteredItems = __mf_80(() => {
			const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : [];
			if (!isMultiMode.value) return items;
			const q = dirView.query.trim().toLowerCase();
			return items.filter((it) => {
				if (dirView.status === "ready" && (!canRenameNow(it) || it.needs_review)) return false;
				if (dirView.status === "review" && (!canRenameNow(it) || !it.needs_review)) return false;
				if (dirView.status === "same" && (it.status !== "same" || canRenameNow(it))) return false;
				if ((dirView.status === "unrecognized" || dirView.status === "error") && it.status !== dirView.status) return false;
				if (!q) return true;
				return [
					it.old_name,
					it.new_name,
					effectiveNewName(it),
					it.path
				].some((v) => String(v || "").toLowerCase().includes(q));
			});
		});
		const pageCount = __mf_80(() => {
			if (!isMultiMode.value) return 1;
			return Math.max(1, Math.ceil(filteredItems.value.length / dirView.pageSize));
		});
		const currentPage = __mf_80(() => Math.min(Math.max(1, dirView.page), pageCount.value));
		const displayedItems = __mf_80(() => {
			if (!isMultiMode.value) return preview.value && preview.value.items || [];
			const start = (currentPage.value - 1) * dirView.pageSize;
			return filteredItems.value.slice(start, start + dirView.pageSize);
		});
		const readyItems = __mf_80(() => {
			return (preview.value && Array.isArray(preview.value.items) ? preview.value.items : []).filter((x) => canRenameNow(x) && !x.needs_review);
		});
		function itemNumber(item) {
			const idx = (preview.value && preview.value.items || []).indexOf(item);
			return idx >= 0 ? idx + 1 : "?";
		}
		function setDirFilter(status) {
			dirView.status = status;
			dirView.page = 1;
			dirView.expanded = "";
		}
		function onDirSearch() {
			dirView.page = 1;
			dirView.expanded = "";
		}
		function onDirPageSize() {
			dirView.page = 1;
			dirView.expanded = "";
		}
		function goDirPage(delta) {
			dirView.page = Math.min(Math.max(1, currentPage.value + delta), pageCount.value);
			dirView.expanded = "";
		}
		function isDetailOpen(item) {
			return dirView.expanded === item.path;
		}
		function onItemToggle(item, event) {
			if (event.target.open) dirView.expanded = item.path;
			else if (dirView.expanded === item.path) dirView.expanded = "";
		}
		function ensureCand(path) {
			if (!candState[path]) candState[path] = {
				open: false,
				query: "",
				loading: false,
				searched: false,
				error: "",
				list: []
			};
			return candState[path];
		}
		async function searchCandidates(item) {
			const st = ensureCand(item.path);
			st.loading = true;
			st.error = "";
			try {
				const data = await client.value.post("candidates", {
					path: item.path,
					query: st.query || ""
				});
				st.list = data && Array.isArray(data.candidates) ? data.candidates : [];
				if (data && data.query !== void 0) st.query = data.query || st.query;
				st.searched = true;
			} catch (e) {
				st.error = errText(e);
				notify("error", "搜索候选失败：" + st.error);
			} finally {
				st.loading = false;
			}
		}
		async function toggleCandidates(item) {
			const st = ensureCand(item.path);
			if (st.open) {
				st.open = false;
				return;
			}
			st.open = true;
			await searchCandidates(item);
		}
		function candidateAlt(c) {
			if (!c) return "";
			return Array.from(new Set([c.en_title, c.original_title].filter(Boolean))).join(" / ");
		}
		function candidateKey(c, i) {
			return `${c.media_source || ""}-${c.media_id || ""}-${c.tmdb_id || ""}-${i}`;
		}
		async function useCandidate(item, candidate) {
			const source = candidate.media_source || candidate.mediaSource || "themoviedb";
			const id = candidate.media_id !== void 0 && candidate.media_id !== null ? candidate.media_id : candidate.tmdb_id !== void 0 && candidate.tmdb_id !== null ? candidate.tmdb_id : "";
			const st = ensureCand(item.path);
			st.open = false;
			const candidateBody = {
				media_source: String(source),
				media_id: String(id)
			};
			if (candidate.type) candidateBody.type = candidate.type;
			await reviseItem(item, {
				candidate: candidateBody,
				overrides: {}
			});
		}
		async function confirmRename(item, opts = {}) {
			const silent = !!opts.silent;
			if (!item || !canRenameNow(item)) return false;
			if (renamingPath.value || batchRenaming.value && !silent) return false;
			renamingPath.value = item.path;
			try {
				const requestedName = String(effectiveNewName(item) || "").trim();
				const data = await client.value.post("rename", {
					path: item.path,
					preview_token: item.preview_token,
					new_name: requestedName
				});
				const actualName = data && data.new_name || requestedName;
				item.new_name = actualName;
				delete item._manual_name;
				item._renamed = true;
				item.preview_token = "";
				delete item._renameError;
				renamedAny.value = true;
				if (!silent) {
					notify("success", `已改名：${actualName}`);
					emit("changed");
				}
				return true;
			} catch (e) {
				const message = errText(e);
				item._renameError = message;
				if (!silent) notify("error", "改名失败：" + message);
				return false;
			} finally {
				if (renamingPath.value === item.path) renamingPath.value = "";
			}
		}
		async function confirmAllReady() {
			if (batchRenaming.value || isJobRunning.value) return;
			const items = readyItems.value.slice();
			if (!items.length) return;
			batchRenaming.value = true;
			batchState.done = 0;
			batchState.total = items.length;
			let success = 0;
			let failed = 0;
			try {
				for (const item of items) {
					if (await confirmRename(item, { silent: true })) success += 1;
					else failed += 1;
					batchState.done += 1;
				}
				if (success) {
					notify(failed ? "warning" : "success", failed ? `改名完成：成功 ${success} 项，失败 ${failed} 项` : `已改名 ${success} 项`);
					emit("changed");
				} else if (failed) {
					const firstError = items.find((x) => x._renameError && x._renameError) || {};
					notify("error", `改名失败 ${failed} 项：${firstError._renameError || "请重试"}`);
				}
			} finally {
				batchRenaming.value = false;
			}
		}
		__expose({
			refresh: () => {
				if (currentPath.value) return loadDirectory(currentPath.value);
			},
			openRecord: (payload) => {
				const path = payload && typeof payload === "object" ? payload.path : payload;
				if (!path) return;
				return previewSinglePath(String(path), null, true);
			}
		});
		__mf_122(() => {
			document.removeEventListener("click", closeRowMenu);
			document.removeEventListener("keydown", onDocumentKeydown);
			window.removeEventListener("resize", closeRowMenu);
			window.removeEventListener("scroll", closeRowMenu, true);
			stopJobPolling();
			unlockBodyScroll();
			if (flashTimer) clearTimeout(flashTimer);
		});
		return (_ctx, _cache) => {
			const _component_v_icon = __mf_140("v-icon");
			return __mf_132(), __mf_83("div", _hoisted_1$2, [
				flash.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: __mf_58(["vn-flash", "vn-flash-" + flash.value.kind]),
					role: "status"
				}, [__mf_84("span", null, __mf_61(flash.value.text), 1), __mf_84("button", {
					type: "button",
					class: "vn-flash-close",
					"aria-label": "关闭提示",
					onClick: _cache[0] || (_cache[0] = ($event) => flash.value = null)
				}, "×")], 2)) : __mf_82("", true),
				__mf_84("section", _hoisted_2$2, [
					__mf_84("div", _hoisted_3$2, [__mf_84("nav", _hoisted_4$2, [__mf_84("button", {
						type: "button",
						class: __mf_58(["vn-fm-storage", { "is-active": pathEditing.value }]),
						title: pathEditing.value ? "收起路径输入" : "点击输入容器可达的绝对路径",
						onClick: togglePathEditing
					}, [
						__mf_91(_component_v_icon, {
							icon: "mdi-folder-outline",
							size: "20"
						}),
						_cache[36] || (_cache[36] = __mf_84("span", null, "本地", -1)),
						__mf_91(_component_v_icon, {
							icon: "mdi-chevron-down",
							size: "18"
						})
					], 10, _hoisted_5$2), !pathEditing.value ? (__mf_132(true), __mf_83(__mf_69, { key: 0 }, __mf_138(breadcrumbs.value.slice(1), (crumb, ci) => {
						return __mf_132(), __mf_83(__mf_69, { key: crumb.path }, [__mf_91(_component_v_icon, {
							icon: "mdi-chevron-right",
							size: "18",
							class: "vn-fm-chevron"
						}), __mf_84("button", {
							type: "button",
							class: __mf_58(["vn-fm-crumb", { "is-current": ci === breadcrumbs.value.length - 2 }]),
							title: crumb.path,
							onClick: ($event) => loadDirectory(crumb.path)
						}, __mf_61(crumb.label), 11, _hoisted_6$2)], 64);
					}), 128)) : (__mf_132(), __mf_83("div", _hoisted_7$1, [
						__mf_168(__mf_84("input", {
							"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => jumpPath.value = $event),
							class: "vn-input vn-mono vn-fm-path-input",
							type: "text",
							"aria-label": "前往路径",
							placeholder: "输入绝对路径，例如 /mnt/user/media",
							spellcheck: "false",
							onKeyup: __mf_23(submitJump, ["enter"])
						}, null, 544), [[__mf_21, jumpPath.value]]),
						__mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn is-primary",
							disabled: browsing.value,
							onClick: submitJump
						}, "前往", 8, _hoisted_8$1),
						__mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn",
							onClick: cancelPathEditing
						}, "取消")
					]))]), parentPath.value ? (__mf_132(), __mf_83("button", {
						key: 0,
						type: "button",
						class: "vn-fm-icon-btn vn-fm-up-btn",
						disabled: browsing.value,
						title: "上一级目录",
						"aria-label": "上一级目录",
						onClick: goParent
					}, [__mf_91(_component_v_icon, {
						icon: "mdi-arrow-up-bold-outline",
						size: "24"
					})], 8, _hoisted_9$1)) : __mf_82("", true)]),
					__mf_84("div", _hoisted_10$1, [
						__mf_84("button", {
							type: "button",
							class: "vn-fm-outline-btn vn-fm-tree-btn",
							"aria-pressed": showTree.value,
							"aria-label": "目录树",
							onClick: toggleTree
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-file-tree-outline",
							size: "18"
						}), _cache[37] || (_cache[37] = __mf_84("span", null, "目录树", -1))], 8, _hoisted_11$1),
						__mf_84("label", _hoisted_12$1, [__mf_91(_component_v_icon, {
							icon: "mdi-magnify",
							size: "18",
							class: "vn-fm-search-icon"
						}), __mf_168(__mf_84("input", {
							"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => search.value = $event),
							class: "vn-fm-search-input",
							type: "search",
							placeholder: "筛选当前目录（支持 * ? 通配符）",
							"aria-label": "筛选当前目录（支持 * ? 通配符）",
							onInput: onSearchInput
						}, null, 544), [[__mf_21, search.value]])]),
						__mf_84("button", {
							type: "button",
							class: __mf_58(["vn-fm-outline-btn vn-fm-case-btn", { "is-active": ignoreCase.value }]),
							"aria-pressed": ignoreCase.value,
							"aria-label": ignoreCase.value ? "忽略大小写" : "区分大小写",
							title: "忽略大小写",
							onClick: _cache[3] || (_cache[3] = ($event) => {
								ignoreCase.value = !ignoreCase.value;
								__mf_37(lastSelectedIndex) ? lastSelectedIndex.value = -1 : lastSelectedIndex = -1;
							})
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-format-letter-case",
							size: "20"
						})], 10, _hoisted_13$1),
						__mf_84("button", {
							type: "button",
							class: __mf_58(["vn-fm-outline-btn vn-fm-select-btn", { "is-active": selectMode.value }]),
							"aria-pressed": selectMode.value,
							"aria-label": "多选",
							onClick: toggleSelectMode
						}, [__mf_91(_component_v_icon, {
							icon: selectMode.value ? "mdi-selection-remove" : "mdi-select",
							size: "18"
						}, null, 8, ["icon"]), __mf_84("span", null, __mf_61(selectMode.value ? "完成选择" : "选择"), 1)], 10, _hoisted_14$1)
					]),
					selectMode.value ? (__mf_132(), __mf_83("div", _hoisted_15$1, [
						__mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn",
							onClick: toggleSelectAll
						}, __mf_61(allVisibleSelected.value ? "取消全选" : "全选"), 1),
						__mf_84("span", _hoisted_16$1, "已选 " + __mf_61(selectionCount.value) + " 项", 1),
						__mf_84("div", _hoisted_17$1, [__mf_84("button", {
							type: "button",
							class: "vn-fm-outline-btn vn-fm-batch-btn",
							disabled: !selected.value.length,
							onClick: previewSelected
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-rename-box",
							size: "18"
						}), _cache[38] || (_cache[38] = __mf_84("span", null, "规范命名", -1))], 8, _hoisted_18$1)])
					])) : __mf_82("", true),
					browseError.value ? (__mf_132(), __mf_83("div", _hoisted_19$1, __mf_61(browseError.value), 1)) : __mf_82("", true),
					__mf_84("div", _hoisted_20$1, [showTree.value ? (__mf_132(), __mf_83("aside", _hoisted_21$1, [__mf_84("div", _hoisted_22$1, [
						__mf_84("div", {
							class: __mf_58(["vn-fm-tree-item vn-fm-tree-root", { active: currentPath.value === "/" }]),
							onClick: navigateTreeRoot
						}, [_cache[40] || (_cache[40] = __mf_84("span", { class: "vn-fm-tree-toggle" }, null, -1)), __mf_84("span", _hoisted_23$1, [__mf_91(_component_v_icon, {
							icon: "mdi-home",
							color: "primary",
							size: "20"
						}), _cache[39] || (_cache[39] = __mf_84("span", null, "本地", -1))])], 2),
						(__mf_132(true), __mf_83(__mf_69, null, __mf_138(treeItems.value, (node) => {
							return __mf_132(), __mf_83("div", {
								key: node.path,
								class: __mf_58(["vn-fm-tree-item", { active: currentPath.value === node.path }]),
								style: __mf_60({ paddingInlineStart: 12 * node.level + "px" })
							}, [__mf_84("button", {
								type: "button",
								class: "vn-fm-tree-toggle",
								"aria-label": treeExpanded.has(node.path) ? "收起" : "展开",
								onClick: __mf_24(($event) => toggleTreeNode(node), ["stop"])
							}, [treeLoading[node.path] ? (__mf_132(), __mf_81(_component_v_icon, {
								key: 0,
								icon: "mdi-loading",
								size: "18",
								class: "vn-fm-spin"
							})) : (__mf_132(), __mf_81(_component_v_icon, {
								key: 1,
								icon: treeExpanded.has(node.path) ? "mdi-chevron-down" : "mdi-chevron-right",
								size: "18"
							}, null, 8, ["icon"]))], 8, _hoisted_24$1), __mf_84("button", {
								type: "button",
								class: "vn-fm-tree-folder",
								title: node.path,
								onClick: __mf_24(($event) => loadDirectory(node.path), ["stop"])
							}, [__mf_91(_component_v_icon, {
								icon: treeExpanded.has(node.path) ? "mdi-folder-open" : "mdi-folder",
								color: currentPath.value === node.path ? "primary" : void 0,
								size: "18"
							}, null, 8, ["icon", "color"]), __mf_84("span", _hoisted_26$1, __mf_61(node.name), 1)], 8, _hoisted_25$1)], 6);
						}), 128)),
						treeChildren["/"] && !treeChildren["/"].length && !treeItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_27$1, "没有子目录")) : __mf_82("", true)
					])])) : __mf_82("", true), __mf_84("div", _hoisted_28$1, [
						__mf_84("div", _hoisted_29$1, [
							__mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "name" }]),
								"aria-sort": sortKey.value === "name" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[4] || (_cache[4] = ($event) => toggleSort("name"))
							}, [_cache[41] || (_cache[41] = __mf_84("span", null, "文件名", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("name"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_30$1),
							__mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "size" }]),
								"aria-sort": sortKey.value === "size" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[5] || (_cache[5] = ($event) => toggleSort("size"))
							}, [_cache[42] || (_cache[42] = __mf_84("span", null, "大小", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("size"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_31$1),
							__mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "time" }]),
								"aria-sort": sortKey.value === "time" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[6] || (_cache[6] = ($event) => toggleSort("time"))
							}, [_cache[43] || (_cache[43] = __mf_84("span", null, "修改时间", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("time"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_32$1),
							_cache[44] || (_cache[44] = __mf_84("span", null, null, -1))
						]),
						__mf_84("div", _hoisted_33$1, [browsing.value ? (__mf_132(), __mf_83("div", _hoisted_34$1, "读取目录中…")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [!entries.value.length ? (__mf_132(), __mf_83("div", _hoisted_35$1, [__mf_91(_component_v_icon, {
							icon: "mdi-folder-open-outline",
							size: "40"
						}), _cache[45] || (_cache[45] = __mf_84("p", null, "此目录为空", -1))])) : !displayedEntries.value.length ? (__mf_132(), __mf_83("div", _hoisted_36$1, [__mf_91(_component_v_icon, {
							icon: "mdi-folder-open-outline",
							size: "40"
						}), __mf_84("p", null, "没有匹配“" + __mf_61(search.value) + "”的项目", 1)])) : (__mf_132(true), __mf_83(__mf_69, { key: 2 }, __mf_138(displayedEntries.value, (entry, idx) => {
							return __mf_132(), __mf_83("div", {
								key: entry.path,
								class: __mf_58(["vn-fm-row", {
									"is-active": selected.value.includes(entry.path),
									"is-selectable": selectMode.value && (entry.type === "dir" || entry.is_media)
								}]),
								role: "listitem",
								tabindex: "0",
								onClick: ($event) => handleRowClick(entry, $event),
								onKeydown: __mf_23(__mf_24(($event) => handleRowClick(entry, $event), ["prevent"]), ["enter"])
							}, [
								__mf_84("div", _hoisted_38$1, [
									selectMode.value ? (__mf_132(), __mf_83("span", {
										key: 0,
										class: "vn-fm-check-wrap",
										onClick: _cache[8] || (_cache[8] = __mf_24(() => {}, ["stop"]))
									}, [entry.type === "dir" || entry.is_media ? (__mf_132(), __mf_83("input", {
										key: 0,
										type: "checkbox",
										class: "vn-fm-check",
										checked: selected.value.includes(entry.path),
										"aria-label": "选择 " + entry.name,
										onClick: _cache[7] || (_cache[7] = __mf_24(() => {}, ["stop"])),
										onChange: ($event) => toggleSelect(entry)
									}, null, 40, _hoisted_39$1)) : __mf_82("", true)])) : __mf_82("", true),
									__mf_91(_component_v_icon, {
										class: "vn-fm-row-icon",
										icon: fileIcon(entry),
										color: entry.type === "dir" ? "primary" : void 0,
										size: "24"
									}, null, 8, ["icon", "color"]),
									__mf_84("span", {
										class: "vn-fm-filename",
										title: entry.name
									}, __mf_61(entry.name), 9, _hoisted_40$1)
								]),
								__mf_84("span", _hoisted_41$1, __mf_61(fileSizeText(entry)), 1),
								__mf_84("span", _hoisted_42$1, __mf_61(formatTime(entry.mtime)), 1),
								__mf_84("span", {
									class: "vn-fm-row-actions",
									onClick: _cache[9] || (_cache[9] = __mf_24(() => {}, ["stop"]))
								}, [__mf_84("button", {
									type: "button",
									class: "vn-fm-menu-btn",
									"aria-label": "操作 " + entry.name,
									title: "规范命名 " + entry.name,
									onClick: __mf_24(($event) => openRowMenu(entry, $event), ["stop"])
								}, [__mf_91(_component_v_icon, {
									icon: "mdi-dots-horizontal",
									size: "22"
								})], 8, _hoisted_43$1)])
							], 42, _hoisted_37$1);
						}), 128))], 64))]),
						hasMoreEntries.value && !browsing.value ? (__mf_132(), __mf_83("div", _hoisted_44$1, [__mf_84("span", _hoisted_45, "已显示 " + __mf_61(displayedEntries.value.length) + " / " + __mf_61(filteredEntries.value.length) + " 条 · 排序作用于当前目录", 1), __mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn is-primary",
							onClick: loadMoreEntries
						}, "加载更多")])) : truncated.value && !browsing.value ? (__mf_132(), __mf_83("p", _hoisted_46, "此目录共有 " + __mf_61(totalEntries.value) + " 项，只显示前 " + __mf_61(entries.value.length) + " 项；可进入子目录或筛选。", 1)) : __mf_82("", true)
					])])
				]),
				(__mf_132(), __mf_81(__mf_73, { to: ".v-application" }, [rowMenu.open ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: "vn-fm-menu",
					style: __mf_60({
						left: rowMenu.left + "px",
						top: rowMenu.top + "px"
					}),
					role: "menu",
					onClick: _cache[10] || (_cache[10] = __mf_24(() => {}, ["stop"]))
				}, [__mf_84("button", {
					type: "button",
					class: "vn-fm-menu-item",
					role: "menuitem",
					disabled: menuActionDisabled(rowMenu.entry),
					onClick: runRowMenuAction
				}, [__mf_91(_component_v_icon, {
					icon: "mdi-rename-box",
					size: "20"
				}), _cache[46] || (_cache[46] = __mf_84("span", null, "规范命名", -1))], 8, _hoisted_47)], 4)) : __mf_82("", true)])),
				(__mf_132(), __mf_81(__mf_73, { to: ".v-application" }, [modalOpen.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: "vn-modal-mask",
					role: "presentation",
					onClick: __mf_24(closeModal, ["self"])
				}, [__mf_84("section", _hoisted_48, [
					__mf_84("header", _hoisted_49, [__mf_84("div", _hoisted_50, [
						_cache[47] || (_cache[47] = __mf_84("h3", null, "规范命名预览", -1)),
						previewModeLabel.value ? (__mf_132(), __mf_83("span", _hoisted_51, __mf_61(previewModeLabel.value), 1)) : __mf_82("", true),
						previewLabel.value ? (__mf_132(), __mf_83("span", {
							key: 1,
							class: "vn-modal-source vn-mono",
							title: previewLabel.value
						}, __mf_61(previewLabel.value), 9, _hoisted_52)) : __mf_82("", true)
					]), __mf_84("button", {
						type: "button",
						class: "vn-icon-btn vn-modal-close",
						"aria-label": "关闭预览",
						onClick: closeModal
					}, "✕")]),
					__mf_84("div", _hoisted_53, [
						previewLoading.value ? (__mf_132(), __mf_83("div", _hoisted_54, "正在识别并调用 ffprobe…")) : __mf_82("", true),
						previewError.value ? (__mf_132(), __mf_83("div", _hoisted_55, __mf_61(previewError.value), 1)) : __mf_82("", true),
						preview.value ? (__mf_132(), __mf_83(__mf_69, { key: 2 }, [
							__mf_84("div", _hoisted_56, [
								__mf_84("span", _hoisted_57, [
									_cache[48] || (_cache[48] = __mf_90("共 ", -1)),
									__mf_84("strong", null, __mf_61(previewSummary.value.total), 1),
									_cache[49] || (_cache[49] = __mf_90(" 项", -1))
								]),
								__mf_84("span", _hoisted_58, [_cache[50] || (_cache[50] = __mf_90("可改名 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.ready), 1)]),
								previewSummary.value.review ? (__mf_132(), __mf_83("span", _hoisted_59, [_cache[51] || (_cache[51] = __mf_90("需确认差异 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.review), 1)])) : __mf_82("", true),
								previewSummary.value.renamed ? (__mf_132(), __mf_83("span", _hoisted_60, [_cache[52] || (_cache[52] = __mf_90("已改名 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.renamed), 1)])) : __mf_82("", true),
								__mf_84("span", _hoisted_61, [_cache[53] || (_cache[53] = __mf_90("未识别 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.unrecognized), 1)]),
								__mf_84("span", _hoisted_62, [_cache[54] || (_cache[54] = __mf_90("已规范 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.same), 1)]),
								__mf_84("span", _hoisted_63, [_cache[55] || (_cache[55] = __mf_90("错误 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.error), 1)]),
								previewSummary.value.warning_count ? (__mf_132(), __mf_83("span", _hoisted_64, [_cache[56] || (_cache[56] = __mf_90("警告 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.warning_count), 1)])) : __mf_82("", true),
								isMultiMode.value ? (__mf_132(), __mf_83("span", _hoisted_65, "每个文件都会真实运行 ffprobe")) : __mf_82("", true)
							]),
							isJobRunning.value ? (__mf_132(), __mf_83("div", _hoisted_66, [
								__mf_84("div", _hoisted_67, [__mf_84("span", null, [
									_cache[57] || (_cache[57] = __mf_84("strong", null, "正在逐个运行 ffprobe", -1)),
									_cache[58] || (_cache[58] = __mf_90(" ", -1)),
									__mf_84("span", _hoisted_68, "已完成 " + __mf_61(preview.value.processed || 0) + " / " + __mf_61(preview.value.total || 0) + " 项", 1)
								]), __mf_84("span", _hoisted_69, __mf_61(jobPercent.value) + "%", 1)]),
								__mf_84("div", {
									class: "vn-progress",
									role: "progressbar",
									"aria-valuenow": jobPercent.value,
									"aria-valuemin": "0",
									"aria-valuemax": "100"
								}, [__mf_84("span", { style: __mf_60({ width: jobPercent.value + "%" }) }, null, 4)], 8, _hoisted_70),
								_cache[59] || (_cache[59] = __mf_84("p", { class: "vn-hint" }, "结果随进度逐步出现，不必等全部完成；已完成的项可以先确认改名。", -1))
							])) : __mf_82("", true),
							preview.value.state === "error" ? (__mf_132(), __mf_83("div", _hoisted_71, __mf_61(preview.value.error || "预览任务失败"), 1)) : __mf_82("", true),
							isMultiMode.value && preview.value.state === "done" && preview.value.items && preview.value.items.length ? (__mf_132(), __mf_83("section", _hoisted_72, [
								__mf_84("div", _hoisted_73, [_cache[60] || (_cache[60] = __mf_84("div", { class: "vn-batch-title" }, [__mf_84("strong", null, "电视剧批次基准"), __mf_84("span", null, "确认一个基准集，批量共享 TMDB 与原文件名信息；季集、发布修订和 ffprobe 技术参数仍各集独立。")], -1)), batch.applied ? (__mf_132(), __mf_83("span", _hoisted_74, "已应用到本批")) : __mf_82("", true)]),
								__mf_84("div", _hoisted_75, [
									__mf_84("label", _hoisted_76, [_cache[61] || (_cache[61] = __mf_84("span", null, "基准集", -1)), __mf_168(__mf_84("select", {
										"onUpdate:modelValue": _cache[11] || (_cache[11] = ($event) => batch.baselinePath = $event),
										class: "vn-input",
										disabled: batch.busy || batch.loadingOptions,
										onChange: onBaselineChange
									}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(preview.value.items, (bi, bii) => {
										return __mf_132(), __mf_83("option", {
											key: bi.path || bii,
											value: bi.path
										}, "#" + __mf_61(bii + 1) + " " + __mf_61(bi.old_name), 9, _hoisted_78);
									}), 128))], 40, _hoisted_77), [[__mf_20, batch.baselinePath]])]),
									__mf_84("label", _hoisted_79, [_cache[62] || (_cache[62] = __mf_84("span", null, "TMDB 电视剧 ID", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[12] || (_cache[12] = ($event) => batch.tmdbId = $event),
										class: "vn-input",
										type: "text",
										inputmode: "numeric",
										autocomplete: "off",
										placeholder: "例如 95842",
										disabled: batch.busy || batch.loadingOptions,
										onInput: onBatchInput,
										onKeydown: _cache[13] || (_cache[13] = __mf_23(__mf_24(($event) => loadTvOptions({ selectDefaultSeason: true }), ["prevent"]), ["enter"]))
									}, null, 40, _hoisted_80), [[
										__mf_21,
										batch.tmdbId,
										void 0,
										{ trim: true }
									]])]),
									__mf_84("button", {
										type: "button",
										class: "vn-btn vn-btn-sm vn-btn-primary vn-batch-load",
										disabled: batch.loadingOptions || batch.busy,
										onClick: _cache[14] || (_cache[14] = ($event) => loadTvOptions({ selectDefaultSeason: true }))
									}, __mf_61(batch.loadingOptions ? "加载中…" : "加载 TMDB 剧集"), 9, _hoisted_81)
								]),
								batch.options ? (__mf_132(), __mf_83("p", _hoisted_82, [
									__mf_84("strong", null, "《" + __mf_61(batch.options.title) + "》", 1),
									batch.options.first_air_date ? (__mf_132(), __mf_83("span", _hoisted_83, __mf_61(String(batch.options.first_air_date).slice(0, 4)) + " · ", 1)) : __mf_82("", true),
									__mf_84("span", null, "TMDB " + __mf_61(batch.options.tmdb_id) + " · " + __mf_61((batch.options.seasons || []).length) + " 季 · " + __mf_61((batch.options.episode_groups || []).length) + " 个剧集组", 1)
								])) : __mf_82("", true),
								batch.optionsError ? (__mf_132(), __mf_83("p", _hoisted_84, __mf_61(batch.optionsError), 1)) : __mf_82("", true),
								__mf_84("div", _hoisted_85, [__mf_84("label", _hoisted_86, [_cache[64] || (_cache[64] = __mf_84("span", null, "剧集组", -1)), __mf_168(__mf_84("select", {
									"onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => batch.episodeGroupId = $event),
									class: "vn-input",
									disabled: !batch.options || batch.loadingOptions || batch.busy,
									onChange: onBatchGroupChange
								}, [_cache[63] || (_cache[63] = __mf_84("option", { value: "" }, "TMDB 默认季顺序", -1)), (__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options && batch.options.episode_groups || [], (g) => {
									return __mf_132(), __mf_83("option", {
										key: g.id,
										value: g.id
									}, __mf_61(g.name) + "（" + __mf_61(g.episode_count) + " 集 / " + __mf_61(g.group_count) + " 季）", 9, _hoisted_88);
								}), 128))], 40, _hoisted_87), [[__mf_20, batch.episodeGroupId]])]), batch.episodeGroupId ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("label", _hoisted_89, [_cache[65] || (_cache[65] = __mf_84("span", null, "剧集组内季", -1)), __mf_168(__mf_84("select", {
									"onUpdate:modelValue": _cache[16] || (_cache[16] = ($event) => batch.groupSeason = $event),
									class: "vn-input",
									disabled: batch.loadingOptions || batch.busy,
									onChange: onGroupSeasonChange
								}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options && batch.options.group_seasons || [], (gs) => {
									return __mf_132(), __mf_83("option", {
										key: gs.order,
										value: gs.order
									}, "第" + __mf_61(gs.order) + "季 · " + __mf_61(gs.name || "未命名") + "（" + __mf_61(gs.episode_count) + " 集）", 9, _hoisted_91);
								}), 128))], 40, _hoisted_90), [[
									__mf_20,
									batch.groupSeason,
									void 0,
									{ number: true }
								]])]), __mf_84("label", _hoisted_92, [_cache[66] || (_cache[66] = __mf_84("span", null, "输出季号（可覆盖）", -1)), __mf_168(__mf_84("input", {
									"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => batch.season = $event),
									class: "vn-input",
									type: "number",
									min: "0",
									step: "1",
									disabled: batch.loadingOptions || batch.busy,
									onInput: onBatchInput
								}, null, 40, _hoisted_93), [[
									__mf_21,
									batch.season,
									void 0,
									{ number: true }
								]])])], 64)) : batch.options ? (__mf_132(), __mf_83("label", _hoisted_94, [_cache[67] || (_cache[67] = __mf_84("span", null, "本批对应 TMDB 季", -1)), __mf_168(__mf_84("select", {
									"onUpdate:modelValue": _cache[18] || (_cache[18] = ($event) => batch.season = $event),
									class: "vn-input",
									disabled: batch.loadingOptions || batch.busy,
									onChange: onBatchInput
								}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options.seasons || [], (s) => {
									return __mf_132(), __mf_83("option", {
										key: s.season_number,
										value: s.season_number
									}, "第" + __mf_61(s.season_number) + "季 · " + __mf_61(s.name || "未命名") + "（" + __mf_61(s.episode_count) + " 集）", 9, _hoisted_96);
								}), 128))], 40, _hoisted_95), [[
									__mf_20,
									batch.season,
									void 0,
									{ number: true }
								]])])) : (__mf_132(), __mf_83("label", _hoisted_97, [_cache[68] || (_cache[68] = __mf_84("span", null, "输出季号", -1)), __mf_168(__mf_84("input", {
									"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => batch.season = $event),
									class: "vn-input",
									type: "number",
									min: "0",
									step: "1",
									disabled: batch.busy,
									onInput: onBatchInput
								}, null, 40, _hoisted_98), [[
									__mf_21,
									batch.season,
									void 0,
									{ number: true }
								]])]))]),
								batch.episodeGroupId && batch.options && (batch.options.group_seasons || []).length ? (__mf_132(), __mf_83("p", _hoisted_99, "选择剧集组后，先确认「剧集组内季」；「输出季号」默认取该组季常见的 TMDB 原始季号，可手动覆盖（例如资源写 S01EXX 但实际是特别篇第 0 季时改为 0，生成 S00EXX）。")) : __mf_82("", true),
								__mf_84("fieldset", {
									class: "vn-batch-shared",
									disabled: batch.busy || batch.loadingOptions
								}, [_cache[74] || (_cache[74] = __mf_84("div", { class: "vn-batch-subhead" }, [__mf_84("strong", null, "批次共享的原文件名信息"), __mf_84("span", null, "会套用到本批所有剧集；发布修订仍按每集原文件名保留，季/集由所选季与剧集组独立映射。")], -1)), __mf_84("div", _hoisted_101, [
									__mf_84("label", _hoisted_102, [_cache[69] || (_cache[69] = __mf_84("span", null, "剪辑版本 edition", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[20] || (_cache[20] = ($event) => batch.shared.edition = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										placeholder: "Director's Cut / Extended…",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.edition]])]),
									__mf_84("label", _hoisted_103, [_cache[70] || (_cache[70] = __mf_84("span", null, "平台 web_source", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => batch.shared.web_source = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										placeholder: "NF / DSNP / AMZN…",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.web_source]])]),
									__mf_84("label", _hoisted_104, [_cache[71] || (_cache[71] = __mf_84("span", null, "来源 resource_type", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[22] || (_cache[22] = ($event) => batch.shared.resource_type = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										placeholder: "WEB-DL / BluRay / BDRip…",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.resource_type]])]),
									__mf_84("label", _hoisted_105, [_cache[72] || (_cache[72] = __mf_84("span", null, "制作组 release_group", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[23] || (_cache[23] = ($event) => batch.shared.release_group = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										placeholder: "留空则 NoGroup",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.release_group]])]),
									__mf_84("label", _hoisted_106, [__mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => batch.shared.remux = $event),
										type: "checkbox",
										onChange: onBatchInput
									}, null, 544), [[__mf_17, batch.shared.remux]]), _cache[73] || (_cache[73] = __mf_84("span", null, "REMUX", -1))])
								])], 8, _hoisted_100),
								__mf_84("div", _hoisted_107, [__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm vn-btn-primary",
									disabled: batch.busy || batch.loadingOptions || !preview.value.items.length,
									onClick: _cache[25] || (_cache[25] = ($event) => applyBatch(false))
								}, __mf_61(batch.busy ? "处理中…" : `应用到全部 ${preview.value.items.length} 集`), 9, _hoisted_108), _cache[75] || (_cache[75] = __mf_84("span", { class: "vn-batch-action-hint" }, "只重算预览，不会自动改名；确认改名后各集仍独立保存自己的修正。", -1))]),
								batch.error ? (__mf_132(), __mf_83("p", _hoisted_109, __mf_61(batch.error), 1)) : __mf_82("", true),
								batchAnalysis.value && batchAnalysis.value.group_conflict && !batch.showConflict && !(batch.applied && batch.appliedInfo && batch.appliedInfo.confirmed_group_conflict) ? (__mf_132(), __mf_83("p", _hoisted_110, "⚠ " + __mf_61(batchAnalysis.value.message), 1)) : __mf_82("", true),
								batch.applied && batch.appliedInfo ? (__mf_132(), __mf_83("p", _hoisted_111, [__mf_90(" 已应用：TMDB " + __mf_61(batch.appliedInfo.tmdb_id) + " · 输出第 " + __mf_61(batch.appliedInfo.season) + " 季", 1), batch.appliedInfo.episode_group_id ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_90(" · 剧集组 " + __mf_61(batch.appliedInfo.episode_group_id) + " 内第 " + __mf_61(batch.appliedInfo.group_season) + " 季", 1)], 64)) : __mf_82("", true)])) : __mf_82("", true),
								batch.applied && previewSummary.value.review ? (__mf_132(), __mf_83("p", _hoisted_112, " 有 " + __mf_61(previewSummary.value.review) + " 集与基准集在发布修订或 ffprobe 上不同，已标为「需确认差异」并从批量确认中排除；请展开逐集确认或单独改名。 ", 1)) : __mf_82("", true),
								batch.showConflict ? (__mf_132(), __mf_83("div", _hoisted_113, [
									_cache[76] || (_cache[76] = __mf_84("strong", null, "需要确认制作组差异", -1)),
									__mf_84("p", null, __mf_61(batchAnalysis.value && batchAnalysis.value.message || "本批存在不同制作组，统一应用基准制作组会覆盖其他制作组。"), 1),
									__mf_84("div", _hoisted_114, [__mf_84("button", {
										type: "button",
										class: "vn-btn vn-btn-sm vn-btn-primary",
										disabled: batch.busy,
										onClick: continueBatchUnified
									}, __mf_61(batch.busy ? "处理中…" : "继续统一应用基准"), 9, _hoisted_115), __mf_84("button", {
										type: "button",
										class: "vn-btn vn-btn-sm",
										disabled: batch.busy,
										onClick: splitBatchInstead
									}, "取消，改为分批规范", 8, _hoisted_116)])
								])) : __mf_82("", true)
							])) : __mf_82("", true),
							preview.value.directory_recognition ? (__mf_132(), __mf_83("section", _hoisted_117, [
								_cache[77] || (_cache[77] = __mf_84("span", { class: "vn-tag vn-tag-accent" }, "目录级识别", -1)),
								__mf_84("strong", null, __mf_61(recognitionLine(preview.value.directory_recognition)), 1),
								recognitionAlt(preview.value.directory_recognition) ? (__mf_132(), __mf_83("span", _hoisted_118, __mf_61(recognitionAlt(preview.value.directory_recognition)), 1)) : __mf_82("", true),
								tmdbUrl(preview.value.directory_recognition) ? (__mf_132(), __mf_83("a", {
									key: 1,
									class: "vn-tmdb-link",
									href: tmdbUrl(preview.value.directory_recognition),
									target: "_blank",
									rel: "noopener noreferrer",
									title: "在新标签页打开 TMDB"
								}, "在 TMDB 查看 ↗", 8, _hoisted_119)) : __mf_82("", true)
							])) : __mf_82("", true),
							isMultiMode.value && (preview.value.items || []).length ? (__mf_132(), __mf_83("div", _hoisted_120, [__mf_84("div", _hoisted_121, [__mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[26] || (_cache[26] = ($event) => dirView.query = $event),
								class: "vn-input vn-preview-search",
								type: "search",
								placeholder: "搜索旧名或新名…",
								"aria-label": "搜索预览项",
								onInput: onDirSearch
							}, null, 544), [[__mf_21, dirView.query]]), __mf_168(__mf_84("select", {
								"onUpdate:modelValue": _cache[27] || (_cache[27] = ($event) => dirView.pageSize = $event),
								class: "vn-input vn-page-size",
								"aria-label": "每页条数",
								onChange: onDirPageSize
							}, [..._cache[78] || (_cache[78] = [
								__mf_84("option", { value: 20 }, "20 条/页", -1),
								__mf_84("option", { value: 50 }, "50 条/页", -1),
								__mf_84("option", { value: 100 }, "100 条/页", -1)
							])], 544), [[
								__mf_20,
								dirView.pageSize,
								void 0,
								{ number: true }
							]])]), __mf_84("div", _hoisted_122, [
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "all" }]),
									onClick: _cache[28] || (_cache[28] = ($event) => setDirFilter("all"))
								}, "全部 " + __mf_61(dirStatusCounts.value.all), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "ready" }]),
									onClick: _cache[29] || (_cache[29] = ($event) => setDirFilter("ready"))
								}, "可改名 " + __mf_61(dirStatusCounts.value.ready), 3),
								dirStatusCounts.value.review ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: __mf_58(["vn-filter-btn vn-filter-review", { "vn-filter-on": dirView.status === "review" }]),
									onClick: _cache[30] || (_cache[30] = ($event) => setDirFilter("review"))
								}, "需确认差异 " + __mf_61(dirStatusCounts.value.review), 3)) : __mf_82("", true),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "unrecognized" }]),
									onClick: _cache[31] || (_cache[31] = ($event) => setDirFilter("unrecognized"))
								}, "未识别 " + __mf_61(dirStatusCounts.value.unrecognized), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "same" }]),
									onClick: _cache[32] || (_cache[32] = ($event) => setDirFilter("same"))
								}, "已规范 " + __mf_61(dirStatusCounts.value.same), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "error" }]),
									onClick: _cache[33] || (_cache[33] = ($event) => setDirFilter("error"))
								}, "错误 " + __mf_61(dirStatusCounts.value.error), 3)
							])])) : __mf_82("", true),
							!isJobRunning.value && (!preview.value.items || !preview.value.items.length) ? (__mf_132(), __mf_83("div", _hoisted_123, "这个路径下没有可预览的媒体文件。")) : !isJobRunning.value && isMultiMode.value && !filteredItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_124, "没有符合当前搜索或筛选条件的项目。")) : __mf_82("", true),
							__mf_84("div", _hoisted_125, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(displayedItems.value, (item, idx) => {
								return __mf_132(), __mf_83("details", {
									key: item.path || idx,
									class: __mf_58(["vn-item", ["vn-item-" + (item.status || "error"), {
										"vn-item-renamed": item._renamed,
										"vn-dir-item": isMultiMode.value
									}]]),
									open: isMultiMode.value ? isDetailOpen(item) : true,
									onToggle: ($event) => isMultiMode.value && onItemToggle(item, $event)
								}, [
									__mf_84("summary", _hoisted_127, [
										__mf_84("span", { class: __mf_58(["vn-status-badge", "vn-st-" + itemStatusKey(item)]) }, __mf_61(itemStatusText(item)), 3),
										__mf_84("span", _hoisted_128, "#" + __mf_61(itemNumber(item)), 1),
										__mf_84("span", {
											class: "vn-sum-old vn-mono",
											title: item.old_name
										}, __mf_61(item.old_name), 9, _hoisted_129),
										_cache[79] || (_cache[79] = __mf_84("span", {
											class: "vn-sum-arrow",
											"aria-hidden": "true"
										}, "→", -1)),
										__mf_84("span", {
											class: __mf_58(["vn-sum-new vn-mono", { "vn-filename-empty": !effectiveNewName(item) }]),
											title: effectiveNewName(item)
										}, __mf_61(effectiveNewName(item) || "（未生成）"), 11, _hoisted_130),
										__mf_84("span", _hoisted_131, __mf_61(isMultiMode.value ? isDetailOpen(item) ? "收起" : "详情" : ""), 1)
									]),
									__mf_84("div", _hoisted_132, [__mf_84("div", _hoisted_133, [__mf_84("span", { class: __mf_58(["vn-status-badge", "vn-st-" + itemStatusKey(item)]) }, __mf_61(itemStatusText(item)), 3), __mf_84("span", {
										class: "vn-item-dir vn-mono",
										title: item.path
									}, __mf_61(item.directory || ""), 9, _hoisted_134)]), __mf_84("div", _hoisted_135, [
										item.status === "unrecognized" && !item._renamed ? (__mf_132(), __mf_83("button", {
											key: 0,
											type: "button",
											class: "vn-btn vn-btn-sm",
											onClick: ($event) => toggleCandidates(item)
										}, __mf_61(candState[item.path] && candState[item.path].open ? "收起候选" : "搜候选"), 9, _hoisted_136)) : __mf_82("", true),
										!item._renamed ? (__mf_132(), __mf_83("button", {
											key: 1,
											type: "button",
											class: "vn-btn vn-btn-sm",
											onClick: ($event) => toggleCorrection(item)
										}, __mf_61(editState[item.path] && editState[item.path].open ? "收起纠错" : "人工纠错"), 9, _hoisted_137)) : __mf_82("", true),
										item.preview_token && !item._renamed ? (__mf_132(), __mf_83("button", {
											key: 2,
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-primary",
											disabled: !canRenameNow(item) || renamingPath.value === item.path || isJobRunning.value || batchRenaming.value,
											onClick: ($event) => confirmRename(item)
										}, __mf_61(renamingPath.value === item.path ? "改名中…" : "确认改名"), 9, _hoisted_138)) : __mf_82("", true),
										item._renamed ? (__mf_132(), __mf_83("span", _hoisted_139, "✓ 已改名")) : __mf_82("", true)
									])]),
									!isMultiMode.value ? (__mf_132(), __mf_83("div", _hoisted_140, [
										__mf_84("div", _hoisted_141, [_cache[80] || (_cache[80] = __mf_84("span", { class: "vn-name-tag" }, "旧名", -1)), __mf_84("span", _hoisted_142, __mf_61(item.old_name || ""), 1)]),
										_cache[82] || (_cache[82] = __mf_84("div", {
											class: "vn-name-arrow",
											"aria-hidden": "true"
										}, "↓", -1)),
										__mf_84("div", _hoisted_143, [_cache[81] || (_cache[81] = __mf_84("span", { class: "vn-name-tag" }, "新名", -1)), __mf_84("span", { class: __mf_58(["vn-filename vn-mono", { "vn-filename-empty": !effectiveNewName(item) }]) }, __mf_61(effectiveNewName(item) || "—（未生成）"), 3)])
									])) : __mf_82("", true),
									item.origin_name && item.origin_name !== item.old_name ? (__mf_132(), __mf_83("div", _hoisted_144, [
										_cache[83] || (_cache[83] = __mf_84("span", { class: "vn-lineage-tag" }, "最初文件名", -1)),
										_cache[84] || (_cache[84] = __mf_84("span", null, "识别与字段比较仍使用最初文件名：", -1)),
										__mf_84("span", {
											class: "vn-mono vn-lineage-name",
											title: item.origin_path
										}, __mf_61(item.origin_name), 9, _hoisted_145)
									])) : __mf_82("", true),
									item.preview_token && !item._renamed ? (__mf_132(), __mf_83("div", _hoisted_146, [
										__mf_84("label", {
											class: "vn-manual-label",
											for: "vn-manual-name-" + idx
										}, [..._cache[85] || (_cache[85] = [__mf_90("新文件名 ", -1), __mf_84("span", null, "可手动编辑", -1)])], 8, _hoisted_147),
										__mf_84("div", _hoisted_148, [__mf_84("input", {
											id: "vn-manual-name-" + idx,
											class: "vn-input vn-mono vn-manual-input",
											type: "text",
											spellcheck: "false",
											autocomplete: "off",
											value: effectiveNewName(item),
											onInput: ($event) => setManualName(item, $event)
										}, null, 40, _hoisted_149), __mf_84("button", {
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-ghost",
											onClick: ($event) => resetManualName(item)
										}, "恢复自动", 8, _hoisted_150)]),
										manualNameError(item) ? (__mf_132(), __mf_83("p", _hoisted_151, __mf_61(manualNameError(item)), 1)) : item._manual_name !== void 0 && effectiveNewName(item) !== item.new_name ? (__mf_132(), __mf_83("p", _hoisted_152, "正在使用手动文件名；确认改名后以它为准。")) : __mf_82("", true)
									])) : __mf_82("", true),
									item.error || item._renameError ? (__mf_132(), __mf_83("p", _hoisted_153, __mf_61(item.error || item._renameError), 1)) : __mf_82("", true),
									item.warnings && item.warnings.length ? (__mf_132(), __mf_83("ul", _hoisted_154, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.warnings, (w, wi) => {
										return __mf_132(), __mf_83("li", { key: wi }, "⚠ " + __mf_61(w), 1);
									}), 128))])) : __mf_82("", true),
									item.batch_differences && item.batch_differences.length ? (__mf_132(), __mf_83("ul", _hoisted_155, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.batch_differences, (d, di) => {
										return __mf_132(), __mf_83("li", { key: di }, "⚑ " + __mf_61(d), 1);
									}), 128))])) : __mf_82("", true),
									__mf_84("div", _hoisted_156, [
										item.recognized ? (__mf_132(), __mf_83("span", _hoisted_157, "识别 · " + __mf_61(recognitionLine(item.recognized)), 1)) : (__mf_132(), __mf_83("span", _hoisted_158, "未识别")),
										item.recognized && item.recognized.original_language ? (__mf_132(), __mf_83("span", _hoisted_159, "原语种 " + __mf_61(item.recognized.original_language), 1)) : __mf_82("", true),
										tmdbUrl(item.recognized) ? (__mf_132(), __mf_83("a", {
											key: 3,
											class: "vn-tmdb-link",
											href: tmdbUrl(item.recognized),
											target: "_blank",
											rel: "noopener noreferrer",
											title: "在新标签页打开 TMDB"
										}, "在 TMDB 查看 ↗", 8, _hoisted_160)) : __mf_82("", true),
										item.probe && item.probe.ok === false ? (__mf_132(), __mf_83("span", _hoisted_161, "ffprobe 未成功")) : __mf_82("", true),
										item.batch_applied ? (__mf_132(), __mf_83("span", _hoisted_162, "批次基准已应用")) : __mf_82("", true),
										item.batch_applied && batchMappingLabel(item) ? (__mf_132(), __mf_83("span", _hoisted_163, __mf_61(batchMappingLabel(item)), 1)) : __mf_82("", true),
										item.applied_candidate && !item.batch_applied ? (__mf_132(), __mf_83("span", _hoisted_164, "TMDB 人工指定")) : __mf_82("", true),
										item.applied_overrides && Object.keys(item.applied_overrides).length && !item.batch_applied ? (__mf_132(), __mf_83("span", _hoisted_165, "字段已手动修正")) : __mf_82("", true)
									]),
									editState[item.path] && editState[item.path].open ? (__mf_132(), __mf_83("div", _hoisted_166, [
										_cache[105] || (_cache[105] = __mf_84("div", { class: "vn-correct-head" }, [__mf_84("strong", null, "人工纠错"), __mf_84("span", null, "用 TMDB ID 重新识别，或直接编辑识别字段与原文件名信息（剪辑版本、平台、来源、REMUX、发布修订、制作组）。ffprobe 技术参数保持只读；确认改名后修正随这个文件保存。")], -1)),
										__mf_84("div", _hoisted_167, [
											__mf_84("label", _hoisted_168, [_cache[86] || (_cache[86] = __mf_84("span", null, "TMDB ID", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].tmdbId = $event,
												class: "vn-input",
												type: "text",
												inputmode: "numeric",
												autocomplete: "off",
												placeholder: "例如 226145",
												onKeydown: __mf_23(__mf_24(($event) => applyTmdbId(item), ["prevent"]), ["enter"])
											}, null, 40, _hoisted_169), [[
												__mf_21,
												editState[item.path].tmdbId,
												void 0,
												{ trim: true }
											]])]),
											__mf_84("label", _hoisted_170, [_cache[88] || (_cache[88] = __mf_84("span", null, "类型", -1)), __mf_168(__mf_84("select", {
												"onUpdate:modelValue": ($event) => editState[item.path].tmdbType = $event,
												class: "vn-input"
											}, [..._cache[87] || (_cache[87] = [
												__mf_84("option", { value: "auto" }, "自动（先电影后剧集）", -1),
												__mf_84("option", { value: "电影" }, "电影", -1),
												__mf_84("option", { value: "电视剧" }, "电视剧", -1)
											])], 8, _hoisted_171), [[__mf_20, editState[item.path].tmdbType]])]),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary vn-correct-submit",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => applyTmdbId(item)
											}, __mf_61(editState[item.path].busy ? "处理中…" : "按 TMDB ID 重新识别"), 9, _hoisted_172)
										]),
										_cache[106] || (_cache[106] = __mf_84("div", { class: "vn-correct-rule" }, [__mf_84("span", null, "或手动编辑识别字段与原文件名信息")], -1)),
										__mf_84("div", _hoisted_173, [
											__mf_84("label", _hoisted_174, [_cache[89] || (_cache[89] = __mf_84("span", null, "标题 title", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_175), [[__mf_21, editState[item.path].fields.title]])]),
											__mf_84("label", _hoisted_176, [_cache[90] || (_cache[90] = __mf_84("span", null, "原始标题 original_title", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.original_title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_177), [[__mf_21, editState[item.path].fields.original_title]])]),
											__mf_84("label", _hoisted_178, [_cache[91] || (_cache[91] = __mf_84("span", null, "英文标题 en_title", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.en_title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_179), [[__mf_21, editState[item.path].fields.en_title]])]),
											__mf_84("label", _hoisted_180, [_cache[92] || (_cache[92] = __mf_84("span", null, "原语种 original_language", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.original_language = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "zh / en / ja…"
											}, null, 8, _hoisted_181), [[__mf_21, editState[item.path].fields.original_language]])]),
											__mf_84("label", _hoisted_182, [_cache[93] || (_cache[93] = __mf_84("span", null, "年份 year", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.year = $event,
												class: "vn-input",
												type: "text",
												inputmode: "numeric",
												autocomplete: "off"
											}, null, 8, _hoisted_183), [[__mf_21, editState[item.path].fields.year]])]),
											__mf_84("label", _hoisted_184, [_cache[95] || (_cache[95] = __mf_84("span", null, "类型 type", -1)), __mf_168(__mf_84("select", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.type = $event,
												class: "vn-input"
											}, [..._cache[94] || (_cache[94] = [__mf_84("option", { value: "电影" }, "电影", -1), __mf_84("option", { value: "电视剧" }, "电视剧", -1)])], 8, _hoisted_185), [[__mf_20, editState[item.path].fields.type]])]),
											__mf_84("label", _hoisted_186, [_cache[96] || (_cache[96] = __mf_84("span", null, "季 season（仅电视剧）", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.season = $event,
												class: "vn-input",
												type: "number",
												min: "0",
												step: "1",
												disabled: editState[item.path].fields.type === "电影"
											}, null, 8, _hoisted_187), [[__mf_21, editState[item.path].fields.season]])]),
											__mf_84("label", _hoisted_188, [_cache[97] || (_cache[97] = __mf_84("span", null, "集 episode（仅电视剧）", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.episode = $event,
												class: "vn-input",
												type: "number",
												min: "0",
												step: "1",
												disabled: editState[item.path].fields.type === "电影"
											}, null, 8, _hoisted_189), [[__mf_21, editState[item.path].fields.episode]])]),
											_cache[104] || (_cache[104] = __mf_84("div", { class: "vn-edit-section-title" }, "原文件名信息（provenance）", -1)),
											__mf_84("label", _hoisted_190, [_cache[98] || (_cache[98] = __mf_84("span", null, "剪辑版本 edition", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.edition = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "Director's Cut / Extended / Uncut…"
											}, null, 8, _hoisted_191), [[__mf_21, editState[item.path].fields.edition]])]),
											__mf_84("label", _hoisted_192, [_cache[99] || (_cache[99] = __mf_84("span", null, "平台 web_source", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.web_source = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "NF / DSNP / AMZN / TVB…"
											}, null, 8, _hoisted_193), [[__mf_21, editState[item.path].fields.web_source]])]),
											__mf_84("label", _hoisted_194, [_cache[100] || (_cache[100] = __mf_84("span", null, "来源 resource_type", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.resource_type = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "WEB-DL / BluRay / BDRip / HDTV…"
											}, null, 8, _hoisted_195), [[__mf_21, editState[item.path].fields.resource_type]])]),
											__mf_84("label", _hoisted_196, [_cache[101] || (_cache[101] = __mf_84("span", null, "发布修订 revision", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.revision = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "PROPER / REPACK / RERIP…"
											}, null, 8, _hoisted_197), [[__mf_21, editState[item.path].fields.revision]])]),
											__mf_84("label", _hoisted_198, [_cache[102] || (_cache[102] = __mf_84("span", null, "制作组 release_group", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.release_group = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "留空则使用 NoGroup"
											}, null, 8, _hoisted_199), [[__mf_21, editState[item.path].fields.release_group]])]),
											__mf_84("label", _hoisted_200, [__mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.remux = $event,
												type: "checkbox"
											}, null, 8, _hoisted_201), [[__mf_17, editState[item.path].fields.remux]]), _cache[103] || (_cache[103] = __mf_84("span", null, "REMUX", -1))])
										]),
										__mf_84("div", _hoisted_202, [
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => applyManualFields(item)
											}, __mf_61(editState[item.path].busy ? "重算中…" : "应用字段并重算"), 9, _hoisted_203),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm",
												disabled: editState[item.path].busy,
												onClick: ($event) => resetEditForm(item)
											}, "重置表单", 8, _hoisted_204),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-ghost",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												title: "忽略保存的人工修正，重新按最初文件名自动识别",
												onClick: ($event) => resetAutoRecognition(item)
											}, "恢复自动识别", 8, _hoisted_205)
										]),
										editState[item.path].error ? (__mf_132(), __mf_83("p", _hoisted_206, __mf_61(editState[item.path].error), 1)) : __mf_82("", true),
										_cache[107] || (_cache[107] = __mf_84("p", { class: "vn-correct-hint" }, "人工修改的字段来源会标为「手动修正」；清空是有效的修正（制作组清空后回退为 NoGroup）。重置表单只还原输入框；恢复自动识别才会丢弃已保存的修正。分辨率、视频编码、位深、HDR 特效、帧率、音频编码、声道、Atmos、音轨数由 ffprobe 读取，不提供人工修改。", -1))
									])) : __mf_82("", true),
									__mf_84("details", _hoisted_207, [
										__mf_84("summary", null, [_cache[108] || (_cache[108] = __mf_90("字段明细 ", -1)), __mf_84("span", _hoisted_208, __mf_61(item.fields ? item.fields.length : 0), 1)]),
										__mf_84("div", _hoisted_209, [item.fields && item.fields.length ? (__mf_132(), __mf_83("table", _hoisted_210, [_cache[109] || (_cache[109] = __mf_84("thead", null, [__mf_84("tr", null, [
											__mf_84("th", null, "字段"),
											__mf_84("th", null, "值"),
											__mf_84("th", null, "来源"),
											__mf_84("th", null, "ffprobe 获得的值"),
											__mf_84("th", null, "原文件名推断获得的值")
										])], -1)), __mf_84("tbody", null, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.fields, (field, fi) => {
											return __mf_132(), __mf_83("tr", { key: field.key || fi }, [
												__mf_84("td", _hoisted_211, __mf_61(field.label || field.key), 1),
												__mf_84("td", _hoisted_212, __mf_61(showValue(field.value)), 1),
												__mf_84("td", null, [__mf_84("span", _hoisted_213, __mf_61(field.source || ""), 1)]),
												__mf_84("td", _hoisted_214, __mf_61(field.probe_value || ""), 1),
												__mf_84("td", _hoisted_215, __mf_61(field.filename_value || ""), 1)
											]);
										}), 128))])])) : __mf_82("", true)]),
										!item.fields || !item.fields.length ? (__mf_132(), __mf_83("p", _hoisted_216, "没有字段明细。")) : __mf_82("", true)
									]),
									__mf_84("div", _hoisted_217, [item.probe && item.probe.ok ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
										__mf_84("div", _hoisted_218, [_cache[110] || (_cache[110] = __mf_90("音轨 ", -1)), __mf_84("span", _hoisted_219, __mf_61(item.probe.audio_count !== void 0 && item.probe.audio_count !== null ? item.probe.audio_count : (item.probe.audio_tracks || []).length), 1)]),
										item.probe.audio_tracks && item.probe.audio_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_220, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.audio_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: ti }, [
												__mf_84("span", _hoisted_221, "音轨 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.audio_channels,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_222, "默认")) : __mf_82("", true),
												t.atmos ? (__mf_132(), __mf_83("span", _hoisted_223, "Atmos")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_224, "没有检测到音轨。")),
										__mf_84("div", _hoisted_225, [_cache[111] || (_cache[111] = __mf_90("字幕 ", -1)), __mf_84("span", _hoisted_226, __mf_61(item.probe.subtitle_count || 0), 1)]),
										item.probe.subtitle_tracks && item.probe.subtitle_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_227, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.subtitle_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: t.index !== void 0 ? t.index : ti }, [
												__mf_84("span", _hoisted_228, "字幕 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_229, "默认")) : __mf_82("", true),
												t.forced ? (__mf_132(), __mf_83("span", _hoisted_230, "强制")) : __mf_82("", true),
												t.hearing_impaired ? (__mf_132(), __mf_83("span", _hoisted_231, "SDH")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_232, "没有内嵌字幕（外挂 .srt/.ass 文件不在视频流里，ffprobe 对视频看不出来）。")),
										__mf_84("p", _hoisted_233, "探测方式：" + __mf_61(item.probe.source || "—"), 1)
									], 64)) : (__mf_132(), __mf_83("p", _hoisted_234, __mf_61(item.probe && item.probe.error || "ffprobe 未运行或没有返回结果。"), 1))]),
									candState[item.path] && candState[item.path].open ? (__mf_132(), __mf_83("div", _hoisted_235, [
										__mf_84("div", _hoisted_236, [_cache[112] || (_cache[112] = __mf_84("strong", null, "搜索 TMDB 候选", -1)), candState[item.path].query ? (__mf_132(), __mf_83("span", _hoisted_237, "查询词：" + __mf_61(candState[item.path].query), 1)) : __mf_82("", true)]),
										__mf_84("div", _hoisted_238, [
											__mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => candState[item.path].query = $event,
												class: "vn-input",
												type: "text",
												placeholder: "可修改查询词后重新搜索",
												onKeydown: __mf_23(__mf_24(($event) => searchCandidates(item), ["prevent"]), ["enter"])
											}, null, 40, _hoisted_239), [[__mf_21, candState[item.path].query]]),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm",
												disabled: candState[item.path].loading,
												onClick: ($event) => searchCandidates(item)
											}, __mf_61(candState[item.path].loading ? "搜索中…" : "搜索候选"), 9, _hoisted_240),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-ghost",
												onClick: ($event) => candState[item.path].open = false
											}, "收起", 8, _hoisted_241)
										]),
										candState[item.path].error ? (__mf_132(), __mf_83("p", _hoisted_242, __mf_61(candState[item.path].error), 1)) : !candState[item.path].loading && candState[item.path].searched && !candState[item.path].list.length ? (__mf_132(), __mf_83("p", _hoisted_243, "没有找到候选，可以换个查询词再试。")) : __mf_82("", true),
										candState[item.path].list.length ? (__mf_132(), __mf_83("ul", _hoisted_244, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(candState[item.path].list, (c, ci) => {
											return __mf_132(), __mf_83("li", {
												key: candidateKey(c, ci),
												class: "vn-cand-item"
											}, [__mf_84("div", _hoisted_245, [
												__mf_84("div", null, [
													__mf_84("strong", null, __mf_61(c.title || "（无标题）"), 1),
													_cache[113] || (_cache[113] = __mf_90(" ", -1)),
													c.year ? (__mf_132(), __mf_83("span", _hoisted_246, "(" + __mf_61(c.year) + ")", 1)) : __mf_82("", true)
												]),
												candidateAlt(c) ? (__mf_132(), __mf_83("div", _hoisted_247, __mf_61(candidateAlt(c)), 1)) : __mf_82("", true),
												__mf_84("div", _hoisted_248, [__mf_90(__mf_61(c.type || "未知类型") + " · " + __mf_61(c.media_source) + " · ID " + __mf_61(c.media_id), 1), c.tmdb_id ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_90(" · TMDB " + __mf_61(c.tmdb_id), 1)], 64)) : __mf_82("", true)])
											]), __mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary",
												disabled: previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => useCandidate(item, c)
											}, "用此候选重试", 8, _hoisted_249)]);
										}), 128))])) : __mf_82("", true)
									])) : __mf_82("", true)
								], 42, _hoisted_126);
							}), 128))]),
							isMultiMode.value && filteredItems.value.length ? (__mf_132(), __mf_83("nav", _hoisted_250, [
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value <= 1,
									onClick: _cache[34] || (_cache[34] = ($event) => goDirPage(-1))
								}, "上一页", 8, _hoisted_251),
								__mf_84("span", _hoisted_252, [
									_cache[114] || (_cache[114] = __mf_90("第 ", -1)),
									__mf_84("strong", null, __mf_61(currentPage.value), 1),
									__mf_90(" / " + __mf_61(pageCount.value) + " 页 ", 1),
									__mf_84("span", _hoisted_253, "· 匹配 " + __mf_61(filteredItems.value.length) + " 项，共 " + __mf_61(previewSummary.value.total) + " 项", 1)
								]),
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value >= pageCount.value,
									onClick: _cache[35] || (_cache[35] = ($event) => goDirPage(1))
								}, "下一页", 8, _hoisted_254)
							])) : __mf_82("", true)
						], 64)) : __mf_82("", true)
					]),
					preview.value && isMultiMode.value ? (__mf_132(), __mf_83("footer", _hoisted_255, [
						_cache[115] || (_cache[115] = __mf_84("span", { class: "vn-muted vn-small" }, "已选择文件会逐项生成预览；确认后将依次改名。", -1)),
						_cache[116] || (_cache[116] = __mf_84("span", { class: "vn-grow" }, null, -1)),
						__mf_84("button", {
							type: "button",
							class: "vn-btn vn-btn-primary",
							disabled: !readyItems.value.length || isJobRunning.value || batchRenaming.value,
							onClick: confirmAllReady
						}, __mf_61(batchRenaming.value ? `改名中 ${batchState.done}/${batchState.total}` : `${previewSummary.value.review ? "确认一致项" : "确认改名全部"}（${readyItems.value.length}）`), 9, _hoisted_256),
						__mf_84("button", {
							type: "button",
							class: "vn-btn",
							onClick: closeModal
						}, "关闭")
					])) : __mf_82("", true)
				])])) : __mf_82("", true)]))
			]);
		};
	}
}, [["__scopeId", "data-v-069bc44e"]]);
// src/components/HistoryWorkspace.vue
var _hoisted_1$1 = { class: "vn-history" };
var _hoisted_2$1 = { class: "vn-history-top" };
var _hoisted_3$1 = { class: "vn-history-counts" };
var _hoisted_4$1 = { class: "vn-history-pill" };
var _hoisted_5$1 = { key: 0 };
var _hoisted_6$1 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_7 = { class: "vn-history-tools" };
var _hoisted_8 = { class: "vn-history-search" };
var _hoisted_9 = { class: "vn-group-select" };
var _hoisted_10 = ["disabled"];
var _hoisted_11 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_12 = {
	key: 2,
	class: "vn-history-empty"
};
var _hoisted_13 = {
	key: 3,
	class: "vn-history-empty"
};
var _hoisted_14 = {
	key: 4,
	class: "vn-history-empty"
};
var _hoisted_15 = ["aria-expanded", "onClick"];
var _hoisted_16 = {
	class: "vn-group-chev",
	"aria-hidden": "true"
};
var _hoisted_17 = { class: "vn-group-label" };
var _hoisted_18 = { class: "vn-group-count" };
var _hoisted_19 = {
	key: 0,
	class: "vn-record-list"
};
var _hoisted_20 = {
	class: "vn-record-avatar",
	"aria-hidden": "true"
};
var _hoisted_21 = { class: "vn-record-main" };
var _hoisted_22 = { class: "vn-record-title-row" };
var _hoisted_23 = { class: "vn-record-title" };
var _hoisted_24 = {
	key: 0,
	class: "vn-record-sub"
};
var _hoisted_25 = { class: "vn-record-timeline" };
var _hoisted_26 = { class: "vn-record-path" };
var _hoisted_27 = ["title"];
var _hoisted_28 = { class: "vn-record-path" };
var _hoisted_29 = ["title"];
var _hoisted_30 = {
	key: 0,
	class: "vn-record-undone"
};
var _hoisted_31 = {
	key: 1,
	class: "vn-record-origin"
};
var _hoisted_32 = ["title"];
var _hoisted_33 = { class: "vn-record-side" };
var _hoisted_34 = {
	key: 0,
	class: "vn-record-size"
};
var _hoisted_35 = ["title"];
var _hoisted_36 = ["onClick"];
var _hoisted_37 = ["disabled", "onClick"];
var _hoisted_38 = { class: "vn-history-foot" };
var _hoisted_39 = { class: "vn-page-size-label" };
var _hoisted_40 = { class: "vn-history-range" };
var _hoisted_41 = {
	class: "vn-page-buttons",
	"aria-label": "改名记录分页"
};
var _hoisted_42 = ["disabled"];
var _hoisted_43 = ["onClick"];
var _hoisted_44 = ["disabled"];
var HistoryWorkspace_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "HistoryWorkspace",
	props: {
		api: {
			type: Object,
			default: () => ({})
		},
		pluginId: {
			type: String,
			default: "VideoNormalizer"
		}
	},
	emits: ["changed", "reopen"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = __mf_112("moviepilot:toast", null);
		const client = __mf_80(() => createClient(props.api, props.pluginId));
		const records = __mf_45([]);
		const loading = __mf_45(false);
		const error = __mf_45("");
		const search = __mf_45("");
		const groupBy = __mf_45("date");
		const page = __mf_45(1);
		const pageSize = __mf_45(20);
		const collapsed = __mf_45(/* @__PURE__ */ new Set());
		const rollingId = __mf_45("");
		const flash = __mf_45(null);
		let flashSeq = 0;
		let flashTimer = null;
		function notify(kind, text) {
			flash.value = {
				kind,
				text
			};
			const seq = ++flashSeq;
			if (flashTimer) clearTimeout(flashTimer);
			flashTimer = setTimeout(() => {
				if (seq === flashSeq) flash.value = null;
			}, kind === "error" ? 12e3 : 8e3);
			try {
				const fn = toast && toast[kind];
				if (typeof fn === "function") fn(text);
			} catch (e) {}
		}
		function statusLabel(status) {
			if (status === "completed") return "已完成";
			if (status === "undone") return "已回滚";
			return status || "未知状态";
		}
		function displayTime(ts) {
			if (!ts) return "—";
			return String(ts).replace("T", " ").slice(0, 19);
		}
		function avatarChar(record) {
			const title = String(record && record.title || "").trim();
			if (!title) return "改";
			return Array.from(title)[0];
		}
		async function loadHistory() {
			loading.value = true;
			error.value = "";
			try {
				const data = await client.value.get("history");
				records.value = data && Array.isArray(data.items) ? data.items : [];
				const pageCountNow = Math.max(1, Math.ceil(filteredRecords.value.length / pageSize.value));
				if (page.value > pageCountNow) page.value = pageCountNow;
			} catch (e) {
				error.value = errText(e);
				notify("error", "读取改名记录失败：" + error.value);
			} finally {
				loading.value = false;
			}
		}
		const filteredRecords = __mf_80(() => {
			const q = search.value.trim().toLowerCase();
			return (records.value || []).filter((r) => {
				if (!q) return true;
				return [
					r.title,
					r.year,
					r.original_name,
					r.new_name,
					r.original_path,
					r.new_path,
					r.tmdb_id
				].some((v) => String(v || "").toLowerCase().includes(q));
			}).slice().sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")));
		});
		const pageCount = __mf_80(() => Math.max(1, Math.ceil(filteredRecords.value.length / pageSize.value)));
		const currentPage = __mf_80(() => Math.min(Math.max(1, page.value), pageCount.value));
		const pagedRecords = __mf_80(() => {
			const start = (currentPage.value - 1) * pageSize.value;
			return filteredRecords.value.slice(start, start + pageSize.value);
		});
		const pageStart = __mf_80(() => {
			if (!filteredRecords.value.length) return 0;
			return (currentPage.value - 1) * pageSize.value + 1;
		});
		const pageEnd = __mf_80(() => Math.min(currentPage.value * pageSize.value, filteredRecords.value.length));
		const pageButtons = __mf_80(() => {
			const total = pageCount.value;
			const cur = currentPage.value;
			if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
			const set = /* @__PURE__ */ new Set([
				1,
				total,
				cur - 1,
				cur,
				cur + 1
			]);
			return Array.from(set).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
		});
		function groupKey(record) {
			if (groupBy.value === "date") return `date:${String(record.ts || "").slice(0, 10) || "未知日期"}`;
			if (groupBy.value === "title") return `title:${record.title || ""}|${record.year || ""}`;
			if (groupBy.value === "status") return `status:${record.status || "completed"}`;
			return "all";
		}
		function groupLabel(key, record) {
			if (groupBy.value === "date") return key.slice(5) || "未知日期";
			if (groupBy.value === "title") {
				const title = record.title || "未知作品";
				return record.year ? `${title} (${record.year})` : title;
			}
			if (groupBy.value === "status") return statusLabel(record.status);
			return "全部记录";
		}
		const groupedRecords = __mf_80(() => {
			const groups = [];
			const map = /* @__PURE__ */ new Map();
			for (const record of pagedRecords.value) {
				const key = groupKey(record);
				let group = map.get(key);
				if (!group) {
					group = {
						key: `${groupBy.value}|${key}`,
						label: groupLabel(key, record),
						items: []
					};
					map.set(key, group);
					groups.push(group);
				}
				group.items.push(record);
			}
			return groups;
		});
		function isCollapsed(group) {
			return collapsed.value.has(group.key);
		}
		function toggleGroup(group) {
			const next = new Set(collapsed.value);
			if (next.has(group.key)) next.delete(group.key);
			else next.add(group.key);
			collapsed.value = next;
		}
		function onSearchInput() {
			page.value = 1;
		}
		function onGroupChange() {
			page.value = 1;
			collapsed.value = /* @__PURE__ */ new Set();
		}
		function onPageSizeChange() {
			page.value = 1;
		}
		function goPage(target) {
			page.value = Math.min(Math.max(1, target), pageCount.value);
		}
		async function rollback(record) {
			if (!record || record.status !== "completed" || rollingId.value) return;
			rollingId.value = record.id;
			try {
				await client.value.post("rollback", { id: record.id });
				notify("success", "已回滚：" + (record.new_name || record.new_path || record.id));
				await loadHistory();
				emit("changed");
			} catch (e) {
				notify("error", "回滚失败：" + errText(e));
			} finally {
				rollingId.value = "";
			}
		}
		function reopenTarget(record) {
			if (!record) return null;
			if (record.lineage_id) {
				const latest = records.value.find((item) => item.lineage_id === record.lineage_id && item.status === "completed");
				if (latest) return latest;
			}
			return record.status === "completed" ? record : null;
		}
		function canReopen(record) {
			const target = reopenTarget(record);
			return !!(target && target.new_path);
		}
		function reopenRecord(record) {
			const target = reopenTarget(record);
			if (!target || !target.new_path) {
				notify("warning", "这条记录的当前文件路径不可用");
				return;
			}
			emit("reopen", {
				path: target.new_path,
				record: target
			});
		}
		__mf_126(async () => {
			await loadHistory();
		});
		__mf_122(() => {
			if (flashTimer) clearTimeout(flashTimer);
		});
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", _hoisted_1$1, [
				flash.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: __mf_58(["vn-flash", "vn-flash-" + flash.value.kind]),
					role: "status"
				}, [__mf_84("span", null, __mf_61(flash.value.text), 1), __mf_84("button", {
					type: "button",
					class: "vn-flash-close",
					"aria-label": "关闭提示",
					onClick: _cache[0] || (_cache[0] = ($event) => flash.value = null)
				}, "×")], 2)) : __mf_82("", true),
				__mf_84("div", _hoisted_2$1, [__mf_84("div", _hoisted_3$1, [__mf_84("span", _hoisted_4$1, [
					_cache[6] || (_cache[6] = __mf_90("共 ", -1)),
					__mf_84("strong", null, __mf_61(records.value.length), 1),
					_cache[7] || (_cache[7] = __mf_90(" 条记录", -1)),
					records.value.length ? (__mf_132(), __mf_83("span", _hoisted_5$1, " · " + __mf_61(pageCount.value) + " 页", 1)) : __mf_82("", true)
				]), search.value && records.value.length ? (__mf_132(), __mf_83("span", _hoisted_6$1, "筛选后 " + __mf_61(filteredRecords.value.length) + " 条", 1)) : __mf_82("", true)]), __mf_84("div", _hoisted_7, [
					__mf_84("label", _hoisted_8, [_cache[8] || (_cache[8] = __mf_84("span", {
						class: "vn-search-icon",
						"aria-hidden": "true"
					}, "⌕", -1)), __mf_168(__mf_84("input", {
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => search.value = $event),
						class: "vn-input vn-history-search-input",
						type: "search",
						placeholder: "搜索片名、旧文件名或路径…",
						"aria-label": "搜索改名记录",
						onInput: onSearchInput
					}, null, 544), [[__mf_21, search.value]])]),
					__mf_84("label", _hoisted_9, [_cache[10] || (_cache[10] = __mf_84("span", null, "分组", -1)), __mf_168(__mf_84("select", {
						"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => groupBy.value = $event),
						class: "vn-input vn-group-select-input",
						"aria-label": "记录分组方式",
						onChange: onGroupChange
					}, [..._cache[9] || (_cache[9] = [
						__mf_84("option", { value: "date" }, "按日期", -1),
						__mf_84("option", { value: "title" }, "按作品", -1),
						__mf_84("option", { value: "status" }, "按状态", -1),
						__mf_84("option", { value: "none" }, "不分组", -1)
					])], 544), [[__mf_20, groupBy.value]])]),
					__mf_84("button", {
						type: "button",
						class: "vn-icon-btn",
						disabled: loading.value,
						title: "刷新改名记录",
						"aria-label": "刷新改名记录",
						onClick: loadHistory
					}, "↻", 8, _hoisted_10)
				])]),
				error.value ? (__mf_132(), __mf_83("div", _hoisted_11, [__mf_90(__mf_61(error.value) + " ", 1), __mf_84("button", {
					type: "button",
					class: "vn-link-btn",
					onClick: loadHistory
				}, "重试")])) : __mf_82("", true),
				loading.value && !records.value.length ? (__mf_132(), __mf_83("div", _hoisted_12, "读取改名记录中…")) : !records.value.length ? (__mf_132(), __mf_83("div", _hoisted_13, [..._cache[11] || (_cache[11] = [__mf_84("strong", null, "还没有改名记录", -1), __mf_84("span", null, "在「文件管理」里完成一次规范重命名后，修改前后的路径会显示在这里。", -1)])])) : !filteredRecords.value.length ? (__mf_132(), __mf_83("div", _hoisted_14, "没有匹配“" + __mf_61(search.value) + "”的改名记录。", 1)) : (__mf_132(), __mf_83(__mf_69, { key: 5 }, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(groupedRecords.value, (group) => {
					return __mf_132(), __mf_83("section", {
						key: group.key,
						class: "vn-group"
					}, [__mf_84("button", {
						type: "button",
						class: "vn-group-head",
						"aria-expanded": !isCollapsed(group),
						onClick: ($event) => toggleGroup(group)
					}, [
						__mf_84("span", _hoisted_16, __mf_61(isCollapsed(group) ? "▸" : "▾"), 1),
						__mf_84("span", _hoisted_17, __mf_61(group.label), 1),
						__mf_84("span", _hoisted_18, __mf_61(group.items.length) + " 条", 1)
					], 8, _hoisted_15), !isCollapsed(group) ? (__mf_132(), __mf_83("div", _hoisted_19, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(group.items, (r) => {
						return __mf_132(), __mf_83("article", {
							key: r.id,
							class: __mf_58(["vn-record", { "is-undone": r.status === "undone" }])
						}, [
							__mf_84("div", _hoisted_20, __mf_61(avatarChar(r)), 1),
							__mf_84("div", _hoisted_21, [
								__mf_84("div", _hoisted_22, [
									__mf_84("strong", _hoisted_23, __mf_61(r.title || "未知作品"), 1),
									r.media_type || r.year ? (__mf_132(), __mf_83("span", _hoisted_24, __mf_61([r.media_type, r.year].filter(Boolean).join(" / ")), 1)) : __mf_82("", true),
									__mf_84("span", { class: __mf_58(["vn-record-status", r.status === "completed" ? "is-done" : "is-undone"]) }, __mf_61(statusLabel(r.status)), 3)
								]),
								__mf_84("div", _hoisted_25, [__mf_84("div", _hoisted_26, [
									_cache[12] || (_cache[12] = __mf_84("span", {
										class: "vn-rail-dot",
										"aria-hidden": "true"
									}, null, -1)),
									_cache[13] || (_cache[13] = __mf_84("span", { class: "vn-path-label" }, "修改前", -1)),
									__mf_84("span", {
										class: "vn-path-text vn-mono",
										title: r.original_path
									}, __mf_61(r.original_path || r.original_name), 9, _hoisted_27)
								]), __mf_84("div", _hoisted_28, [
									_cache[14] || (_cache[14] = __mf_84("span", {
										class: "vn-rail-dot is-new",
										"aria-hidden": "true"
									}, null, -1)),
									_cache[15] || (_cache[15] = __mf_84("span", { class: "vn-path-label" }, "修改后", -1)),
									__mf_84("span", {
										class: "vn-path-text vn-mono is-new",
										title: r.new_path
									}, __mf_61(r.new_path || r.new_name), 9, _hoisted_29)
								])]),
								r.undone_at ? (__mf_132(), __mf_83("div", _hoisted_30, "回滚时间：" + __mf_61(displayTime(r.undone_at)), 1)) : __mf_82("", true),
								r.origin_name && r.origin_name !== r.original_name ? (__mf_132(), __mf_83("div", _hoisted_31, [_cache[16] || (_cache[16] = __mf_90(" 最初文件名：", -1)), __mf_84("span", {
									class: "vn-mono",
									title: r.origin_path
								}, __mf_61(r.origin_name), 9, _hoisted_32)])) : __mf_82("", true)
							]),
							__mf_84("div", _hoisted_33, [
								r.size !== null && r.size !== void 0 ? (__mf_132(), __mf_83("span", _hoisted_34, __mf_61(__mf_55(formatSize)(r.size)), 1)) : __mf_82("", true),
								__mf_84("span", {
									class: "vn-record-time",
									title: r.ts
								}, __mf_61(displayTime(r.ts)), 9, _hoisted_35),
								canReopen(r) ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: "vn-btn vn-btn-sm",
									onClick: ($event) => reopenRecord(r)
								}, "重新规范", 8, _hoisted_36)) : __mf_82("", true),
								r.status === "completed" ? (__mf_132(), __mf_83("button", {
									key: 2,
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: rollingId.value === r.id,
									onClick: ($event) => rollback(r)
								}, __mf_61(rollingId.value === r.id ? "回滚中…" : "回滚"), 9, _hoisted_37)) : __mf_82("", true)
							])
						], 2);
					}), 128))])) : __mf_82("", true)]);
				}), 128)), __mf_84("div", _hoisted_38, [
					__mf_84("label", _hoisted_39, [_cache[18] || (_cache[18] = __mf_90(" 每页 ", -1)), __mf_168(__mf_84("select", {
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => pageSize.value = $event),
						class: "vn-input vn-page-size-input",
						"aria-label": "每页记录数",
						onChange: onPageSizeChange
					}, [..._cache[17] || (_cache[17] = [
						__mf_84("option", { value: 20 }, "20", -1),
						__mf_84("option", { value: 50 }, "50", -1),
						__mf_84("option", { value: 100 }, "100", -1)
					])], 544), [[
						__mf_20,
						pageSize.value,
						void 0,
						{ number: true }
					]])]),
					__mf_84("span", _hoisted_40, __mf_61(pageStart.value) + " - " + __mf_61(pageEnd.value) + " / " + __mf_61(filteredRecords.value.length), 1),
					__mf_84("div", _hoisted_41, [
						__mf_84("button", {
							type: "button",
							class: "vn-page-btn",
							disabled: currentPage.value <= 1,
							"aria-label": "上一页",
							onClick: _cache[4] || (_cache[4] = ($event) => goPage(currentPage.value - 1))
						}, "‹", 8, _hoisted_42),
						(__mf_132(true), __mf_83(__mf_69, null, __mf_138(pageButtons.value, (p) => {
							return __mf_132(), __mf_83("button", {
								key: p,
								type: "button",
								class: __mf_58(["vn-page-btn", { "is-active": p === currentPage.value }]),
								onClick: ($event) => goPage(p)
							}, __mf_61(p), 11, _hoisted_43);
						}), 128)),
						__mf_84("button", {
							type: "button",
							class: "vn-page-btn",
							disabled: currentPage.value >= pageCount.value,
							"aria-label": "下一页",
							onClick: _cache[5] || (_cache[5] = ($event) => goPage(currentPage.value + 1))
						}, "›", 8, _hoisted_44)
					])
				])], 64))
			]);
		};
	}
}, [["__scopeId", "data-v-4dd8e4d4"]]);
// src/components/VideoNormalizerPanel.vue
var _hoisted_1 = {
	key: 0,
	class: "vn-api-missing"
};
var _hoisted_2 = { class: "vn-shell-head" };
var _hoisted_3 = { class: "vn-shell-tools" };
var _hoisted_4 = {
	class: "vn-tabs",
	role: "tablist",
	"aria-label": "视频规范命名标签页"
};
var _hoisted_5 = ["aria-selected"];
var _hoisted_6 = ["aria-selected"];
var VideoNormalizerPanel_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "VideoNormalizerPanel",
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
		},
		view: {
			type: String,
			default: "page"
		},
		showSettings: {
			type: Boolean,
			default: false
		}
	},
	emits: ["action"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const tab = __mf_45("rename");
		const renameRef = __mf_45(null);
		const hasApi = __mf_80(() => !!(props.api && typeof props.api.get === "function" && typeof props.api.post === "function"));
		function onChanged() {
			emit("action");
		}
		function onHistoryChanged() {
			emit("action");
			renameRef.value?.refresh?.();
		}
		function selectTab(next) {
			tab.value = next;
			if (next === "rename") renameRef.value?.refresh?.();
		}
		function onHistoryReopen(payload) {
			tab.value = "rename";
			__mf_119(() => {
				renameRef.value?.refresh?.();
				renameRef.value?.openRecord?.(payload);
			});
		}
		function refreshRename() {
			renameRef.value?.refresh?.();
		}
		return (_ctx, _cache) => {
			const _component_v_icon = __mf_140("v-icon");
			return __mf_132(), __mf_83("div", { class: __mf_58(["vn-shell", "vn-view-" + __props.view]) }, [!hasApi.value ? (__mf_132(), __mf_83("div", _hoisted_1, " 宿主 API 不可用。请从 MoviePilot 的插件页面打开「视频规范命名」。 ")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [
				__mf_84("header", _hoisted_2, [_cache[2] || (_cache[2] = __mf_84("h2", { class: "vn-page-title" }, "视频规范命名", -1)), __mf_84("div", _hoisted_3, [__mf_84("div", _hoisted_4, [__mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "rename" }]),
					role: "tab",
					"aria-selected": tab.value === "rename",
					onClick: _cache[0] || (_cache[0] = ($event) => selectTab("rename"))
				}, "文件管理", 10, _hoisted_5), __mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "history" }]),
					role: "tab",
					"aria-selected": tab.value === "history",
					onClick: _cache[1] || (_cache[1] = ($event) => selectTab("history"))
				}, "改名记录", 10, _hoisted_6)]), tab.value === "rename" ? (__mf_132(), __mf_83("button", {
					key: 0,
					type: "button",
					class: "vn-shell-refresh",
					title: "刷新当前目录",
					"aria-label": "刷新当前目录",
					onClick: refreshRename
				}, [__mf_91(_component_v_icon, {
					icon: "mdi-refresh",
					size: "24"
				})])) : __mf_82("", true)])]),
				__mf_168(__mf_91(RenameWorkspace_default, {
					ref_key: "renameRef",
					ref: renameRef,
					api: props.api,
					"plugin-id": props.pluginId,
					onChanged
				}, null, 8, ["api", "plugin-id"]), [[__mf_22, tab.value === "rename"]]),
				tab.value === "history" ? (__mf_132(), __mf_81(HistoryWorkspace_default, {
					key: 0,
					api: props.api,
					"plugin-id": props.pluginId,
					onChanged: onHistoryChanged,
					onReopen: onHistoryReopen
				}, null, 8, ["api", "plugin-id"])) : __mf_82("", true)
			], 64))], 2);
		};
	}
}, [["__scopeId", "data-v-41c22281"]]);
export { VideoNormalizerPanel_default as t };
