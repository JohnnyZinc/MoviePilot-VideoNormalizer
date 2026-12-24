import { A as __mf_58, B as __mf_90, F as __mf_80, I as __mf_81, L as __mf_82, M as __mf_61, N as __mf_69, P as __mf_73, R as __mf_83, T as __mf_45, V as __mf_91, _ as __mf_21, b as __mf_24, c as __mf_132, g as __mf_20, j as __mf_60, k as __mf_55, m as __mf_168, o as __mf_122, r as __mf_112, s as __mf_126, u as __mf_138, v as __mf_22, w as __mf_43, y as __mf_23, z as __mf_84 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-CjG80Rq7.js";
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
var _hoisted_2$2 = { class: "vn-card vn-browser-card" };
var _hoisted_3$2 = { class: "vn-path-bar" };
var _hoisted_4$2 = {
	class: "vn-crumbs",
	"aria-label": "当前目录"
};
var _hoisted_5$2 = {
	key: 0,
	class: "vn-crumb-sep",
	"aria-hidden": "true"
};
var _hoisted_6$1 = ["onClick"];
var _hoisted_7$1 = { class: "vn-path-actions" };
var _hoisted_8$1 = ["disabled"];
var _hoisted_9$1 = ["disabled"];
var _hoisted_10$1 = { class: "vn-path-jump" };
var _hoisted_11$1 = ["disabled"];
var _hoisted_12$1 = { class: "vn-browser-toolbar" };
var _hoisted_13$1 = { class: "vn-selection-tools" };
var _hoisted_14$1 = ["disabled"];
var _hoisted_15$1 = ["disabled"];
var _hoisted_16$1 = { key: 0 };
var _hoisted_17$1 = ["disabled"];
var _hoisted_18$1 = { class: "vn-search-box" };
var _hoisted_19$1 = {
	key: 0,
	class: "vn-error"
};
var _hoisted_20$1 = {
	key: 1,
	class: "vn-empty"
};
var _hoisted_21$1 = {
	key: 0,
	class: "vn-empty"
};
var _hoisted_22$1 = { class: "vn-table-wrap" };
var _hoisted_23$1 = { class: "vn-file-table" };
var _hoisted_24$1 = { class: "vn-col-check" };
var _hoisted_25$1 = ["checked", "disabled"];
var _hoisted_26$1 = { class: "vn-col-check" };
var _hoisted_27$1 = [
	"checked",
	"aria-label",
	"onChange"
];
var _hoisted_28$1 = { class: "vn-col-name" };
var _hoisted_29$1 = ["title", "onClick"];
var _hoisted_30$1 = { class: "vn-file-name" };
var _hoisted_31$1 = ["title", "onClick"];
var _hoisted_32$1 = { class: "vn-file-name" };
var _hoisted_33$1 = {
	key: 2,
	class: "vn-file-link is-static"
};
var _hoisted_34$1 = { class: "vn-file-name" };
var _hoisted_35$1 = { class: "vn-col-size" };
var _hoisted_36$1 = { class: "vn-col-time" };
var _hoisted_37$1 = { class: "vn-col-action" };
var _hoisted_38$1 = ["onClick"];
var _hoisted_39$1 = ["onClick"];
var _hoisted_40$1 = {
	key: 0,
	class: "vn-empty"
};
var _hoisted_41$1 = {
	key: 1,
	class: "vn-warn-line"
};
var _hoisted_42 = {
	class: "vn-modal",
	role: "dialog",
	"aria-modal": "true",
	"aria-label": "规范命名预览"
};
var _hoisted_43 = { class: "vn-modal-head" };
var _hoisted_44 = { class: "vn-modal-title" };
var _hoisted_45 = {
	key: 0,
	class: "vn-pill"
};
var _hoisted_46 = ["title"];
var _hoisted_47 = { class: "vn-modal-body" };
var _hoisted_48 = {
	key: 0,
	class: "vn-empty"
};
var _hoisted_49 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_50 = { class: "vn-modal-summary" };
var _hoisted_51 = { class: "vn-stat" };
var _hoisted_52 = { class: "vn-stat vn-stat-ready" };
var _hoisted_53 = {
	key: 0,
	class: "vn-stat vn-stat-done"
};
var _hoisted_54 = { class: "vn-stat vn-stat-unrec" };
var _hoisted_55 = { class: "vn-stat vn-stat-same" };
var _hoisted_56 = { class: "vn-stat vn-stat-error" };
var _hoisted_57 = {
	key: 1,
	class: "vn-stat vn-stat-warn"
};
var _hoisted_58 = {
	key: 2,
	class: "vn-modal-hint"
};
var _hoisted_59 = {
	key: 0,
	class: "vn-jobbar"
};
var _hoisted_60 = { class: "vn-job-head" };
var _hoisted_61 = { class: "vn-muted vn-small" };
var _hoisted_62 = { class: "vn-job-pct" };
var _hoisted_63 = ["aria-valuenow"];
var _hoisted_64 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_65 = {
	key: 2,
	class: "vn-dirrec"
};
var _hoisted_66 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_67 = ["href"];
var _hoisted_68 = {
	key: 3,
	class: "vn-preview-tools"
};
var _hoisted_69 = { class: "vn-preview-tools-row" };
var _hoisted_70 = { class: "vn-filter-row" };
var _hoisted_71 = {
	key: 4,
	class: "vn-empty"
};
var _hoisted_72 = {
	key: 5,
	class: "vn-empty"
};
var _hoisted_73 = { class: "vn-item-list" };
var _hoisted_74 = ["open", "onToggle"];
var _hoisted_75 = { class: "vn-item-summary" };
var _hoisted_76 = { class: "vn-num" };
var _hoisted_77 = ["title"];
var _hoisted_78 = ["title"];
var _hoisted_79 = { class: "vn-open-hint" };
var _hoisted_80 = { class: "vn-item-head" };
var _hoisted_81 = { class: "vn-item-id" };
var _hoisted_82 = ["title"];
var _hoisted_83 = { class: "vn-item-actions" };
var _hoisted_84 = ["onClick"];
var _hoisted_85 = ["disabled", "onClick"];
var _hoisted_86 = {
	key: 2,
	class: "vn-done-mark"
};
var _hoisted_87 = {
	key: 0,
	class: "vn-name-block"
};
var _hoisted_88 = { class: "vn-name-row" };
var _hoisted_89 = { class: "vn-filename vn-mono" };
var _hoisted_90 = { class: "vn-name-row vn-name-new" };
var _hoisted_91 = {
	key: 1,
	class: "vn-banner vn-banner-error"
};
var _hoisted_92 = {
	key: 2,
	class: "vn-warn-list"
};
var _hoisted_93 = { class: "vn-tags" };
var _hoisted_94 = {
	key: 0,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_95 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_96 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_97 = ["href"];
var _hoisted_98 = {
	key: 4,
	class: "vn-tag vn-tag-amber"
};
var _hoisted_99 = {
	class: "vn-details",
	open: ""
};
var _hoisted_100 = { class: "vn-count" };
var _hoisted_101 = { class: "vn-table-scroll" };
var _hoisted_102 = {
	key: 0,
	class: "vn-field-table vn-field-table-five"
};
var _hoisted_103 = { class: "vn-field-label" };
var _hoisted_104 = { class: "vn-field-value vn-mono" };
var _hoisted_105 = { class: "vn-source" };
var _hoisted_106 = { class: "vn-field-candidate vn-mono" };
var _hoisted_107 = { class: "vn-field-candidate vn-mono" };
var _hoisted_108 = {
	key: 0,
	class: "vn-muted vn-pad"
};
var _hoisted_109 = { class: "vn-streams" };
var _hoisted_110 = { class: "vn-stream-title" };
var _hoisted_111 = { class: "vn-count" };
var _hoisted_112 = {
	key: 0,
	class: "vn-audio-list"
};
var _hoisted_113 = { class: "vn-muted" };
var _hoisted_114 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_115 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_116 = {
	key: 1,
	class: "vn-muted vn-small"
};
var _hoisted_117 = { class: "vn-stream-title" };
var _hoisted_118 = { class: "vn-count" };
var _hoisted_119 = {
	key: 2,
	class: "vn-audio-list vn-subtitle-list"
};
var _hoisted_120 = { class: "vn-muted" };
var _hoisted_121 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_122 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_123 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_124 = {
	key: 3,
	class: "vn-muted vn-small"
};
var _hoisted_125 = { class: "vn-hint" };
var _hoisted_126 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_127 = {
	key: 3,
	class: "vn-candidates"
};
var _hoisted_128 = { class: "vn-cand-head" };
var _hoisted_129 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_130 = { class: "vn-cand-search" };
var _hoisted_131 = ["onUpdate:modelValue", "onKeydown"];
var _hoisted_132 = ["disabled", "onClick"];
var _hoisted_133 = ["onClick"];
var _hoisted_134 = {
	key: 0,
	class: "vn-banner vn-banner-error"
};
var _hoisted_135 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_136 = {
	key: 2,
	class: "vn-cand-list"
};
var _hoisted_137 = { class: "vn-cand-main" };
var _hoisted_138 = { key: 0 };
var _hoisted_139 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_140 = { class: "vn-muted vn-small" };
var _hoisted_141 = ["disabled", "onClick"];
var _hoisted_142 = {
	key: 6,
	class: "vn-pager",
	"aria-label": "预览分页"
};
var _hoisted_143 = ["disabled"];
var _hoisted_144 = { class: "vn-pager-info" };
var _hoisted_145 = { class: "vn-muted vn-small" };
var _hoisted_146 = ["disabled"];
var _hoisted_147 = {
	key: 0,
	class: "vn-modal-foot"
};
var _hoisted_148 = ["disabled"];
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
		const breadcrumbs = __mf_80(() => {
			const s = currentPath.value || "/";
			if (s === "/") return [{
				label: "根目录",
				path: "/"
			}];
			const parts = s.split("/").filter(Boolean);
			const out = [{
				label: "根目录",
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
		const filteredEntries = __mf_80(() => {
			const q = search.value.trim().toLowerCase();
			if (!q) return entries.value;
			return entries.value.filter((e) => String(e.name || "").toLowerCase().includes(q));
		});
		const mediaEntries = __mf_80(() => filteredEntries.value.filter((e) => e.type === "file" && e.is_media));
		const allVisibleSelected = __mf_80(() => {
			if (!mediaEntries.value.length) return false;
			return mediaEntries.value.every((e) => selected.value.includes(e.path));
		});
		__mf_80(() => selected.value.length);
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
		function showValue(value) {
			if (value === null || value === void 0 || value === "") return "—";
			if (typeof value === "boolean") return value ? "是" : "否";
			if (Array.isArray(value)) return value.length ? value.join(" / ") : "—";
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
			loadDirectory(p);
		}
		function openDirectory(entry) {
			if (entry && entry.type === "dir") loadDirectory(entry.path);
		}
		function toggleSelect(entry) {
			if (!entry || entry.type !== "file" || !entry.is_media) return;
			if (selected.value.includes(entry.path)) selected.value = selected.value.filter((p) => p !== entry.path);
			else selected.value = [...selected.value, entry.path];
		}
		function toggleSelectAll() {
			const visible = mediaEntries.value.map((e) => e.path);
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
		}
		__mf_126(async () => {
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
				preview.value = data || {};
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
			beginPreview(() => client.value.post("preview_selected", { paths }), `已选择 ${paths.length} 个文件`, true);
		}
		function previewCurrentDir() {
			if (!currentPath.value) return;
			beginPreview(() => client.value.post("preview", { path: currentPath.value }), currentPath.value, true);
		}
		function closeModal() {
			stopJobPolling();
			unlockBodyScroll();
			modalOpen.value = false;
			preview.value = null;
			previewError.value = "";
			if (renamedAny.value) {
				selected.value = [];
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
				ready: items.filter((x) => x.status === "ready" && !x._renamed).length,
				unrecognized: items.filter((x) => x.status === "unrecognized").length,
				same: items.filter((x) => x.status === "same").length,
				error: items.filter((x) => x.status === "error").length,
				renamed: items.filter((x) => x._renamed).length,
				warning_count: items.reduce((n, x) => n + (x.warnings && x.warnings.length || 0), 0)
			};
		});
		const dirStatusCounts = __mf_80(() => {
			const counts = {
				all: 0,
				ready: 0,
				unrecognized: 0,
				same: 0,
				error: 0
			};
			for (const item of preview.value && preview.value.items || []) {
				counts.all += 1;
				if (item.status === "ready" && item._renamed) continue;
				if (item && Object.prototype.hasOwnProperty.call(counts, item.status)) counts[item.status] += 1;
			}
			return counts;
		});
		const filteredItems = __mf_80(() => {
			const items = preview.value && Array.isArray(preview.value.items) ? preview.value.items : [];
			if (!isMultiMode.value) return items;
			const q = dirView.query.trim().toLowerCase();
			return items.filter((it) => {
				if (dirView.status === "ready" && (it.status !== "ready" || it._renamed)) return false;
				if (dirView.status !== "all" && dirView.status !== "ready" && it.status !== dirView.status) return false;
				if (!q) return true;
				return [
					it.old_name,
					it.new_name,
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
			return (preview.value && Array.isArray(preview.value.items) ? preview.value.items : []).filter((x) => x.status === "ready" && !x._renamed);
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
			await previewSinglePath(item.path, candidateBody, false);
		}
		async function confirmRename(item, opts = {}) {
			const silent = !!opts.silent;
			if (!item || item.status !== "ready" || item._renamed) return false;
			if (renamingPath.value || batchRenaming.value && !silent) return false;
			renamingPath.value = item.path;
			try {
				const data = await client.value.post("rename", {
					path: item.path,
					preview_token: item.preview_token
				});
				item._renamed = true;
				item.preview_token = "";
				delete item._renameError;
				renamedAny.value = true;
				if (!silent) {
					notify("success", `已改名：${data && data.new_name || item.new_name}`);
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
		__expose({ refresh: () => {
			if (currentPath.value) return loadDirectory(currentPath.value);
		} });
		__mf_122(() => {
			stopJobPolling();
			unlockBodyScroll();
			if (flashTimer) clearTimeout(flashTimer);
		});
		return (_ctx, _cache) => {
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
					__mf_84("div", _hoisted_3$2, [__mf_84("nav", _hoisted_4$2, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(breadcrumbs.value, (crumb, ci) => {
						return __mf_132(), __mf_83(__mf_69, { key: crumb.path }, [ci > 0 ? (__mf_132(), __mf_83("span", _hoisted_5$2, "›")) : __mf_82("", true), __mf_84("button", {
							type: "button",
							class: __mf_58(["vn-crumb", { "is-current": ci === breadcrumbs.value.length - 1 }]),
							onClick: ($event) => loadDirectory(crumb.path)
						}, __mf_61(crumb.label), 11, _hoisted_6$1)], 64);
					}), 128))]), __mf_84("div", _hoisted_7$1, [__mf_84("button", {
						type: "button",
						class: "vn-icon-btn",
						disabled: !parentPath.value || browsing.value,
						title: "上一级目录",
						"aria-label": "上一级目录",
						onClick: goParent
					}, "↑", 8, _hoisted_8$1), __mf_84("button", {
						type: "button",
						class: "vn-icon-btn",
						disabled: browsing.value || !currentPath.value,
						title: "刷新当前目录",
						"aria-label": "刷新当前目录",
						onClick: _cache[1] || (_cache[1] = ($event) => loadDirectory(currentPath.value))
					}, "↻", 8, _hoisted_9$1)])]),
					__mf_84("div", _hoisted_10$1, [__mf_168(__mf_84("input", {
						"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => jumpPath.value = $event),
						class: "vn-input vn-mono vn-jump-input",
						type: "text",
						placeholder: "输入 MoviePilot 容器可达的绝对路径，例如 /mnt/user/media",
						"aria-label": "前往路径",
						spellcheck: "false",
						onKeyup: __mf_23(submitJump, ["enter"])
					}, null, 544), [[__mf_21, jumpPath.value]]), __mf_84("button", {
						type: "button",
						class: "vn-btn",
						disabled: browsing.value,
						onClick: submitJump
					}, "前往", 8, _hoisted_11$1)]),
					__mf_84("div", _hoisted_12$1, [__mf_84("div", _hoisted_13$1, [
						__mf_84("button", {
							type: "button",
							class: "vn-btn vn-btn-sm",
							disabled: !mediaEntries.value.length,
							onClick: toggleSelectAll
						}, __mf_61(allVisibleSelected.value ? "取消全选" : "全选当前媒体"), 9, _hoisted_14$1),
						selected.value.length ? (__mf_132(), __mf_83("button", {
							key: 0,
							type: "button",
							class: "vn-btn vn-btn-sm vn-btn-ghost",
							onClick: clearSelection
						}, "清空选择")) : __mf_82("", true),
						__mf_84("button", {
							type: "button",
							class: "vn-btn vn-btn-sm vn-btn-primary",
							disabled: !selected.value.length || !selected.value.length,
							onClick: previewSelected
						}, [_cache[13] || (_cache[13] = __mf_90("规范重命名选中", -1)), selected.value.length ? (__mf_132(), __mf_83("span", _hoisted_16$1, "（" + __mf_61(selected.value.length) + "）", 1)) : __mf_82("", true)], 8, _hoisted_15$1),
						__mf_84("button", {
							type: "button",
							class: "vn-btn vn-btn-sm",
							disabled: !currentPath.value || browsing.value,
							title: "递归扫描此目录及其子目录下的全部媒体文件",
							onClick: previewCurrentDir
						}, "递归预览当前目录", 8, _hoisted_17$1)
					]), __mf_84("label", _hoisted_18$1, [_cache[14] || (_cache[14] = __mf_84("span", {
						class: "vn-search-icon",
						"aria-hidden": "true"
					}, "⌕", -1)), __mf_168(__mf_84("input", {
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => search.value = $event),
						class: "vn-input vn-search-input",
						type: "search",
						placeholder: "筛选当前目录文件名",
						"aria-label": "筛选当前目录"
					}, null, 512), [[__mf_21, search.value]])])]),
					_cache[22] || (_cache[22] = __mf_84("p", { class: "vn-hint vn-browser-hint" }, "点击媒体文件名打开预览；勾选多个文件可批量预览并确认改名。目录只作为浏览导航，本轮不会改名目录。所有插件进程可达的绝对路径均可浏览，不再需要根目录白名单。", -1)),
					browseError.value ? (__mf_132(), __mf_83("div", _hoisted_19$1, __mf_61(browseError.value), 1)) : __mf_82("", true),
					browsing.value ? (__mf_132(), __mf_83("div", _hoisted_20$1, "读取目录中…")) : (__mf_132(), __mf_83(__mf_69, { key: 2 }, [!entries.value.length ? (__mf_132(), __mf_83("div", _hoisted_21$1, "此目录为空。")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [
						__mf_84("div", _hoisted_22$1, [__mf_84("table", _hoisted_23$1, [__mf_84("thead", null, [__mf_84("tr", null, [
							__mf_84("th", _hoisted_24$1, [__mf_84("input", {
								type: "checkbox",
								checked: allVisibleSelected.value,
								disabled: !mediaEntries.value.length,
								"aria-label": "全选当前可见媒体文件",
								onChange: toggleSelectAll
							}, null, 40, _hoisted_25$1)]),
							_cache[15] || (_cache[15] = __mf_84("th", null, "文件名", -1)),
							_cache[16] || (_cache[16] = __mf_84("th", { class: "vn-col-size" }, "大小", -1)),
							_cache[17] || (_cache[17] = __mf_84("th", { class: "vn-col-time" }, "修改时间", -1)),
							_cache[18] || (_cache[18] = __mf_84("th", { class: "vn-col-action" }, null, -1))
						])]), __mf_84("tbody", null, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(filteredEntries.value, (entry) => {
							return __mf_132(), __mf_83("tr", {
								key: entry.path,
								class: __mf_58({
									"is-selected": selected.value.includes(entry.path),
									"is-dir": entry.type === "dir"
								})
							}, [
								__mf_84("td", _hoisted_26$1, [entry.type === "file" && entry.is_media ? (__mf_132(), __mf_83("input", {
									key: 0,
									type: "checkbox",
									checked: selected.value.includes(entry.path),
									"aria-label": "选择 " + entry.name,
									onChange: ($event) => toggleSelect(entry)
								}, null, 40, _hoisted_27$1)) : __mf_82("", true)]),
								__mf_84("td", _hoisted_28$1, [entry.type === "dir" ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: "vn-file-link",
									title: entry.path,
									onClick: ($event) => openDirectory(entry)
								}, [_cache[19] || (_cache[19] = __mf_84("span", {
									class: "vn-file-icon vn-folder-icon",
									"aria-hidden": "true"
								}, "▸", -1)), __mf_84("span", _hoisted_30$1, __mf_61(entry.name), 1)], 8, _hoisted_29$1)) : entry.is_media ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: "vn-file-link",
									title: entry.path,
									onClick: ($event) => openFile(entry)
								}, [_cache[20] || (_cache[20] = __mf_84("span", {
									class: "vn-file-icon vn-video-icon",
									"aria-hidden": "true"
								}, "▶", -1)), __mf_84("span", _hoisted_32$1, __mf_61(entry.name), 1)], 8, _hoisted_31$1)) : (__mf_132(), __mf_83("span", _hoisted_33$1, [_cache[21] || (_cache[21] = __mf_84("span", {
									class: "vn-file-icon vn-other-icon",
									"aria-hidden": "true"
								}, "·", -1)), __mf_84("span", _hoisted_34$1, __mf_61(entry.name), 1)]))]),
								__mf_84("td", _hoisted_35$1, __mf_61(entry.type === "file" ? __mf_55(formatSize)(entry.size) || "—" : "—"), 1),
								__mf_84("td", _hoisted_36$1, __mf_61(formatTime(entry.mtime)), 1),
								__mf_84("td", _hoisted_37$1, [entry.type === "file" && entry.is_media ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: "vn-link-btn",
									onClick: ($event) => openFile(entry)
								}, "预览", 8, _hoisted_38$1)) : entry.type === "dir" ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: "vn-link-btn",
									onClick: ($event) => openDirectory(entry)
								}, "打开", 8, _hoisted_39$1)) : __mf_82("", true)])
							], 2);
						}), 128))])])]),
						filteredEntries.value.length === 0 && search.value ? (__mf_132(), __mf_83("p", _hoisted_40$1, "没有匹配“" + __mf_61(search.value) + "”的目录项。", 1)) : __mf_82("", true),
						truncated.value ? (__mf_132(), __mf_83("p", _hoisted_41$1, "此目录共有 " + __mf_61(totalEntries.value) + " 项，只显示前 " + __mf_61(entries.value.length) + " 项；可用文件名筛选，或进入子目录处理。", 1)) : __mf_82("", true)
					], 64))], 64))
				]),
				(__mf_132(), __mf_81(__mf_73, { to: ".v-application" }, [modalOpen.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: "vn-modal-mask",
					role: "presentation",
					onClick: __mf_24(closeModal, ["self"])
				}, [__mf_84("section", _hoisted_42, [
					__mf_84("header", _hoisted_43, [__mf_84("div", _hoisted_44, [
						_cache[23] || (_cache[23] = __mf_84("h3", null, "规范命名预览", -1)),
						previewModeLabel.value ? (__mf_132(), __mf_83("span", _hoisted_45, __mf_61(previewModeLabel.value), 1)) : __mf_82("", true),
						previewLabel.value ? (__mf_132(), __mf_83("span", {
							key: 1,
							class: "vn-modal-source vn-mono",
							title: previewLabel.value
						}, __mf_61(previewLabel.value), 9, _hoisted_46)) : __mf_82("", true)
					]), __mf_84("button", {
						type: "button",
						class: "vn-icon-btn vn-modal-close",
						"aria-label": "关闭预览",
						onClick: closeModal
					}, "✕")]),
					__mf_84("div", _hoisted_47, [
						previewLoading.value ? (__mf_132(), __mf_83("div", _hoisted_48, "正在识别并调用 ffprobe…")) : __mf_82("", true),
						previewError.value ? (__mf_132(), __mf_83("div", _hoisted_49, __mf_61(previewError.value), 1)) : __mf_82("", true),
						preview.value ? (__mf_132(), __mf_83(__mf_69, { key: 2 }, [
							__mf_84("div", _hoisted_50, [
								__mf_84("span", _hoisted_51, [
									_cache[24] || (_cache[24] = __mf_90("共 ", -1)),
									__mf_84("strong", null, __mf_61(previewSummary.value.total), 1),
									_cache[25] || (_cache[25] = __mf_90(" 项", -1))
								]),
								__mf_84("span", _hoisted_52, [_cache[26] || (_cache[26] = __mf_90("可改名 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.ready), 1)]),
								previewSummary.value.renamed ? (__mf_132(), __mf_83("span", _hoisted_53, [_cache[27] || (_cache[27] = __mf_90("已改名 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.renamed), 1)])) : __mf_82("", true),
								__mf_84("span", _hoisted_54, [_cache[28] || (_cache[28] = __mf_90("未识别 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.unrecognized), 1)]),
								__mf_84("span", _hoisted_55, [_cache[29] || (_cache[29] = __mf_90("已规范 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.same), 1)]),
								__mf_84("span", _hoisted_56, [_cache[30] || (_cache[30] = __mf_90("错误 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.error), 1)]),
								previewSummary.value.warning_count ? (__mf_132(), __mf_83("span", _hoisted_57, [_cache[31] || (_cache[31] = __mf_90("警告 ", -1)), __mf_84("strong", null, __mf_61(previewSummary.value.warning_count), 1)])) : __mf_82("", true),
								isMultiMode.value ? (__mf_132(), __mf_83("span", _hoisted_58, "每个文件都会真实运行 ffprobe")) : __mf_82("", true)
							]),
							isJobRunning.value ? (__mf_132(), __mf_83("div", _hoisted_59, [
								__mf_84("div", _hoisted_60, [__mf_84("span", null, [
									_cache[32] || (_cache[32] = __mf_84("strong", null, "正在逐个运行 ffprobe", -1)),
									_cache[33] || (_cache[33] = __mf_90(" ", -1)),
									__mf_84("span", _hoisted_61, "已完成 " + __mf_61(preview.value.processed || 0) + " / " + __mf_61(preview.value.total || 0) + " 项", 1)
								]), __mf_84("span", _hoisted_62, __mf_61(jobPercent.value) + "%", 1)]),
								__mf_84("div", {
									class: "vn-progress",
									role: "progressbar",
									"aria-valuenow": jobPercent.value,
									"aria-valuemin": "0",
									"aria-valuemax": "100"
								}, [__mf_84("span", { style: __mf_60({ width: jobPercent.value + "%" }) }, null, 4)], 8, _hoisted_63),
								_cache[34] || (_cache[34] = __mf_84("p", { class: "vn-hint" }, "结果随进度逐步出现，不必等全部完成；已完成的项可以先确认改名。", -1))
							])) : __mf_82("", true),
							preview.value.state === "error" ? (__mf_132(), __mf_83("div", _hoisted_64, __mf_61(preview.value.error || "预览任务失败"), 1)) : __mf_82("", true),
							preview.value.directory_recognition ? (__mf_132(), __mf_83("section", _hoisted_65, [
								_cache[35] || (_cache[35] = __mf_84("span", { class: "vn-tag vn-tag-accent" }, "目录级识别", -1)),
								__mf_84("strong", null, __mf_61(recognitionLine(preview.value.directory_recognition)), 1),
								recognitionAlt(preview.value.directory_recognition) ? (__mf_132(), __mf_83("span", _hoisted_66, __mf_61(recognitionAlt(preview.value.directory_recognition)), 1)) : __mf_82("", true),
								tmdbUrl(preview.value.directory_recognition) ? (__mf_132(), __mf_83("a", {
									key: 1,
									class: "vn-tmdb-link",
									href: tmdbUrl(preview.value.directory_recognition),
									target: "_blank",
									rel: "noopener noreferrer",
									title: "在新标签页打开 TMDB"
								}, "在 TMDB 查看 ↗", 8, _hoisted_67)) : __mf_82("", true)
							])) : __mf_82("", true),
							isMultiMode.value && (preview.value.items || []).length ? (__mf_132(), __mf_83("div", _hoisted_68, [__mf_84("div", _hoisted_69, [__mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => dirView.query = $event),
								class: "vn-input vn-preview-search",
								type: "search",
								placeholder: "搜索旧名或新名…",
								"aria-label": "搜索预览项",
								onInput: onDirSearch
							}, null, 544), [[__mf_21, dirView.query]]), __mf_168(__mf_84("select", {
								"onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => dirView.pageSize = $event),
								class: "vn-input vn-page-size",
								"aria-label": "每页条数",
								onChange: onDirPageSize
							}, [..._cache[36] || (_cache[36] = [
								__mf_84("option", { value: 20 }, "20 条/页", -1),
								__mf_84("option", { value: 50 }, "50 条/页", -1),
								__mf_84("option", { value: 100 }, "100 条/页", -1)
							])], 544), [[
								__mf_20,
								dirView.pageSize,
								void 0,
								{ number: true }
							]])]), __mf_84("div", _hoisted_70, [
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "all" }]),
									onClick: _cache[6] || (_cache[6] = ($event) => setDirFilter("all"))
								}, "全部 " + __mf_61(dirStatusCounts.value.all), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "ready" }]),
									onClick: _cache[7] || (_cache[7] = ($event) => setDirFilter("ready"))
								}, "可改名 " + __mf_61(dirStatusCounts.value.ready), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "unrecognized" }]),
									onClick: _cache[8] || (_cache[8] = ($event) => setDirFilter("unrecognized"))
								}, "未识别 " + __mf_61(dirStatusCounts.value.unrecognized), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "same" }]),
									onClick: _cache[9] || (_cache[9] = ($event) => setDirFilter("same"))
								}, "已规范 " + __mf_61(dirStatusCounts.value.same), 3),
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "error" }]),
									onClick: _cache[10] || (_cache[10] = ($event) => setDirFilter("error"))
								}, "错误 " + __mf_61(dirStatusCounts.value.error), 3)
							])])) : __mf_82("", true),
							!isJobRunning.value && (!preview.value.items || !preview.value.items.length) ? (__mf_132(), __mf_83("div", _hoisted_71, "这个路径下没有可预览的媒体文件。")) : !isJobRunning.value && isMultiMode.value && !filteredItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_72, "没有符合当前搜索或筛选条件的项目。")) : __mf_82("", true),
							__mf_84("div", _hoisted_73, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(displayedItems.value, (item, idx) => {
								return __mf_132(), __mf_83("details", {
									key: item.path || idx,
									class: __mf_58(["vn-item", ["vn-item-" + (item.status || "error"), {
										"vn-item-renamed": item._renamed,
										"vn-dir-item": isMultiMode.value
									}]]),
									open: isMultiMode.value ? isDetailOpen(item) : true,
									onToggle: ($event) => isMultiMode.value && onItemToggle(item, $event)
								}, [
									__mf_84("summary", _hoisted_75, [
										__mf_84("span", { class: __mf_58(["vn-status-badge", "vn-st-" + (item.status || "error")]) }, __mf_61(item._renamed ? "已改名" : statusLabel(item.status)), 3),
										__mf_84("span", _hoisted_76, "#" + __mf_61(itemNumber(item)), 1),
										__mf_84("span", {
											class: "vn-sum-old vn-mono",
											title: item.old_name
										}, __mf_61(item.old_name), 9, _hoisted_77),
										_cache[37] || (_cache[37] = __mf_84("span", {
											class: "vn-sum-arrow",
											"aria-hidden": "true"
										}, "→", -1)),
										__mf_84("span", {
											class: __mf_58(["vn-sum-new vn-mono", { "vn-filename-empty": !item.new_name }]),
											title: item.new_name
										}, __mf_61(item.new_name || "（未生成）"), 11, _hoisted_78),
										__mf_84("span", _hoisted_79, __mf_61(isMultiMode.value ? isDetailOpen(item) ? "收起" : "详情" : ""), 1)
									]),
									__mf_84("div", _hoisted_80, [__mf_84("div", _hoisted_81, [__mf_84("span", { class: __mf_58(["vn-status-badge", "vn-st-" + (item.status || "error")]) }, __mf_61(item._renamed ? "已改名" : statusLabel(item.status)), 3), __mf_84("span", {
										class: "vn-item-dir vn-mono",
										title: item.path
									}, __mf_61(item.directory || ""), 9, _hoisted_82)]), __mf_84("div", _hoisted_83, [
										item.status === "unrecognized" && !item._renamed ? (__mf_132(), __mf_83("button", {
											key: 0,
											type: "button",
											class: "vn-btn vn-btn-sm",
											onClick: ($event) => toggleCandidates(item)
										}, __mf_61(candState[item.path] && candState[item.path].open ? "收起候选" : "搜候选"), 9, _hoisted_84)) : __mf_82("", true),
										item.status === "ready" && !item._renamed ? (__mf_132(), __mf_83("button", {
											key: 1,
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-primary",
											disabled: renamingPath.value === item.path || isJobRunning.value || batchRenaming.value,
											onClick: ($event) => confirmRename(item)
										}, __mf_61(renamingPath.value === item.path ? "改名中…" : "确认改名"), 9, _hoisted_85)) : __mf_82("", true),
										item._renamed ? (__mf_132(), __mf_83("span", _hoisted_86, "✓ 已改名")) : __mf_82("", true)
									])]),
									!isMultiMode.value ? (__mf_132(), __mf_83("div", _hoisted_87, [
										__mf_84("div", _hoisted_88, [_cache[38] || (_cache[38] = __mf_84("span", { class: "vn-name-tag" }, "旧名", -1)), __mf_84("span", _hoisted_89, __mf_61(item.old_name || ""), 1)]),
										_cache[40] || (_cache[40] = __mf_84("div", {
											class: "vn-name-arrow",
											"aria-hidden": "true"
										}, "↓", -1)),
										__mf_84("div", _hoisted_90, [_cache[39] || (_cache[39] = __mf_84("span", { class: "vn-name-tag" }, "新名", -1)), __mf_84("span", { class: __mf_58(["vn-filename vn-mono", { "vn-filename-empty": !item.new_name }]) }, __mf_61(item.new_name || "—（未生成）"), 3)])
									])) : __mf_82("", true),
									item.error || item._renameError ? (__mf_132(), __mf_83("p", _hoisted_91, __mf_61(item.error || item._renameError), 1)) : __mf_82("", true),
									item.warnings && item.warnings.length ? (__mf_132(), __mf_83("ul", _hoisted_92, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.warnings, (w, wi) => {
										return __mf_132(), __mf_83("li", { key: wi }, "⚠ " + __mf_61(w), 1);
									}), 128))])) : __mf_82("", true),
									__mf_84("div", _hoisted_93, [
										item.recognized ? (__mf_132(), __mf_83("span", _hoisted_94, "识别 · " + __mf_61(recognitionLine(item.recognized)), 1)) : (__mf_132(), __mf_83("span", _hoisted_95, "未识别")),
										item.recognized && item.recognized.original_language ? (__mf_132(), __mf_83("span", _hoisted_96, "原语种 " + __mf_61(item.recognized.original_language), 1)) : __mf_82("", true),
										tmdbUrl(item.recognized) ? (__mf_132(), __mf_83("a", {
											key: 3,
											class: "vn-tmdb-link",
											href: tmdbUrl(item.recognized),
											target: "_blank",
											rel: "noopener noreferrer",
											title: "在新标签页打开 TMDB"
										}, "在 TMDB 查看 ↗", 8, _hoisted_97)) : __mf_82("", true),
										item.probe && item.probe.ok === false ? (__mf_132(), __mf_83("span", _hoisted_98, "ffprobe 未成功")) : __mf_82("", true)
									]),
									__mf_84("details", _hoisted_99, [
										__mf_84("summary", null, [_cache[41] || (_cache[41] = __mf_90("字段明细 ", -1)), __mf_84("span", _hoisted_100, __mf_61(item.fields ? item.fields.length : 0), 1)]),
										__mf_84("div", _hoisted_101, [item.fields && item.fields.length ? (__mf_132(), __mf_83("table", _hoisted_102, [_cache[42] || (_cache[42] = __mf_84("thead", null, [__mf_84("tr", null, [
											__mf_84("th", null, "字段"),
											__mf_84("th", null, "值"),
											__mf_84("th", null, "来源"),
											__mf_84("th", null, "ffprobe 获得的值"),
											__mf_84("th", null, "原文件名推断获得的值")
										])], -1)), __mf_84("tbody", null, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.fields, (field, fi) => {
											return __mf_132(), __mf_83("tr", { key: field.key || fi }, [
												__mf_84("td", _hoisted_103, __mf_61(field.label || field.key), 1),
												__mf_84("td", _hoisted_104, __mf_61(showValue(field.value)), 1),
												__mf_84("td", null, [__mf_84("span", _hoisted_105, __mf_61(field.source || "—"), 1)]),
												__mf_84("td", _hoisted_106, __mf_61(field.probe_value || ""), 1),
												__mf_84("td", _hoisted_107, __mf_61(field.filename_value || ""), 1)
											]);
										}), 128))])])) : __mf_82("", true)]),
										!item.fields || !item.fields.length ? (__mf_132(), __mf_83("p", _hoisted_108, "没有字段明细。")) : __mf_82("", true)
									]),
									__mf_84("div", _hoisted_109, [item.probe && item.probe.ok ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
										__mf_84("div", _hoisted_110, [_cache[43] || (_cache[43] = __mf_90("音轨 ", -1)), __mf_84("span", _hoisted_111, __mf_61(item.probe.audio_count !== void 0 && item.probe.audio_count !== null ? item.probe.audio_count : (item.probe.audio_tracks || []).length), 1)]),
										item.probe.audio_tracks && item.probe.audio_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_112, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.audio_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: ti }, [
												__mf_84("span", _hoisted_113, "音轨 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.audio_channels,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_114, "默认")) : __mf_82("", true),
												t.atmos ? (__mf_132(), __mf_83("span", _hoisted_115, "Atmos")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_116, "没有检测到音轨。")),
										__mf_84("div", _hoisted_117, [_cache[44] || (_cache[44] = __mf_90("字幕 ", -1)), __mf_84("span", _hoisted_118, __mf_61(item.probe.subtitle_count || 0), 1)]),
										item.probe.subtitle_tracks && item.probe.subtitle_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_119, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.subtitle_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: t.index !== void 0 ? t.index : ti }, [
												__mf_84("span", _hoisted_120, "字幕 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_121, "默认")) : __mf_82("", true),
												t.forced ? (__mf_132(), __mf_83("span", _hoisted_122, "强制")) : __mf_82("", true),
												t.hearing_impaired ? (__mf_132(), __mf_83("span", _hoisted_123, "SDH")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_124, "没有内嵌字幕（外挂 .srt/.ass 文件不在视频流里，ffprobe 对视频看不出来）。")),
										__mf_84("p", _hoisted_125, "探测方式：" + __mf_61(item.probe.source || "—"), 1)
									], 64)) : (__mf_132(), __mf_83("p", _hoisted_126, __mf_61(item.probe && item.probe.error || "ffprobe 未运行或没有返回结果。"), 1))]),
									candState[item.path] && candState[item.path].open ? (__mf_132(), __mf_83("div", _hoisted_127, [
										__mf_84("div", _hoisted_128, [_cache[45] || (_cache[45] = __mf_84("strong", null, "搜索 TMDB 候选", -1)), candState[item.path].query ? (__mf_132(), __mf_83("span", _hoisted_129, "查询词：" + __mf_61(candState[item.path].query), 1)) : __mf_82("", true)]),
										__mf_84("div", _hoisted_130, [
											__mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => candState[item.path].query = $event,
												class: "vn-input",
												type: "text",
												placeholder: "可修改查询词后重新搜索",
												onKeydown: __mf_23(__mf_24(($event) => searchCandidates(item), ["prevent"]), ["enter"])
											}, null, 40, _hoisted_131), [[__mf_21, candState[item.path].query]]),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm",
												disabled: candState[item.path].loading,
												onClick: ($event) => searchCandidates(item)
											}, __mf_61(candState[item.path].loading ? "搜索中…" : "搜索候选"), 9, _hoisted_132),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-ghost",
												onClick: ($event) => candState[item.path].open = false
											}, "收起", 8, _hoisted_133)
										]),
										candState[item.path].error ? (__mf_132(), __mf_83("p", _hoisted_134, __mf_61(candState[item.path].error), 1)) : !candState[item.path].loading && candState[item.path].searched && !candState[item.path].list.length ? (__mf_132(), __mf_83("p", _hoisted_135, "没有找到候选，可以换个查询词再试。")) : __mf_82("", true),
										candState[item.path].list.length ? (__mf_132(), __mf_83("ul", _hoisted_136, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(candState[item.path].list, (c, ci) => {
											return __mf_132(), __mf_83("li", {
												key: candidateKey(c, ci),
												class: "vn-cand-item"
											}, [__mf_84("div", _hoisted_137, [
												__mf_84("div", null, [
													__mf_84("strong", null, __mf_61(c.title || "（无标题）"), 1),
													_cache[46] || (_cache[46] = __mf_90(" ", -1)),
													c.year ? (__mf_132(), __mf_83("span", _hoisted_138, "(" + __mf_61(c.year) + ")", 1)) : __mf_82("", true)
												]),
												candidateAlt(c) ? (__mf_132(), __mf_83("div", _hoisted_139, __mf_61(candidateAlt(c)), 1)) : __mf_82("", true),
												__mf_84("div", _hoisted_140, [__mf_90(__mf_61(c.type || "未知类型") + " · " + __mf_61(c.media_source) + " · ID " + __mf_61(c.media_id), 1), c.tmdb_id ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_90(" · TMDB " + __mf_61(c.tmdb_id), 1)], 64)) : __mf_82("", true)])
											]), __mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary",
												disabled: previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => useCandidate(item, c)
											}, "用此候选重试", 8, _hoisted_141)]);
										}), 128))])) : __mf_82("", true)
									])) : __mf_82("", true)
								], 42, _hoisted_74);
							}), 128))]),
							isMultiMode.value && filteredItems.value.length ? (__mf_132(), __mf_83("nav", _hoisted_142, [
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value <= 1,
									onClick: _cache[11] || (_cache[11] = ($event) => goDirPage(-1))
								}, "上一页", 8, _hoisted_143),
								__mf_84("span", _hoisted_144, [
									_cache[47] || (_cache[47] = __mf_90("第 ", -1)),
									__mf_84("strong", null, __mf_61(currentPage.value), 1),
									__mf_90(" / " + __mf_61(pageCount.value) + " 页 ", 1),
									__mf_84("span", _hoisted_145, "· 匹配 " + __mf_61(filteredItems.value.length) + " 项，共 " + __mf_61(previewSummary.value.total) + " 项", 1)
								]),
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value >= pageCount.value,
									onClick: _cache[12] || (_cache[12] = ($event) => goDirPage(1))
								}, "下一页", 8, _hoisted_146)
							])) : __mf_82("", true)
						], 64)) : __mf_82("", true)
					]),
					preview.value && isMultiMode.value ? (__mf_132(), __mf_83("footer", _hoisted_147, [
						_cache[48] || (_cache[48] = __mf_84("span", { class: "vn-muted vn-small" }, "已选择文件会逐项生成预览；确认后将依次改名。", -1)),
						_cache[49] || (_cache[49] = __mf_84("span", { class: "vn-grow" }, null, -1)),
						__mf_84("button", {
							type: "button",
							class: "vn-btn vn-btn-primary",
							disabled: !readyItems.value.length || isJobRunning.value || batchRenaming.value,
							onClick: confirmAllReady
						}, __mf_61(batchRenaming.value ? `改名中 ${batchState.done}/${batchState.total}` : `确认改名全部（${readyItems.value.length}）`), 9, _hoisted_148),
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
}, [["__scopeId", "data-v-8bef9dcc"]]);
// src/components/HistoryWorkspace.vue
var _hoisted_1$1 = { class: "vn-history" };
var _hoisted_2$1 = { class: "vn-history-top" };
var _hoisted_3$1 = { class: "vn-history-counts" };
var _hoisted_4$1 = { class: "vn-history-pill" };
var _hoisted_5$1 = { key: 0 };
var _hoisted_6 = {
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
var _hoisted_31 = { class: "vn-record-side" };
var _hoisted_32 = {
	key: 0,
	class: "vn-record-size"
};
var _hoisted_33 = ["title"];
var _hoisted_34 = ["disabled", "onClick"];
var _hoisted_35 = { class: "vn-history-foot" };
var _hoisted_36 = { class: "vn-page-size-label" };
var _hoisted_37 = { class: "vn-history-range" };
var _hoisted_38 = {
	class: "vn-page-buttons",
	"aria-label": "改名记录分页"
};
var _hoisted_39 = ["disabled"];
var _hoisted_40 = ["onClick"];
var _hoisted_41 = ["disabled"];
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
	emits: ["changed"],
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
				]), search.value && records.value.length ? (__mf_132(), __mf_83("span", _hoisted_6, "筛选后 " + __mf_61(filteredRecords.value.length) + " 条", 1)) : __mf_82("", true)]), __mf_84("div", _hoisted_7, [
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
				loading.value && !records.value.length ? (__mf_132(), __mf_83("div", _hoisted_12, "读取改名记录中…")) : !records.value.length ? (__mf_132(), __mf_83("div", _hoisted_13, [..._cache[11] || (_cache[11] = [__mf_84("strong", null, "还没有改名记录", -1), __mf_84("span", null, "在「文件重命名」里完成一次规范重命名后，修改前后的路径会显示在这里。", -1)])])) : !filteredRecords.value.length ? (__mf_132(), __mf_83("div", _hoisted_14, "没有匹配“" + __mf_61(search.value) + "”的改名记录。", 1)) : (__mf_132(), __mf_83(__mf_69, { key: 5 }, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(groupedRecords.value, (group) => {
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
								r.undone_at ? (__mf_132(), __mf_83("div", _hoisted_30, "回滚时间：" + __mf_61(displayTime(r.undone_at)), 1)) : __mf_82("", true)
							]),
							__mf_84("div", _hoisted_31, [
								r.size !== null && r.size !== void 0 ? (__mf_132(), __mf_83("span", _hoisted_32, __mf_61(__mf_55(formatSize)(r.size)), 1)) : __mf_82("", true),
								__mf_84("span", {
									class: "vn-record-time",
									title: r.ts
								}, __mf_61(displayTime(r.ts)), 9, _hoisted_33),
								r.status === "completed" ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: rollingId.value === r.id,
									onClick: ($event) => rollback(r)
								}, __mf_61(rollingId.value === r.id ? "回滚中…" : "回滚"), 9, _hoisted_34)) : __mf_82("", true)
							])
						], 2);
					}), 128))])) : __mf_82("", true)]);
				}), 128)), __mf_84("div", _hoisted_35, [
					__mf_84("label", _hoisted_36, [_cache[17] || (_cache[17] = __mf_90(" 每页 ", -1)), __mf_168(__mf_84("select", {
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => pageSize.value = $event),
						class: "vn-input vn-page-size-input",
						"aria-label": "每页记录数",
						onChange: onPageSizeChange
					}, [..._cache[16] || (_cache[16] = [
						__mf_84("option", { value: 20 }, "20", -1),
						__mf_84("option", { value: 50 }, "50", -1),
						__mf_84("option", { value: 100 }, "100", -1)
					])], 544), [[
						__mf_20,
						pageSize.value,
						void 0,
						{ number: true }
					]])]),
					__mf_84("span", _hoisted_37, __mf_61(pageStart.value) + " - " + __mf_61(pageEnd.value) + " / " + __mf_61(filteredRecords.value.length), 1),
					__mf_84("div", _hoisted_38, [
						__mf_84("button", {
							type: "button",
							class: "vn-page-btn",
							disabled: currentPage.value <= 1,
							"aria-label": "上一页",
							onClick: _cache[4] || (_cache[4] = ($event) => goPage(currentPage.value - 1))
						}, "‹", 8, _hoisted_39),
						(__mf_132(true), __mf_83(__mf_69, null, __mf_138(pageButtons.value, (p) => {
							return __mf_132(), __mf_83("button", {
								key: p,
								type: "button",
								class: __mf_58(["vn-page-btn", { "is-active": p === currentPage.value }]),
								onClick: ($event) => goPage(p)
							}, __mf_61(p), 11, _hoisted_40);
						}), 128)),
						__mf_84("button", {
							type: "button",
							class: "vn-page-btn",
							disabled: currentPage.value >= pageCount.value,
							"aria-label": "下一页",
							onClick: _cache[5] || (_cache[5] = ($event) => goPage(currentPage.value + 1))
						}, "›", 8, _hoisted_41)
					])
				])], 64))
			]);
		};
	}
}, [["__scopeId", "data-v-0f380c83"]]);
// src/components/VideoNormalizerPanel.vue
var _hoisted_1 = {
	key: 0,
	class: "vn-api-missing"
};
var _hoisted_2 = { class: "vn-shell-head" };
var _hoisted_3 = {
	class: "vn-tabs",
	role: "tablist",
	"aria-label": "视频规范命名标签页"
};
var _hoisted_4 = ["aria-selected"];
var _hoisted_5 = ["aria-selected"];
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
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", { class: __mf_58(["vn-shell", "vn-view-" + __props.view]) }, [!hasApi.value ? (__mf_132(), __mf_83("div", _hoisted_1, " 宿主 API 不可用。请从 MoviePilot 的插件页面打开「视频规范命名」。 ")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [
				__mf_84("header", _hoisted_2, [_cache[2] || (_cache[2] = __mf_84("h2", { class: "vn-page-title" }, "视频规范命名", -1)), __mf_84("div", _hoisted_3, [__mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "rename" }]),
					role: "tab",
					"aria-selected": tab.value === "rename",
					onClick: _cache[0] || (_cache[0] = ($event) => selectTab("rename"))
				}, "文件重命名", 10, _hoisted_4), __mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "history" }]),
					role: "tab",
					"aria-selected": tab.value === "history",
					onClick: _cache[1] || (_cache[1] = ($event) => selectTab("history"))
				}, "改名记录", 10, _hoisted_5)])]),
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
					onChanged: onHistoryChanged
				}, null, 8, ["api", "plugin-id"])) : __mf_82("", true)
			], 64))], 2);
		};
	}
}, [["__scopeId", "data-v-b7c73927"]]);
export { VideoNormalizerPanel_default as t };
