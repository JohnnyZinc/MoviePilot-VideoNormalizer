import { A as __mf_48, B as __mf_81, C as __mf_24, F as __mf_60, G as __mf_91, H as __mf_83, I as __mf_61, L as __mf_69, N as __mf_55, O as __mf_43, P as __mf_58, R as __mf_73, S as __mf_23, T as __mf_37, U as __mf_84, V as __mf_82, W as __mf_90, _ as __mf_168, a as __mf_119, b as __mf_21, c as __mf_132, d as __mf_139, f as __mf_140, g as __mf_166, k as __mf_45, m as __mf_161, o as __mf_122, r as __mf_112, s as __mf_126, u as __mf_138, v as __mf_17, x as __mf_22, y as __mf_20, z as __mf_80 } from "./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__shared-DkSFqj1r.js";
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
		if (res.success === false) {
			const error = new Error(res.message || "操作失败");
			error.code = res.code;
			throw error;
		}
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
function submissionNotice({ total, skipped = 0 }, cloud) {
	if (!total && skipped) return {
		kind: "info",
		text: `所选 ${skipped} 项已在队列中，本次未新增任务。`
	};
	return {
		kind: "success",
		text: `${cloud ? "已加入 115 命名队列" : "已提交后台命名"} · ${total} 项${skipped ? `，已跳过 ${skipped} 个重复项` : ""}，完成后将发送通知。`
	};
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
// src/cloud.js
var video = /\.(?:strm|mkv|mp4|m4v|avi|mov|wmv|flv|webm|ts|m2ts|mts|mpg|mpeg|rmvb|rm|iso|vob|asf|3gp|ogm|mpv)$/i;
async function cloudOptions(api) {
	const list = unwrap(await api.get("storage/options"));
	if (!Array.isArray(list)) throw new Error("无法读取存储列表");
	return list.filter((o) => o.type === "u115" && o.id).map((o) => ({
		id: o.id,
		name: o.name || o.type
	}));
}
async function cloudDirectory(api, storage, path, fileid) {
	if (!storage || storage === "local") throw new Error("未选择网盘实例");
	const dir = {
		storage,
		type: "dir",
		path: path === "/" ? "/" : path + "/"
	};
	if (fileid) dir.fileid = fileid;
	const list = unwrap(await api.post("storage/list?sort=name", dir));
	if (!Array.isArray(list)) throw new Error("无法读取网盘目录");
	const entries = list.filter((r) => r.name && ["dir", "file"].includes(r.type)).map((r) => ({
		path: (path === "/" ? "" : path) + "/" + r.name,
		name: r.name,
		fileid: r.fileid,
		modified: r.modify_time,
		type: r.type,
		size: r.size,
		mtime: r.modify_time ? (/* @__PURE__ */ new Date(r.modify_time * 1e3)).toLocaleString("sv-SE") : "",
		is_media: r.type === "file" && video.test(r.name)
	}));
	return {
		path,
		parent: path === "/" ? null : path.slice(0, path.lastIndexOf("/")) || "/",
		entries
	};
}
function cloudInput(path) {
	const parts = path.split("/").filter(Boolean);
	return {
		name: parts.pop(),
		parents: parts.slice(-2)
	};
}
function cloudAuthNotice(items) {
	const affected = items.filter((item) => item.cloud_error === "auth_required");
	if (!affected.length) return "";
	return `${affected[0].cloud_status}。本批有 ${affected.length} 个视频仅按文件名推断。首次授权失败后，该网盘的预览实测暂停 60 秒。`;
}
function probeInput(storage, entry, force = false) {
	if (!storage || !entry?.is_media || !entry.fileid || !entry.modified || !entry.size) return null;
	const input = {
		storage,
		path: entry.path,
		fileid: entry.fileid,
		size: entry.size,
		mtime: entry.modified
	};
	if (force) input.force = true;
	return input;
}
function cloudSelection(storage, entries, paths) {
	const lookup = new Map(entries.map((e) => [e.path, e]));
	return {
		storage,
		mode: "direct",
		items: paths.map((path) => {
			const entry = lookup.get(path);
			if (!entry || typeof entry.fileid !== "string" || !entry.fileid) throw new Error("网盘项目已变化，请刷新后再试");
			if (entry.type === "dir") return {
				path,
				fileid: entry.fileid,
				folder: true
			};
			if (!probeInput(storage, entry)) throw new Error("网盘文件信息不完整，请刷新后再试");
			return {
				path,
				fileid: entry.fileid,
				size: entry.size,
				mtime: entry.modified
			};
		})
	};
}
function cloudRecords(items) {
	const storage = items[0]?.storage;
	if (!storage || items.some((r) => r.storage !== storage || !r.fileid || !r.operation_id)) throw new Error("请选择同一网盘中的有效记录");
	return {
		storage,
		records: items.map(({ fileid, operation_id }) => ({
			fileid,
			operation_id
		}))
	};
}
// src/nameDiff.js
var episode = /\b(S\d+)E\d+(?:-E\d+)?\b/i;
var pattern = (name) => name.replace(episode, "{瀛ｉ泦}");
var filenamePattern = (name) => pattern(name).replace(/\.[^.]+$/, (ext) => ext.toLowerCase());
var fieldPattern = (part) => part.key === "file_ext" ? part.text.toLowerCase() : pattern(part.text);
function fieldsFor(item, name) {
	const parts = [];
	for (const field of item.fields || []) {
		if (!field.value) continue;
		const prefix = !parts.length || field.key === "file_ext" ? "" : field.key === "release_group" ? "-" : ".";
		parts.push({
			prefix,
			key: field.key,
			label: field.label,
			text: String(field.value)
		});
	}
	return parts.map((p) => p.prefix + p.text).join("") === name ? parts : null;
}
var tokenMatcher = new RegExp(episode.source + String.raw`|WEB-DL|\d+\.\d+(?:fps)?(?=[.-]|$)|[^.-]+|[.-]`, "gi");
function tokens(name) {
	return name.match(tokenMatcher).map((text) => ({
		text,
		prefix: ""
	}));
}
function tokenPatterns(parts) {
	const keys = parts.map((p) => pattern(p.text));
	if (keys.at(-2) === ".") keys[keys.length - 1] = keys.at(-1).toLowerCase();
	return keys;
}
function tokenDiff(sample, name) {
	const original = tokens(sample);
	const a = tokenPatterns(original);
	const parts = tokens(name);
	const b = tokenPatterns(parts);
	const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
	for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lengths[i][j] = a[i] === b[j] ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
	const missing = [];
	let i = 0, j = 0;
	let removed = [], added = [];
	function flushGap() {
		for (const part of added) part.expected = removed.shift();
		missing.push(...removed);
		removed = [];
		added = [];
	}
	while (i < a.length || j < b.length) if (a[i] === b[j]) {
		flushGap();
		i++;
		j++;
	} else if (j === b.length || i < a.length && lengths[i + 1][j] >= lengths[i][j + 1]) {
		if (![".", "-"].includes(a[i])) removed.push(original[i].text);
		i++;
	} else {
		if (![".", "-"].includes(b[j])) {
			parts[j].changed = true;
			added.push(parts[j]);
		}
		j++;
	}
	flushGap();
	return {
		parts,
		missing
	};
}
function compareSeason(items, nameOf) {
	const groups = /* @__PURE__ */ new Map();
	const exceptions = /* @__PURE__ */ new Map();
	for (const item of items) {
		const name = nameOf(item);
		if (!name || !episode.test(name) && !episode.test(item.new_name)) continue;
		const key = filenamePattern(name);
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push({
			item,
			name
		});
	}
	const common = [...groups.values()].sort((a, b) => b.length - a.length)[0];
	if (!common || groups.size === 1 && common.length < 2) return {
		sample: null,
		exceptions
	};
	const { item, name } = common[0];
	const fields = fieldsFor(item, name);
	const values = new Map(fields?.map((p) => [p.key, fieldPattern(p)]));
	for (const group of groups.values()) {
		if (group === common) continue;
		for (const row of group) {
			const parts = fields && fieldsFor(row.item, row.name);
			if (!parts) {
				exceptions.set(row.item, tokenDiff(name, row.name));
				continue;
			}
			for (const p of parts) {
				p.changed = values.get(p.key) !== fieldPattern(p);
				p.expected = fields.find((f) => f.key === p.key)?.text;
			}
			const missing = fields.filter((f) => !parts.some((p) => p.key === f.key)).map((f) => f.text);
			exceptions.set(row.item, {
				parts,
				missing
			});
		}
	}
	return {
		sample: fields || tokens(name),
		exceptions,
		name
	};
}
function compareEpisodes(items, nameOf) {
	const seasons = /* @__PURE__ */ new Map();
	const exceptions = /* @__PURE__ */ new Map();
	const samples = [];
	for (const item of items) {
		const name = nameOf(item);
		if (!name || item.folder) continue;
		const season = (name.match(episode) || item.new_name?.match(episode))?.[1]?.toUpperCase();
		if (!season) continue;
		const path = item.path || "";
		const key = path.slice(0, path.lastIndexOf("/") + 1) + season;
		if (!seasons.has(key)) seasons.set(key, {
			season,
			rows: []
		});
		seasons.get(key).rows.push(item);
	}
	for (const { season, rows } of seasons.values()) {
		const result = compareSeason(rows, nameOf);
		if (!result.sample) continue;
		samples.push({
			season,
			parts: result.sample,
			count: result.exceptions.size
		});
		for (const [item, diff] of result.exceptions) exceptions.set(item, {
			...diff,
			reference: result.name
		});
	}
	return {
		samples,
		sample: samples.length === 1 ? samples[0].parts : null,
		exceptions
	};
}
function compareRecords(job) {
	const result = compareEpisodes(job.items.filter((r) => r.state !== "failed"), (r) => r.path.split("/").pop());
	job.exceptions = result.exceptions.size;
	for (const r of job.items) {
		r.diff = result.exceptions.get(r);
		r.exception = !!r.diff;
	}
}
// src/historyTree.js
var order = new Intl.Collator("zh-CN", { numeric: true });
function historyTree(items) {
	const nodes = new Map(items.map((item) => [item.path, {
		item,
		children: []
	}]));
	const roots = [];
	for (const node of nodes.values()) {
		let path = node.item.path;
		while (path.lastIndexOf("/") > 0) {
			path = path.slice(0, path.lastIndexOf("/"));
			const parent = nodes.get(path);
			if (parent?.item.folder) {
				node.parent = parent;
				break;
			}
		}
		(node.parent?.children || roots).push(node);
	}
	function prepare(siblings, depth) {
		siblings.sort((a, b) => Number(!!b.item.folder) - Number(!!a.item.folder) || order.compare(a.item.path, b.item.path));
		for (const node of siblings) {
			node.depth = depth;
			prepare(node.children, depth + 1);
			node.branch = [node.item, ...node.children.flatMap((c) => c.branch)];
			node.files = node.branch.filter((r) => !r.folder).length;
			node.failed = node.branch.filter((r) => r.state === "failed").length;
			node.exceptions = node.branch.filter((r) => r.exception).length;
		}
	}
	prepare(roots, 0);
	return roots;
}
function selectBranch(selected, node, checked) {
	const next = new Set(selected);
	for (const r of node.branch) if (checked) next.add(r.path);
	else next.delete(r.path);
	if (!checked) for (let parent = node.parent; parent; parent = parent.parent) next.delete(parent.item.path);
	return [...next];
}
function defaultSelection(job) {
	if (job.stale_selection) return [];
	return job.pending ? job.items.filter((row) => row.state === "failed") : job.items;
}
function retryFoldersOnly(items) {
	return items.every((r) => r.folder) && items.some((r) => r.folder_only);
}
// src/components/NamingDialog.vue
var _hoisted_1$5 = { id: "vn-setup-title" };
var _hoisted_2$5 = ["disabled"];
var _hoisted_3$5 = { key: 0 };
var _hoisted_4$4 = { key: 1 };
var _hoisted_5$4 = { key: 2 };
var _hoisted_6$4 = { key: 3 };
var _hoisted_7$3 = { key: 4 };
var _hoisted_8$2 = { key: 5 };
var _hoisted_9$2 = { key: 6 };
var _hoisted_10$2 = { class: "search" };
var _hoisted_11$2 = ["onKeydown"];
var _hoisted_12$2 = ["disabled"];
var _hoisted_13$2 = {
	key: 0,
	class: "matches"
};
var _hoisted_14$2 = ["onClick"];
var _hoisted_15$2 = { class: "fields" };
var _hoisted_16$2 = { key: 1 };
var _hoisted_17$2 = { class: "fields" };
var _hoisted_18$2 = ["onUpdate:modelValue"];
var _hoisted_19$2 = {
	key: 1,
	role: "alert"
};
var _hoisted_20$2 = ["disabled"];
var _hoisted_21$2 = ["disabled"];
var NamingDialog_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "NamingDialog",
	props: { client: Object },
	emits: [
		"preview",
		"submitted",
		"dismiss"
	],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const dialog = __mf_45();
		const items = __mf_45([]);
		const form = __mf_45({});
		const includeSeasons = __mf_45(false);
		const query = __mf_45("");
		const matches = __mf_45([]);
		const error = __mf_45("");
		const busy = __mf_45(false);
		const files = __mf_80(() => items.value.filter((x) => !x.folder));
		const cloud = __mf_80(() => !!items.value[0]?.storage);
		const foldersOnly = __mf_80(() => retryFoldersOnly(items.value));
		const exact = __mf_80(() => files.value.length > 0 || foldersOnly.value);
		const more = {
			en_title: "第二标题",
			release_group: "制作组",
			web_source: "平台",
			resource_type: "来源",
			edition: "剪辑版本",
			revision: "发布修订"
		};
		function open(rows, seasons = false) {
			items.value = rows;
			includeSeasons.value = seasons;
			form.value = { type: "" };
			query.value = error.value = "";
			matches.value = [];
			dialog.value.querySelector("details")?.removeAttribute("open");
			dialog.value.showModal();
		}
		__expose({ open });
		function dismiss() {
			if (busy.value) return;
			dialog.value.close();
			emit("dismiss");
		}
		async function search() {
			if (!query.value.trim() || busy.value) return;
			busy.value = true;
			error.value = "";
			try {
				matches.value = (await props.client.post("candidates", { query: query.value.trim() })).candidates;
				if (!matches.value.length) error.value = "未找到作品，请调整关键词或填写 TMDB ID";
			} catch (e) {
				error.value = errText(e);
			} finally {
				busy.value = false;
			}
		}
		function choose(item) {
			form.value.tmdb = item.tmdb_id || item.media_id;
			form.value.type = item.type;
			query.value = item.title;
			matches.value = [];
		}
		async function submit(preview) {
			if (busy.value) return;
			const { tmdb, ...rest } = form.value;
			const overrides = Object.fromEntries(Object.entries(rest).filter(([, v]) => String(v ?? "").trim()));
			if (rest.type === "电影") {
				delete overrides.season;
				delete overrides.episode;
			}
			const candidate = tmdb ? {
				media_id: String(tmdb),
				type: rest.type
			} : null;
			const body = {
				include_seasons: includeSeasons.value,
				exact: exact.value,
				paths: items.value.map((r) => r.path),
				reset_correction: true,
				overrides,
				candidate
			};
			if (preview && !cloud.value) {
				dialog.value.close();
				emit("preview", body);
				return;
			}
			busy.value = true;
			error.value = "";
			try {
				if (cloud.value) await props.client.post("cloud_task", {
					...cloudRecords(items.value),
					overrides,
					candidate,
					mode: "direct"
				});
				else await props.client.post("task", {
					...body,
					mode: "direct"
				});
				dialog.value.close();
				emit("submitted");
			} catch (e) {
				error.value = errText(e);
			} finally {
				busy.value = false;
			}
		}
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("dialog", {
				ref_key: "dialog",
				ref: dialog,
				"aria-labelledby": "vn-setup-title",
				onCancel: __mf_24(dismiss, ["prevent"])
			}, [__mf_84("form", { onSubmit: _cache[8] || (_cache[8] = __mf_24(($event) => !cloud.value && submit(true), ["prevent"])) }, [
				__mf_84("header", null, [__mf_84("h3", _hoisted_1$5, __mf_61(cloud.value ? "115 网盘 · 重新命名" : "重新命名"), 1), __mf_84("button", {
					type: "button",
					"aria-label": "关闭",
					disabled: busy.value,
					onClick: dismiss
				}, "×", 8, _hoisted_2$5)]),
				__mf_84("main", null, [
					__mf_84("section", null, [
						items.value.length === 1 ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [items.value[0].original ? (__mf_132(), __mf_83("div", _hoisted_3$5, [_cache[9] || (_cache[9] = __mf_84("small", null, "最初名称", -1)), __mf_90(__mf_61(items.value[0].original), 1)])) : __mf_82("", true), __mf_84("div", null, [_cache[10] || (_cache[10] = __mf_84("small", null, "当前名称", -1)), __mf_90(__mf_61(items.value[0].path.split("/").pop()), 1)])], 64)) : (__mf_132(), __mf_83("b", _hoisted_4$4, "已选 " + __mf_61(items.value.length) + " 项", 1)),
						foldersOnly.value ? (__mf_132(), __mf_83("p", _hoisted_5$4, "仅重试文件夹。将核对目录内的视频，沿用已确认的识别结果，保留视频当前名称。")) : files.value.length < items.value.length && !exact.value ? (__mf_132(), __mf_83("p", _hoisted_6$4, "包含文件夹，会处理其全部媒体文件及文件夹本身。")) : files.value.length < items.value.length && items.value.some((r) => r.state === "failed") ? (__mf_132(), __mf_83("p", _hoisted_7$3, "只重试选中项。其他视频仅用于判断文件夹名。")) : includeSeasons.value ? (__mf_132(), __mf_83("p", _hoisted_8$2, "整批处理时会同步命名分季文件夹。")) : __mf_82("", true),
						!foldersOnly.value ? (__mf_132(), __mf_83("p", _hoisted_9$2, "留空将按最初名称重新识别。填写的参数应用于全部选中项。")) : __mf_82("", true)
					]),
					!foldersOnly.value ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
						__mf_84("div", _hoisted_10$2, [__mf_168(__mf_84("input", {
							"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => query.value = $event),
							type: "search",
							"aria-label": "搜索作品",
							placeholder: "搜索作品以填入 TMDB ID",
							onKeydown: __mf_23(__mf_24(search, ["prevent"]), ["enter"])
						}, null, 40, _hoisted_11$2), [[__mf_21, query.value]]), __mf_84("button", {
							type: "button",
							disabled: busy.value || !query.value.trim(),
							onClick: search
						}, "搜索", 8, _hoisted_12$2)]),
						matches.value.length ? (__mf_132(), __mf_83("div", _hoisted_13$2, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(matches.value, (m, i) => {
							return __mf_132(), __mf_83("button", {
								type: "button",
								key: i,
								onClick: ($event) => choose(m)
							}, __mf_61(m.title) + " · " + __mf_61(m.year) + " · " + __mf_61(m.type) + " · " + __mf_61(m.tmdb_id || m.media_id), 9, _hoisted_14$2);
						}), 128))])) : __mf_82("", true),
						__mf_84("div", _hoisted_15$2, [
							__mf_84("label", null, [_cache[11] || (_cache[11] = __mf_90("TMDB ID", -1)), __mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => form.value.tmdb = $event),
								type: "number",
								min: "1"
							}, null, 512), [[__mf_21, form.value.tmdb]])]),
							__mf_84("label", null, [_cache[13] || (_cache[13] = __mf_90("类型", -1)), __mf_168(__mf_84("select", { "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => form.value.type = $event) }, [..._cache[12] || (_cache[12] = [
								__mf_84("option", { value: "" }, "自动识别", -1),
								__mf_84("option", null, "电影", -1),
								__mf_84("option", null, "电视剧", -1)
							])], 512), [[__mf_20, form.value.type]])]),
							__mf_84("label", null, [_cache[14] || (_cache[14] = __mf_90("主标题", -1)), __mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => form.value.title = $event),
								placeholder: "手动指定"
							}, null, 512), [[
								__mf_21,
								form.value.title,
								void 0,
								{ trim: true }
							]])]),
							__mf_84("label", null, [_cache[15] || (_cache[15] = __mf_90("年份", -1)), __mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => form.value.year = $event),
								type: "number",
								min: "1000",
								max: "9999"
							}, null, 512), [[__mf_21, form.value.year]])]),
							form.value.type !== "电影" ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("label", null, [_cache[16] || (_cache[16] = __mf_90("季号", -1)), __mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => form.value.season = $event),
								type: "number",
								min: "0"
							}, null, 512), [[__mf_21, form.value.season]])]), __mf_84("label", null, [__mf_90(__mf_61(items.value.length === 1 && files.value.length ? "集号" : "起始集号"), 1), __mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => form.value.episode = $event),
								type: "number",
								min: "0"
							}, null, 512), [[__mf_21, form.value.episode]])])], 64)) : __mf_82("", true)
						]),
						form.value.episode != null && form.value.episode !== "" && form.value.type !== "电影" ? (__mf_132(), __mf_83("p", _hoisted_16$2, "按选择顺序连续编号，目录内按文件名排序。")) : __mf_82("", true),
						__mf_84("details", null, [_cache[17] || (_cache[17] = __mf_84("summary", null, "更多命名参数", -1)), __mf_84("div", _hoisted_17$2, [(__mf_132(), __mf_83(__mf_69, null, __mf_138(more, (label, key) => {
							return __mf_84("label", { key }, [__mf_90(__mf_61(label), 1), __mf_168(__mf_84("input", { "onUpdate:modelValue": ($event) => form.value[key] = $event }, null, 8, _hoisted_18$2), [[
								__mf_21,
								form.value[key],
								void 0,
								{ trim: true }
							]])]);
						}), 64))])])
					], 64)) : __mf_82("", true),
					error.value ? (__mf_132(), __mf_83("p", _hoisted_19$2, __mf_61(error.value), 1)) : __mf_82("", true)
				]),
				__mf_84("footer", null, [
					_cache[18] || (_cache[18] = __mf_84("span", null, "后台执行，完成后通知", -1)),
					!cloud.value ? (__mf_132(), __mf_83("button", {
						key: 0,
						disabled: busy.value,
						type: "submit"
					}, "预览", 8, _hoisted_20$2)) : __mf_82("", true),
					__mf_84("button", {
						disabled: busy.value,
						type: "button",
						class: "primary",
						onClick: _cache[7] || (_cache[7] = ($event) => dialog.value.querySelector("form").reportValidity() && submit(false))
					}, "开始命名", 8, _hoisted_21$2)
				])
			], 32)], 544);
		};
	}
}, [["__scopeId", "data-v-469ab6e9"]]);
// src/components/PreviewHeading.vue
var _hoisted_1$4 = { class: "work" };
var _hoisted_2$4 = ["src"];
var _hoisted_3$4 = { key: 0 };
var PreviewHeading_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "PreviewHeading",
	props: {
		items: Array,
		fallback: Object
	},
	setup(__props) {
		const props = __props;
		const broken = __mf_45("");
		const works = __mf_80(() => new Set(props.items.map(({ recognized: r }) => r?.tmdb_id || [
			r?.title,
			r?.year,
			r?.type
		].join("|"))));
		const work = __mf_80(() => works.value.size === 1 ? props.items[0]?.recognized || props.fallback : null);
		const poster = __mf_80(() => {
			const path = work.value?.poster_path || "";
			if (/^https:\/\/image\.tmdb\.org\//.test(path)) return path;
			return /^\/[\w.-]+$/.test(path) ? "https://image.tmdb.org/t/p/w154" + path : "";
		});
		const subtitle = __mf_80(() => {
			const r = work.value;
			const seasons = new Set(props.items.map((i) => i.recognized?.season).filter((s) => s != null));
			const season = r?.type === "电视剧" && seasons.size === 1 ? "第 " + [...seasons][0] + " 季" : "";
			return [
				r?.en_title !== r?.title && r?.en_title,
				r?.year,
				r?.type,
				season,
				props.items.length > 1 && props.items.length + " 个文件"
			].filter(Boolean).join(" · ");
		});
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("header", _hoisted_1$4, [
				poster.value && poster.value !== broken.value ? (__mf_132(), __mf_83("img", {
					key: 0,
					src: poster.value,
					alt: "",
					referrerpolicy: "no-referrer",
					onError: _cache[0] || (_cache[0] = ($event) => broken.value = poster.value)
				}, null, 40, _hoisted_2$4)) : __mf_82("", true),
				__mf_84("div", null, [__mf_84("strong", null, __mf_61(work.value?.title || (works.value.size > 1 ? "多部作品或识别结果不一致" : "待识别")), 1), subtitle.value ? (__mf_132(), __mf_83("p", _hoisted_3$4, __mf_61(subtitle.value), 1)) : __mf_82("", true)]),
				__mf_139(_ctx.$slots, "default", {}, void 0, true)
			]);
		};
	}
}, [["__scopeId", "data-v-e0e77791"]]);
// src/components/RenameWorkspace.vue
var _hoisted_1$3 = { class: "vn-rename" };
var _hoisted_2$3 = { key: 0 };
var _hoisted_3$3 = ["disabled"];
var _hoisted_4$3 = { class: "vn-fm-browser-toolbar" };
var _hoisted_5$3 = {
	class: "vn-fm-crumbs",
	"aria-label": "当前目录"
};
var _hoisted_6$3 = { class: "vn-fm-storage" };
var _hoisted_7$2 = ["value", "disabled"];
var _hoisted_8$1 = ["value"];
var _hoisted_9$1 = {
	key: 0,
	disabled: ""
};
var _hoisted_10$1 = ["disabled"];
var _hoisted_11$1 = ["title", "onClick"];
var _hoisted_12$1 = {
	key: 3,
	class: "vn-fm-path-edit"
};
var _hoisted_13$1 = ["disabled"];
var _hoisted_14$1 = ["disabled"];
var _hoisted_15$1 = { class: "vn-fm-toolbar" };
var _hoisted_16$1 = {
	class: "vn-small",
	title: "只在预览时分段读取视频。关闭后仅按名称推算。"
};
var _hoisted_17$1 = {
	key: 0,
	class: "vn-small",
	title: "下一次预览会跳过缓存，重新分段读取视频。成功后更新缓存。"
};
var _hoisted_18$1 = ["aria-pressed"];
var _hoisted_19$1 = { class: "vn-fm-search" };
var _hoisted_20$1 = ["aria-pressed", "aria-label"];
var _hoisted_21$1 = ["disabled"];
var _hoisted_22$1 = {
	key: 0,
	class: "vn-fm-selection-bar"
};
var _hoisted_23$1 = { class: "vn-fm-selected-count num" };
var _hoisted_24$1 = { class: "vn-fm-selection-actions" };
var _hoisted_25$1 = ["disabled"];
var _hoisted_26$1 = {
	key: 1,
	class: "vn-error vn-fm-error"
};
var _hoisted_27$1 = { class: "vn-fm-body" };
var _hoisted_28$1 = {
	key: 0,
	class: "vn-fm-tree",
	"aria-label": "目录树"
};
var _hoisted_29$1 = { class: "vn-fm-tree-scroll" };
var _hoisted_30$1 = { class: "vn-fm-tree-folder" };
var _hoisted_31$1 = ["aria-label", "onClick"];
var _hoisted_32$1 = ["title", "onClick"];
var _hoisted_33$1 = { class: "vn-fm-tree-name" };
var _hoisted_34$1 = {
	key: 0,
	class: "vn-fm-tree-empty"
};
var _hoisted_35$1 = { class: "vn-fm-list" };
var _hoisted_36$1 = {
	class: "vn-fm-columns",
	role: "row"
};
var _hoisted_37$1 = { class: "vn-list-header" };
var _hoisted_38$1 = [
	"checked",
	"indeterminate",
	"disabled"
];
var _hoisted_39$1 = ["aria-sort"];
var _hoisted_40$1 = ["aria-sort"];
var _hoisted_41$1 = ["aria-sort"];
var _hoisted_42$1 = {
	class: "vn-fm-list-container",
	role: "list"
};
var _hoisted_43$1 = {
	key: 0,
	class: "vn-fm-empty"
};
var _hoisted_44$1 = {
	key: 0,
	class: "vn-fm-empty"
};
var _hoisted_45$1 = { key: 0 };
var _hoisted_46$1 = { key: 2 };
var _hoisted_47$1 = {
	key: 1,
	class: "vn-fm-empty"
};
var _hoisted_48$1 = ["onClick", "onKeydown"];
var _hoisted_49$1 = { class: "vn-fm-name" };
var _hoisted_50$1 = [
	"checked",
	"aria-label",
	"onClick"
];
var _hoisted_51$1 = ["title"];
var _hoisted_52$1 = { class: "vn-fm-size num" };
var _hoisted_53$1 = { class: "vn-fm-time num" };
var _hoisted_54$1 = ["onClick"];
var _hoisted_55$1 = [
	"disabled",
	"aria-label",
	"onClick"
];
var _hoisted_56$1 = {
	key: 0,
	class: "vn-fm-footer"
};
var _hoisted_57$1 = { class: "vn-fm-footer-note num" };
var _hoisted_58$1 = {
	key: 1,
	class: "vn-fm-footer-note vn-fm-truncated"
};
var _hoisted_59$1 = { class: "vn-modal-head" };
var _hoisted_60$1 = { class: "vn-modal-title" };
var _hoisted_61$1 = ["title"];
var _hoisted_62$1 = ["inert"];
var _hoisted_63$1 = {
	key: 0,
	class: "vn-empty"
};
var _hoisted_64$1 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_65$1 = {
	key: 0,
	class: "vn-jobbar"
};
var _hoisted_66$1 = {
	key: 0,
	class: "vn-job-head",
	role: "status"
};
var _hoisted_67$1 = {
	key: 1,
	class: "vn-job-head"
};
var _hoisted_68$1 = { class: "vn-muted vn-small" };
var _hoisted_69$1 = { class: "vn-job-pct" };
var _hoisted_70$1 = ["aria-valuenow"];
var _hoisted_71$1 = {
	key: 1,
	class: "vn-error"
};
var _hoisted_72$1 = {
	key: 2,
	class: "vn-banner vn-banner-warning",
	role: "alert"
};
var _hoisted_73$1 = ["aria-expanded"];
var _hoisted_74$1 = {
	key: 4,
	class: "vn-batch-warning"
};
var _hoisted_75 = {
	key: 5,
	class: "vn-batch-panel vn-batch-compact",
	"aria-label": "批量编辑"
};
var _hoisted_76 = { class: "vn-cand-search" };
var _hoisted_77 = ["disabled"];
var _hoisted_78 = ["disabled"];
var _hoisted_79 = {
	key: 0,
	role: "status"
};
var _hoisted_80 = {
	key: 1,
	class: "vn-series-results"
};
var _hoisted_81 = ["onClick"];
var _hoisted_82 = {
	key: 2,
	class: "vn-small"
};
var _hoisted_83 = {
	key: 3,
	class: "vn-small"
};
var _hoisted_84 = { class: "vn-batch-grid" };
var _hoisted_85 = {
	key: 0,
	class: "vn-edit-field vn-batch-baseline"
};
var _hoisted_86 = ["disabled"];
var _hoisted_87 = ["value"];
var _hoisted_88 = { class: "vn-edit-field vn-batch-tmdb-id" };
var _hoisted_89 = ["disabled"];
var _hoisted_90 = ["disabled"];
var _hoisted_91 = {
	key: 1,
	class: "vn-edit-field vn-batch-group"
};
var _hoisted_92 = ["disabled"];
var _hoisted_93 = ["value"];
var _hoisted_94 = {
	key: 2,
	class: "vn-edit-field vn-batch-group-season"
};
var _hoisted_95 = ["disabled"];
var _hoisted_96 = ["value"];
var _hoisted_97 = {
	key: 3,
	class: "vn-edit-field vn-batch-season"
};
var _hoisted_98 = ["disabled"];
var _hoisted_99 = ["value"];
var _hoisted_100 = {
	key: 4,
	class: "vn-edit-field vn-batch-season-output"
};
var _hoisted_101 = ["disabled"];
var _hoisted_102 = {
	key: 5,
	class: "vn-edit-field vn-batch-season-output"
};
var _hoisted_103 = {
	key: 4,
	class: "vn-batch-series"
};
var _hoisted_104 = { key: 0 };
var _hoisted_105 = {
	key: 5,
	class: "vn-banner vn-banner-error"
};
var _hoisted_106 = ["disabled"];
var _hoisted_107 = { class: "vn-batch-shared-grid" };
var _hoisted_108 = { class: "vn-edit-field" };
var _hoisted_109 = { class: "vn-edit-field" };
var _hoisted_110 = { class: "vn-edit-field" };
var _hoisted_111 = { class: "vn-edit-field" };
var _hoisted_112 = { class: "vn-edit-check" };
var _hoisted_113 = { class: "vn-batch-actions" };
var _hoisted_114 = ["disabled"];
var _hoisted_115 = {
	key: 6,
	class: "vn-banner vn-banner-error"
};
var _hoisted_116 = {
	key: 7,
	class: "vn-batch-warning"
};
var _hoisted_117 = {
	key: 8,
	class: "vn-batch-warning"
};
var _hoisted_118 = {
	key: 9,
	class: "vn-batch-conflict"
};
var _hoisted_119 = { class: "vn-batch-conflict-actions" };
var _hoisted_120 = ["disabled"];
var _hoisted_121 = ["disabled"];
var _hoisted_122 = {
	key: 6,
	role: "search",
	class: "vn-preview-tools"
};
var _hoisted_123 = { class: "vn-preview-tools-row" };
var _hoisted_124 = { class: "vn-filter-row" };
var _hoisted_125 = ["aria-pressed"];
var _hoisted_126 = {
	key: 7,
	class: "vn-small"
};
var _hoisted_127 = {
	key: 8,
	class: "vn-empty"
};
var _hoisted_128 = {
	key: 9,
	class: "vn-empty"
};
var _hoisted_129 = ["open"];
var _hoisted_130 = { key: 0 };
var _hoisted_131 = ["title"];
var _hoisted_132 = {
	key: 11,
	class: "vn-folder-list"
};
var _hoisted_133 = { class: "vn-folder-main" };
var _hoisted_134 = [
	"aria-label",
	"checked",
	"disabled",
	"onChange"
];
var _hoisted_135 = { class: "vn-names" };
var _hoisted_136 = { key: 0 };
var _hoisted_137 = { key: 1 };
var _hoisted_138 = { key: 1 };
var _hoisted_139 = ["aria-expanded", "onClick"];
var _hoisted_140 = {
	key: 0,
	class: "vn-original"
};
var _hoisted_141 = {
	key: 1,
	class: "vn-folder-edit"
};
var _hoisted_142 = ["for"];
var _hoisted_143 = [
	"id",
	"value",
	"onInput"
];
var _hoisted_144 = ["onClick"];
var _hoisted_145 = {
	key: 2,
	class: "vn-folder-note"
};
var _hoisted_146 = {
	key: 3,
	class: "vn-folder-note"
};
var _hoisted_147 = {
	key: 4,
	class: "vn-banner vn-banner-error"
};
var _hoisted_148 = {
	key: 12,
	class: "vn-select-results"
};
var _hoisted_149 = ["checked", "indeterminate"];
var _hoisted_150 = { class: "vn-item-list" };
var _hoisted_151 = [
	"aria-label",
	"checked",
	"disabled",
	"onChange"
];
var _hoisted_152 = ["open", "onToggle"];
var _hoisted_153 = { class: "vn-item-summary" };
var _hoisted_154 = { class: "vn-names" };
var _hoisted_155 = { key: 0 };
var _hoisted_156 = { key: 1 };
var _hoisted_157 = ["title"];
var _hoisted_158 = { key: 2 };
var _hoisted_159 = {
	key: 3,
	class: "vn-missing"
};
var _hoisted_160 = {
	key: 4,
	class: "vn-issue"
};
var _hoisted_161 = {
	key: 1,
	class: "vn-status-badge"
};
var _hoisted_162 = { class: "vn-open-hint" };
var _hoisted_163 = { class: "vn-original" };
var _hoisted_164 = {
	key: 0,
	class: "vn-item-head"
};
var _hoisted_165 = { class: "vn-item-actions" };
var _hoisted_166 = ["onClick"];
var _hoisted_167 = ["onClick"];
var _hoisted_168 = ["disabled", "onClick"];
var _hoisted_169 = {
	key: 3,
	class: "vn-done-mark"
};
var _hoisted_170 = {
	key: 1,
	class: "vn-candidates"
};
var _hoisted_171 = { class: "vn-cand-head" };
var _hoisted_172 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_173 = { class: "vn-cand-search" };
var _hoisted_174 = ["onUpdate:modelValue", "onKeydown"];
var _hoisted_175 = ["disabled", "onClick"];
var _hoisted_176 = ["onClick"];
var _hoisted_177 = {
	key: 0,
	class: "vn-banner vn-banner-error"
};
var _hoisted_178 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_179 = {
	key: 2,
	class: "vn-cand-list"
};
var _hoisted_180 = { class: "vn-cand-main" };
var _hoisted_181 = { key: 0 };
var _hoisted_182 = {
	key: 0,
	class: "vn-muted vn-small"
};
var _hoisted_183 = { class: "vn-muted vn-small" };
var _hoisted_184 = ["disabled", "onClick"];
var _hoisted_185 = {
	key: 2,
	class: "vn-lineage-note"
};
var _hoisted_186 = ["title"];
var _hoisted_187 = {
	key: 3,
	class: "vn-manual-name"
};
var _hoisted_188 = ["for"];
var _hoisted_189 = { class: "vn-manual-row" };
var _hoisted_190 = [
	"id",
	"value",
	"onInput"
];
var _hoisted_191 = ["onClick"];
var _hoisted_192 = {
	key: 0,
	class: "vn-manual-error"
};
var _hoisted_193 = {
	key: 4,
	class: "vn-banner vn-banner-error"
};
var _hoisted_194 = {
	key: 5,
	class: "vn-warn-list"
};
var _hoisted_195 = {
	key: 6,
	class: "vn-batch-diff-list"
};
var _hoisted_196 = { class: "vn-tags" };
var _hoisted_197 = {
	key: 0,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_198 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_199 = ["href"];
var _hoisted_200 = {
	key: 3,
	class: "vn-tag vn-tag-amber"
};
var _hoisted_201 = {
	key: 4,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_202 = {
	key: 5,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_203 = {
	key: 6,
	class: "vn-tag vn-tag-manual"
};
var _hoisted_204 = {
	key: 7,
	class: "vn-correct"
};
var _hoisted_205 = { class: "vn-correct-tmdb" };
var _hoisted_206 = { class: "vn-edit-field vn-edit-tmdb-id" };
var _hoisted_207 = ["onUpdate:modelValue", "onKeydown"];
var _hoisted_208 = { class: "vn-edit-field" };
var _hoisted_209 = ["onUpdate:modelValue"];
var _hoisted_210 = ["disabled", "onClick"];
var _hoisted_211 = { class: "vn-edit-grid" };
var _hoisted_212 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_213 = ["onUpdate:modelValue"];
var _hoisted_214 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_215 = ["onUpdate:modelValue"];
var _hoisted_216 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_217 = ["onUpdate:modelValue"];
var _hoisted_218 = { class: "vn-edit-field" };
var _hoisted_219 = ["onUpdate:modelValue"];
var _hoisted_220 = { class: "vn-edit-field" };
var _hoisted_221 = ["onUpdate:modelValue"];
var _hoisted_222 = { class: "vn-edit-field" };
var _hoisted_223 = ["onUpdate:modelValue"];
var _hoisted_224 = { class: "vn-edit-field" };
var _hoisted_225 = ["onUpdate:modelValue", "disabled"];
var _hoisted_226 = { class: "vn-edit-field" };
var _hoisted_227 = ["onUpdate:modelValue", "disabled"];
var _hoisted_228 = { class: "vn-edit-field" };
var _hoisted_229 = ["onUpdate:modelValue"];
var _hoisted_230 = { class: "vn-edit-field" };
var _hoisted_231 = ["onUpdate:modelValue"];
var _hoisted_232 = { class: "vn-edit-field" };
var _hoisted_233 = ["onUpdate:modelValue"];
var _hoisted_234 = { class: "vn-edit-field" };
var _hoisted_235 = ["onUpdate:modelValue"];
var _hoisted_236 = { class: "vn-edit-field vn-edit-wide" };
var _hoisted_237 = ["onUpdate:modelValue"];
var _hoisted_238 = { class: "vn-edit-check" };
var _hoisted_239 = ["onUpdate:modelValue"];
var _hoisted_240 = { class: "vn-correct-actions" };
var _hoisted_241 = ["disabled", "onClick"];
var _hoisted_242 = ["disabled", "onClick"];
var _hoisted_243 = ["disabled", "onClick"];
var _hoisted_244 = {
	key: 0,
	class: "vn-banner vn-banner-error"
};
var _hoisted_245 = {
	class: "vn-details",
	open: ""
};
var _hoisted_246 = { class: "vn-count" };
var _hoisted_247 = { class: "vn-table-scroll" };
var _hoisted_248 = {
	key: 0,
	class: "vn-field-table vn-field-table-five"
};
var _hoisted_249 = { key: 0 };
var _hoisted_250 = { class: "vn-field-label" };
var _hoisted_251 = { class: "vn-field-value vn-mono" };
var _hoisted_252 = {
	key: 0,
	class: "vn-codec-note"
};
var _hoisted_253 = { class: "vn-source" };
var _hoisted_254 = {
	key: 0,
	class: "vn-field-candidate vn-mono"
};
var _hoisted_255 = { class: "vn-field-candidate vn-mono" };
var _hoisted_256 = {
	key: 0,
	class: "vn-muted vn-pad"
};
var _hoisted_257 = {
	key: 8,
	class: "vn-streams"
};
var _hoisted_258 = { class: "vn-stream-title" };
var _hoisted_259 = { class: "vn-count" };
var _hoisted_260 = {
	key: 0,
	class: "vn-audio-list"
};
var _hoisted_261 = { class: "vn-muted" };
var _hoisted_262 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_263 = {
	key: 1,
	class: "vn-tag vn-tag-accent"
};
var _hoisted_264 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_265 = {
	key: 1,
	class: "vn-muted vn-small"
};
var _hoisted_266 = { class: "vn-stream-title" };
var _hoisted_267 = { class: "vn-count" };
var _hoisted_268 = {
	key: 2,
	class: "vn-audio-list vn-subtitle-list"
};
var _hoisted_269 = { class: "vn-muted" };
var _hoisted_270 = {
	key: 0,
	class: "vn-tag"
};
var _hoisted_271 = {
	key: 1,
	class: "vn-tag"
};
var _hoisted_272 = {
	key: 2,
	class: "vn-tag"
};
var _hoisted_273 = {
	key: 3,
	class: "vn-muted vn-small"
};
var _hoisted_274 = { class: "vn-hint" };
var _hoisted_275 = {
	key: 1,
	class: "vn-muted vn-pad"
};
var _hoisted_276 = {
	key: 13,
	class: "vn-pager",
	"aria-label": "预览分页"
};
var _hoisted_277 = ["disabled"];
var _hoisted_278 = { class: "vn-pager-info" };
var _hoisted_279 = ["disabled"];
var _hoisted_280 = {
	key: 0,
	class: "vn-modal-foot"
};
var _hoisted_281 = {
	class: "vn-summary",
	role: "status"
};
var _hoisted_282 = ["disabled"];
var _hoisted_283 = {
	key: 1,
	class: "vn-summary"
};
var _hoisted_284 = {
	key: 1,
	class: "vn-modal-foot"
};
var _hoisted_285 = {
	class: "vn-summary",
	role: "status"
};
var _hoisted_286 = { key: 0 };
var _hoisted_287 = { key: 1 };
var _hoisted_288 = ["disabled"];
var _hoisted_289 = ["disabled"];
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
	emits: ["changed", "history"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = __mf_112("moviepilot:toast", null);
		const client = __mf_80(() => createClient(props.api, props.pluginId));
		const flash = __mf_45(null);
		let flashSeq = 0;
		let flashTimer = null;
		function notify(kind, text, showTask = kind === "success") {
			flash.value = {
				kind,
				text,
				showTask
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
		const stores = __mf_45([]);
		const storage = __mf_45("");
		const cloud = __mf_80(() => !!storage.value);
		const cloudIds = /* @__PURE__ */ new Map();
		const storageError = __mf_45("");
		let localPath = "";
		let browseVersion = 0;
		function switchStorage(id, target) {
			forceProbe.value = false;
			if (!cloud.value) localPath = currentPath.value;
			storage.value = id;
			cloudIds.clear();
			showTree.value = false;
			clearSelection();
			search.value = "";
			entries.value = [];
			parentPath.value = null;
			currentPath.value = "";
			totalEntries.value = 0;
			truncated.value = false;
			browseVersion++;
			browsing.value = false;
			return loadDirectory(target || (id ? "/" : localPath));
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
		const ignoreCase = __mf_45(true);
		const sortKey = __mf_45("name");
		const sortOrder = __mf_45("asc");
		const displayLimit = __mf_45(200);
		const showTree = __mf_45(false);
		const treeChildren = __mf_43({});
		const treeExpanded = __mf_43(/* @__PURE__ */ new Set());
		const treeLoading = __mf_43({});
		const pathEditing = __mf_45(false);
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
			collection: "合集目录",
			error: "错误"
		};
		function statusLabel(status) {
			return STATUS_LABELS[status] || status || "未知";
		}
		function itemStatusKey(item) {
			if (item && item.needs_review && canRenameNow(item)) return "unrecognized";
			if (item && item.status === "collection") return canRenameNow(item) ? "ready" : "same";
			if (item && item.status === "same" && canRenameNow(item)) return "ready";
			return item && item.status || "error";
		}
		function itemStatusText(item) {
			if (item?.extra) return "附加内容 · " + item.extra;
			if (item && item._renamed) return "已改名";
			if (item && item.needs_review && canRenameNow(item)) return "需确认差异";
			if (item && item.status === "collection") return canRenameNow(item) ? "可改名" : "合集目录";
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
		function tmdbUrl(recognition) {
			if (!recognition) return "";
			const id = recognition.tmdb_id;
			if (id === null || id === void 0 || id === "") return "";
			return `https://www.themoviedb.org/${recognition.type === "电视剧" ? "tv" : "movie"}/${encodeURIComponent(String(id))}?language=zh-CN`;
		}
		async function loadDirectory(target) {
			if (browsing.value) return;
			const version = ++browseVersion;
			browsing.value = true;
			browseError.value = "";
			pathEditing.value = false;
			displayLimit.value = 200;
			lastSelectedIndex = -1;
			try {
				const data = cloud.value ? await cloudDirectory(props.api, storage.value, target || "/", cloudIds.get(target)) : await client.value.get("browse", target ? { path: target } : void 0);
				if (version !== browseVersion) return;
				if (cloud.value) {
					for (const entry of data.entries) if (entry.type === "dir") cloudIds.set(entry.path, entry.fileid);
				}
				currentPath.value = data && data.path || target || "/";
				if (!cloud.value) try {
					sessionStorage.setItem("vn.lastDirectory", currentPath.value);
				} catch {}
				parentPath.value = data && data.parent ? data.parent : null;
				entries.value = data && Array.isArray(data.entries) ? data.entries : [];
				totalEntries.value = data && data.total !== void 0 ? data.total : entries.value.length;
				truncated.value = !!(data && data.truncated);
				search.value = "";
				jumpPath.value = currentPath.value;
				const validPaths = new Set(entries.value.filter((e) => e.type === "dir" || e.is_media).map((e) => e.path));
				selected.value = selected.value.filter((p) => validPaths.has(p));
				if (showTree.value) revealTreePath(currentPath.value);
			} catch (e) {
				if (version !== browseVersion) return;
				browseError.value = cloud.value ? "网盘目录读取失败，请检查 MP 存储授权或稍后重试" : errText(e);
				notify("error", "读取目录失败：" + browseError.value);
			} finally {
				if (version === browseVersion) browsing.value = false;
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
		function handleRowClick(entry, event) {
			if (!entry) return;
			if (entry.type === "dir") {
				loadDirectory(entry.path);
				return;
			}
			if (entry.type === "file" && entry.is_media) toggleSelect(entry, event.shiftKey);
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
		function onDocumentKeydown(event) {
			if (event.key === "Escape") {
				if (modalOpen.value) return closeModal();
				if (pathEditing.value) cancelPathEditing();
			}
		}
		__mf_126(async () => {
			document.addEventListener("keydown", onDocumentKeydown);
			cloudOptions(props.api).then((list) => {
				stores.value = list;
			}).catch(() => {
				storageError.value = "无法读取 MP 存储列表";
			});
			let saved = "";
			try {
				saved = sessionStorage.getItem("vn.lastDirectory") || "";
			} catch {}
			await loadDirectory(saved);
			if (saved && browseError.value) await loadDirectory();
		});
		const modalOpen = __mf_45(false);
		const inspecting = __mf_45(false);
		const recordedDiffs = __mf_45(/* @__PURE__ */ new Map());
		function inspectRecords(items) {
			recordedDiffs.value = new Map(items.filter((r) => r.diff).map((r) => [r.path, r.diff]));
			if (items[0]?.storage) {
				const files = items.filter((r) => !r.folder);
				if (files.length) return previewCloud(files.map((r) => r.path), files);
				return;
			}
			const paths = items.map((r) => r.path);
			inspecting.value = true;
			beginPreview(() => client.value.post("preview_selected", {
				paths,
				exact: true
			}), "只读 · 按当前文件重新检测，共 " + paths.length + " 项");
			if (paths.length === 1) dirView.expanded = paths[0];
		}
		let requestVersion = 0;
		const dialog = __mf_45(null);
		let opener = null;
		function trapFocus(event) {
			const nodes = [...dialog.value.querySelectorAll("button, input, select, summary, a[href], textarea")].filter((el) => !el.matches(":disabled") && !el.closest("[inert]") && el.getClientRects().length);
			const first = nodes[0];
			const last = nodes.at(-1);
			if (!first) return;
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}
		function showHistory() {
			closeModal();
			if (!modalOpen.value) emit("history");
		}
		const preview = __mf_45(null);
		const previewLoading = __mf_45(false);
		const previewError = __mf_45("");
		const previewLabel = __mf_45("");
		const renamedAny = __mf_45(false);
		const renamingPath = __mf_45("");
		const batchRenaming = __mf_45(false);
		const namingDialog = __mf_45();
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
			episode: 1,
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
			const version = ++requestVersion;
			opener = document.activeElement;
			modalOpen.value = true;
			__mf_119(() => dialog.value?.querySelector(".vn-modal-close")?.focus());
			lockBodyScroll();
			previewLoading.value = true;
			previewError.value = "";
			preview.value = null;
			previewLabel.value = label || "";
			if (fresh) {
				Object.assign(seriesSearch, {
					query: "",
					matches: [],
					busy: false,
					message: ""
				});
				excluded.clear();
				batchOpen.value = false;
				result.value = "";
				renamedAny.value = false;
				clearCandidateStates();
			}
			resetDirView();
			try {
				const data = await requestFactory();
				if (version !== requestVersion) return;
				clearEditStates();
				preview.value = data || {};
				syncBatchDefaults();
				if (data && data.job_id && data.state === "running") {
					currentJobId = data.job_id;
					scheduleJobPoll(data.job_id);
				}
			} catch (e) {
				if (version !== requestVersion) return;
				previewError.value = errText(e);
				notify("error", "预览失败：" + previewError.value);
			} finally {
				if (version === requestVersion) previewLoading.value = false;
			}
		}
		async function reviseItem(item, options = {}) {
			const body = { path: item.path };
			if (folderItems.value.length && !renamedAny.value) body.parent_job_id = preview.value.job_id;
			if (options.candidate) body.candidate = { ...options.candidate };
			if (Object.prototype.hasOwnProperty.call(options, "overrides")) body.overrides = { ...options.overrides };
			if (options.reset_correction) body.reset_correction = true;
			correcting.value = true;
			try {
				const data = await client.value.post("preview", body);
				const revised = data?.items?.find((x) => x.path === item.path);
				if (!revised) throw new Error(data?.error || "未返回该文件的识别结果");
				const index = mediaItems.value.indexOf(item);
				if (index < 0) return;
				if (!hasMultipleActions.value) {
					preview.value = data;
					syncBatchDefaults();
				} else mediaItems.value.splice(index, 1, revised);
				if (mediaItems.value.length === 1 && folderItems.value.length) {
					batchJobId = "";
					syncBatchDefaults();
				}
				result.value = "已更新识别结果。";
				delete editState[item.path];
				delete candState[item.path];
				for (const folder of folderItems.value) {
					if (folder._renamed || !item.path.startsWith(folder.path + "/")) continue;
					const updated = data.folders?.find((x) => x.path === folder.path);
					if (!updated) {
						excluded.add(folder.path);
						result.value = "文件夹需重新预览，本次已取消勾选。";
						continue;
					}
					Object.assign(folder, updated);
					delete folder._renameError;
					result.value = folder._manual_name !== void 0 ? "已保留手填的文件夹名。点「恢复自动」可使用新的识别结果。" : "已同步更新文件夹预览。";
				}
			} catch (error) {
				result.value = errText(error);
			} finally {
				correcting.value = false;
			}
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
		const primaryPreviewRecognition = __mf_80(() => {
			const p = preview.value || {};
			const folder = (p.folders || [])[0];
			if (folder && folder.recognized) return folder.recognized;
			if (p.directory_recognition) return p.directory_recognition;
			const first = (p.items || [])[0];
			return first && first.recognized || null;
		});
		const showBatchPanel = __mf_80(() => !inspecting.value && !renamedAny.value && preview.value?.state === "done" && !!preview.value.job_id && mediaItems.value.length > 0);
		const seriesSearch = __mf_43({
			query: "",
			matches: [],
			busy: false,
			message: ""
		});
		function clearSeriesOptions() {
			batch.options = null;
			batch.optionsError = "";
			batch.episodeGroupId = "";
			batch.groupSeason = null;
			onBatchInput();
		}
		async function findSeries() {
			const query = seriesSearch.query.trim();
			if (!query || seriesSearch.busy) return;
			const version = requestVersion;
			seriesSearch.busy = true;
			seriesSearch.message = "";
			seriesSearch.matches = [];
			try {
				const data = await client.value.post("candidates", {
					query,
					tv_only: true
				});
				if (version !== requestVersion) return;
				seriesSearch.matches = (data.candidates || []).filter((c) => c.type === "电视剧" && c.tmdb_id);
				if (!seriesSearch.matches.length) seriesSearch.message = "没有找到电视剧，请换个片名或直接填写 TMDB ID。";
			} catch (error) {
				if (version === requestVersion) seriesSearch.message = errText(error);
			} finally {
				if (version === requestVersion) seriesSearch.busy = false;
			}
		}
		function selectSeries(candidate) {
			clearSeriesOptions();
			seriesSearch.matches = [];
			seriesSearch.query = candidate.title;
			batch.tmdbId = String(candidate.tmdb_id);
			loadTvOptions({ selectDefaultSeason: true });
		}
		const batchConflictText = __mf_80(() => {
			const analysis = batchAnalysis.value;
			if (!analysis || !analysis.group_conflict) return "";
			const seasons = Array.isArray(analysis.seasons) ? analysis.seasons : [];
			if (seasons.length > 1) return "制作组不一致：" + seasons.map((s) => {
				const groups = Array.isArray(s.release_groups) ? s.release_groups.filter(Boolean) : [];
				return `第${s.season}季 ${groups.join("/") || "无制作组"}`;
			}).join("；");
			const groups = Array.isArray(analysis.release_groups) ? analysis.release_groups : [];
			return groups.length ? "制作组不一致：" + groups.join(" / ") : analysis.message || "制作组不一致";
		});
		function fillBatchSharedFromItem(item) {
			const prov = item && item.provenance || {};
			batch.shared.edition = prov.edition || "";
			batch.shared.web_source = prov.web_source || "";
			batch.shared.resource_type = prov.resource_type || "";
			batch.shared.remux = !!prov.remux;
			batch.shared.release_group = prov.release_group || "";
		}
		function syncBatchDefaults() {
			if (inspecting.value) return;
			const p = preview.value;
			if (!p || p.state !== "done" || !Array.isArray(p.items) || !p.items.length || !p.job_id) return;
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
			batch.episode = rec.type === "电视剧" && rec.episode != null ? rec.episode : 1;
			batch.tmdbId = rec.type === "电视剧" && rec.tmdb_id ? String(rec.tmdb_id) : "";
			if (rec.season !== null && rec.season !== void 0) batch.season = Number(rec.season);
			else batch.season = 1;
		}
		function onBaselineChange() {
			const item = (preview.value && preview.value.items || []).find((it) => it.path === batch.baselinePath);
			if (!item) return;
			fillBatchSharedFromItem(item);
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
			const version = requestVersion;
			batch.loadingOptions = true;
			batch.optionsError = "";
			batch.error = "";
			try {
				const body = { tmdb_id: id };
				if (batch.episodeGroupId) body.episode_group_id = batch.episodeGroupId;
				const data = await client.value.post("tv_options", body);
				if (version !== requestVersion) return;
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
				if (version !== requestVersion) return;
				batch.optionsError = errText(e);
				batch.error = batch.optionsError;
			} finally {
				if (version === requestVersion) batch.loadingOptions = false;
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
			if (batch.season === null || batch.season === void 0 || batch.season === "" || !Number.isInteger(Number(batch.season)) || Number(batch.season) < 0) {
				batch.error = "请选择或填写非负整数目标季号";
				return;
			}
			if (batch.episodeGroupId && (batch.groupSeason === null || batch.groupSeason === void 0 || batch.groupSeason === "" || Number.isNaN(Number(batch.groupSeason)))) {
				batch.error = "请选择剧集组内的季";
				return;
			}
			if (!batch.options || String(batch.options.tmdb_id) !== id || batch.episodeGroupId && !Array.isArray(batch.options.group_seasons)) {
				const requestedSeason = Number(batch.season);
				await loadTvOptions();
				if (preview.value !== p || batch.optionsError) return;
				if (Number(batch.season) !== requestedSeason) {
					batch.error = "该作品没有指定的季，请重新选择目标季。";
					return;
				}
			}
			const episode = mediaItems.value.length === 1 && !batch.episodeGroupId ? Number(batch.episode) : null;
			if (episode !== null && (!Number.isInteger(episode) || episode < 1)) {
				batch.error = "目标集号必须为正整数";
				return;
			}
			const seasonInfo = batch.options?.seasons?.find((s) => Number(s.season_number) === Number(batch.season));
			if (episode && seasonInfo?.episode_count > 0 && episode > seasonInfo.episode_count) {
				batch.error = "目标集号超过该季集数，请核对。";
				return;
			}
			batch.busy = true;
			batch.error = "";
			try {
				const data = await client.value.post("batch_apply", {
					job_id: p.job_id,
					episode,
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
				clearCandidateStates();
				clearEditStates();
				for (const folder of data.folders || []) {
					const old = folderItems.value.find((f) => f.path === folder.path);
					if (old?._manual_name !== void 0) folder._manual_name = old._manual_name;
				}
				preview.value = data || {};
				onDirSearch();
				batchOpen.value = false;
				result.value = "已更新预览，文件尚未改名。";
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
			notify("info", "已取消；请缩小选择范围后分批规范。");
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
		function closeModal() {
			if (batchRenaming.value || batch.busy || renamingPath.value || correcting.value) return;
			stopJobPolling();
			unlockBodyScroll();
			requestVersion++;
			modalOpen.value = false;
			inspecting.value = false;
			cloudPreview.value = false;
			recordedDiffs.value.clear();
			__mf_119(() => opener?.focus?.({ preventScroll: true }));
			preview.value = null;
			previewError.value = "";
			if (renamedAny.value) {
				clearSelection();
				renamedAny.value = false;
				if (currentPath.value) loadDirectory(currentPath.value);
			}
		}
		const isJobRunning = __mf_80(() => !!(preview.value && preview.value.state === "running"));
		const mediaItems = __mf_80(() => {
			const p = preview.value || {};
			return Array.isArray(p.items) ? p.items : [];
		});
		const folderItems = __mf_80(() => {
			const p = preview.value || {};
			return Array.isArray(p.folders) ? p.folders : [];
		});
		const actionItems = __mf_80(() => [...mediaItems.value, ...folderItems.value]);
		const isMultiMode = __mf_80(() => mediaItems.value.length > 1 || folderItems.value.length > 1);
		const hasMultipleActions = __mf_80(() => actionItems.value.length > 1);
		__mf_80(() => {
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
				if (dirView.status === "exceptions" && !difference(it) && !isDetailOpen(it)) return false;
				if (dirView.status === "issues" && !isIssue(it)) return false;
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
		const comparison = __mf_80(() => compareEpisodes(mediaItems.value, effectiveNewName));
		const difference = (item) => {
			if (inspecting.value && mediaItems.value.length === 1 && item.old_name === effectiveNewName(item)) return recordedDiffs.value.get(item.path);
			return comparison.value.exceptions.get(item);
		};
		const excluded = __mf_43(/* @__PURE__ */ new Set());
		const batchOpen = __mf_45(false);
		const correcting = __mf_45(false);
		const result = __mf_45("");
		const filtering = __mf_80(() => !!dirView.query.trim() || dirView.status !== "all");
		const eligible = (item) => canRenameNow(item) && !item.needs_review;
		const selectable = (item) => eligible(item) && (dirView.status !== "exceptions" || !!difference(item));
		const selectableFiles = __mf_80(() => filteredItems.value.filter(selectable));
		const chosen = (item) => eligible(item) && !excluded.has(item.path);
		const chosenFiles = __mf_80(() => selectableFiles.value.filter(chosen));
		const chosenFolders = __mf_80(() => filtering.value ? [] : folderItems.value.filter(chosen));
		const readyItems = __mf_80(() => [...chosenFiles.value, ...chosenFolders.value.slice().sort((a, b) => b.path.length - a.path.length)]);
		function choose(item, checked) {
			if (checked) excluded.delete(item.path);
			else excluded.add(item.path);
		}
		const issues = __mf_80(() => mediaItems.value.filter(isIssue));
		function isIssue(item) {
			return !item._renamed && (item.needs_review || item._renameError || ["error", "unrecognized"].includes(item.status));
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
		function submitted() {
			clearSelection();
			if (modalOpen.value) closeModal();
			emit("changed");
			emit("history");
		}
		const submitting = __mf_45(false);
		const cloudPreview = __mf_45(false);
		const probeCloud = __mf_45(true);
		const forceProbe = __mf_45(false);
		const cloudProgress = __mf_43({
			done: 0,
			total: 0,
			stop: false
		});
		const measured = (item) => !!item.probe?.ok && !item.probe._from_filename;
		const authNotice = __mf_80(() => cloudPreview.value && cloudAuthNotice(mediaItems.value));
		const cloudSummary = __mf_80(() => {
			const items = mediaItems.value;
			const cached = items.filter((item) => item.cloud_status === "缓存").length;
			const total = items.filter(measured).length;
			const extras = items.filter((item) => item.extra).length;
			return "实测 " + (total - cached) + " · 缓存 " + cached + " · 名称推断 " + (items.length - total - extras) + (extras ? " · 附加内容 " + extras : "") + " · 只读";
		});
		function previewCloud(paths, records = null) {
			const store = records?.[0]?.storage || storage.value;
			if (!store || !paths.length || modalOpen.value) return;
			inspecting.value = true;
			cloudPreview.value = true;
			Object.assign(cloudProgress, {
				done: 0,
				total: paths.length,
				stop: false
			});
			beginPreview(async () => {
				const version = requestVersion;
				const items = [];
				const lookup = new Map((records || entries.value).map((entry) => [entry.path, entry]));
				const useProbe = probeCloud.value;
				const force = useProbe && forceProbe.value;
				forceProbe.value = false;
				for (const path of paths) {
					if (version !== requestVersion || cloudProgress.stop) break;
					previewLabel.value = "115 · 正在识别 " + (items.length + 1) + " / " + paths.length;
					const input = useProbe && probeInput(store, lookup.get(path), force);
					let item;
					if (input) try {
						item = await client.value.post("cloud_probe", input);
					} catch {
						if (version !== requestVersion) break;
					}
					if (!item) try {
						item = await client.value.post("cloud_preview", cloudInput(path));
						if (useProbe && !item.extra) item.warnings.unshift("探测不可用，仅按名称推断。请检查 MP 存储权限和目录信息。");
					} catch (e) {
						if (!items.length) throw e;
						if (version === requestVersion) previewError.value = "请求中断，仅显示已完成的预览。";
						break;
					}
					if (version !== requestVersion) break;
					items.push({
						...item,
						path
					});
					cloudProgress.done = items.length;
				}
				if (version === requestVersion) previewLabel.value = "115 · 只读 · " + items.length + " 项";
				return {
					items,
					state: "done",
					mode: paths.length === 1 ? "file" : "selection"
				};
			}, "115 · 只读");
			if (paths.length === 1) dirView.expanded = paths[0];
		}
		const cloudConfirm = __mf_45();
		const cloudRequest = __mf_45(null);
		const cloudHasFolder = __mf_80(() => entries.value.some((e) => e.type === "dir" && selected.value.includes(e.path)));
		async function submitDirect(paths) {
			if (cloud.value) {
				try {
					const list = [...entries.value];
					if (paths[0] === currentPath.value) list.push({
						type: "dir",
						path: paths[0],
						fileid: cloudIds.get(paths[0])
					});
					cloudRequest.value = cloudSelection(storage.value, list, [...paths]);
					cloudConfirm.value.showModal();
				} catch (e) {
					notify("error", errText(e));
				}
				return;
			}
			return sendDirect("task", {
				mode: "direct",
				paths: [...paths]
			});
		}
		async function sendDirect(endpoint, body) {
			const paths = body.items || body.paths;
			if (submitting.value || !paths.length) return;
			const version = browseVersion;
			submitting.value = true;
			try {
				const result = await client.value.post(endpoint, body);
				clearSelection();
				const notice = submissionNotice(result, body.storage);
				notify(notice.kind, notice.text, true);
				if (result.total) emit("changed");
			} catch (e) {
				if (body.storage && e?.code === "stale_selection" && version === browseVersion && storage.value === body.storage) {
					clearSelection();
					await loadDirectory((paths.some((r) => r.path === currentPath.value) ? parentPath.value : currentPath.value) || "/");
					if (!browseError.value) notify("info", "所选项目已变化，已刷新列表。本次未提交，原任务记录不受影响。");
					return;
				}
				notify("error", errText(e));
			} finally {
				submitting.value = false;
			}
		}
		function previewOptions(body) {
			beginPreview(() => client.value.post("preview_selected", body), "重新识别 · " + body.paths.length + " 项", true);
		}
		async function enqueue(items) {
			if (!items.length || batchRenaming.value || isJobRunning.value) return;
			batchRenaming.value = true;
			result.value = "";
			try {
				await client.value.post("task", {
					mode: "preview",
					items: items.map((item) => ({
						path: item.path,
						preview_token: item.preview_token,
						new_name: effectiveNewName(item)
					}))
				});
			} catch (e) {
				result.value = errText(e);
				return;
			} finally {
				batchRenaming.value = false;
			}
			submitted();
		}
		__expose({
			inspectRecords,
			refresh: () => {
				if (currentPath.value) return loadDirectory(currentPath.value);
			},
			openRecord: (payload) => {
				if (payload.directory) return switchStorage(payload.storage || "", payload.directory);
				if (payload.items) return namingDialog.value.open(payload.items, payload.includeSeasons);
			}
		});
		__mf_122(() => {
			requestVersion++;
			document.removeEventListener("keydown", onDocumentKeydown);
			stopJobPolling();
			unlockBodyScroll();
			if (flashTimer) clearTimeout(flashTimer);
		});
		return (_ctx, _cache) => {
			const _component_v_icon = __mf_140("v-icon");
			return __mf_132(), __mf_83("div", _hoisted_1$3, [
				__mf_84("dialog", {
					ref_key: "cloudConfirm",
					ref: cloudConfirm,
					class: "vn-cloud-confirm",
					"aria-label": "115 后台命名"
				}, [cloudRequest.value ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
					_cache[50] || (_cache[50] = __mf_84("h3", null, "在 115 网盘执行后台命名？", -1)),
					__mf_84("strong", null, __mf_61(cloudRequest.value.items.length === 1 ? cloudRequest.value.items[0].path : "已选 " + cloudRequest.value.items.length + " 项"), 1),
					cloudRequest.value.items.some((r) => r.folder) ? (__mf_132(), __mf_83("p", _hoisted_2$3, "将递归处理所选目录中的视频，并命名分季目录和所选目录。")) : __mf_82("", true),
					_cache[51] || (_cache[51] = __mf_84("p", null, "已在队列中的项目会自动跳过。电影附加视频按插件设置归类或保留原位，样片跳过。同名目标不会覆盖，任务记录可恢复原名和位置。", -1)),
					__mf_84("div", null, [__mf_84("button", {
						class: "vn-btn",
						onClick: _cache[0] || (_cache[0] = ($event) => cloudConfirm.value.close())
					}, "取消"), __mf_84("button", {
						class: "vn-btn vn-btn-primary",
						disabled: submitting.value,
						onClick: _cache[1] || (_cache[1] = ($event) => {
							cloudConfirm.value.close();
							sendDirect("cloud_task", cloudRequest.value);
						})
					}, "加入队列", 8, _hoisted_3$3)])
				], 64)) : __mf_82("", true)], 512),
				__mf_91(NamingDialog_default, {
					ref_key: "namingDialog",
					ref: namingDialog,
					client: client.value,
					onPreview: previewOptions,
					onSubmitted: submitted,
					onDismiss: _cache[2] || (_cache[2] = ($event) => emit("history"))
				}, null, 8, ["client"]),
				flash.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: __mf_58(["vn-flash", "vn-flash-" + flash.value.kind]),
					role: "status"
				}, [
					__mf_84("span", null, __mf_61(flash.value.text), 1),
					flash.value.showTask ? (__mf_132(), __mf_83("button", {
						key: 0,
						type: "button",
						class: "vn-fm-text-btn",
						onClick: showHistory
					}, "查看任务")) : __mf_82("", true),
					__mf_84("button", {
						type: "button",
						class: "vn-flash-close",
						"aria-label": "关闭提示",
						onClick: _cache[3] || (_cache[3] = ($event) => flash.value = null)
					}, "×")
				], 2)) : __mf_82("", true),
				__mf_84("section", { class: __mf_58(["vn-file-manager", { "vn-is-cloud": cloud.value }]) }, [
					__mf_84("div", _hoisted_4$3, [__mf_84("nav", _hoisted_5$3, [
						__mf_84("label", _hoisted_6$3, [__mf_91(_component_v_icon, {
							icon: cloud.value ? "mdi-cloud-outline" : "mdi-folder-outline",
							size: "20"
						}, null, 8, ["icon"]), __mf_84("select", {
							"aria-label": "选择存储",
							value: storage.value,
							disabled: browsing.value,
							onChange: _cache[4] || (_cache[4] = ($event) => switchStorage($event.target.value))
						}, [
							_cache[52] || (_cache[52] = __mf_84("option", { value: "" }, "本地", -1)),
							(__mf_132(true), __mf_83(__mf_69, null, __mf_138(stores.value, (store) => {
								return __mf_132(), __mf_83("option", {
									key: store.id,
									value: store.id
								}, __mf_61(store.name), 9, _hoisted_8$1);
							}), 128)),
							!stores.value.length ? (__mf_132(), __mf_83("option", _hoisted_9$1, __mf_61(storageError.value || "未发现 115 存储"), 1)) : __mf_82("", true)
						], 40, _hoisted_7$2)]),
						!cloud.value ? (__mf_132(), __mf_83("button", {
							key: 0,
							type: "button",
							class: "vn-fm-icon-btn",
							title: "输入本地路径",
							"aria-label": "输入本地路径",
							onClick: togglePathEditing
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-pencil-outline",
							size: "18"
						})])) : (__mf_132(), __mf_83("button", {
							key: 1,
							class: "vn-fm-text-btn",
							disabled: browsing.value,
							onClick: _cache[5] || (_cache[5] = ($event) => loadDirectory("/"))
						}, "根目录", 8, _hoisted_10$1)),
						!pathEditing.value ? (__mf_132(true), __mf_83(__mf_69, { key: 2 }, __mf_138(breadcrumbs.value.slice(1), (crumb, ci) => {
							return __mf_132(), __mf_83(__mf_69, { key: crumb.path }, [__mf_91(_component_v_icon, {
								icon: "mdi-chevron-right",
								size: "18",
								class: "vn-fm-chevron"
							}), __mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-crumb", { "is-current": ci === breadcrumbs.value.length - 2 }]),
								title: crumb.path,
								onClick: ($event) => loadDirectory(crumb.path)
							}, __mf_61(crumb.label), 11, _hoisted_11$1)], 64);
						}), 128)) : (__mf_132(), __mf_83("div", _hoisted_12$1, [
							__mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => jumpPath.value = $event),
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
							}, "前往", 8, _hoisted_13$1),
							__mf_84("button", {
								type: "button",
								class: "vn-fm-text-btn",
								onClick: cancelPathEditing
							}, "取消")
						]))
					]), parentPath.value ? (__mf_132(), __mf_83("button", {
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
					})], 8, _hoisted_14$1)) : __mf_82("", true)]),
					__mf_84("div", _hoisted_15$1, [
						cloud.value ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("label", _hoisted_16$1, [__mf_168(__mf_84("input", {
							type: "checkbox",
							"onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => probeCloud.value = $event),
							onChange: _cache[8] || (_cache[8] = ($event) => forceProbe.value = false)
						}, null, 544), [[__mf_17, probeCloud.value]]), _cache[53] || (_cache[53] = __mf_90(" 预览时探测视频规格 ", -1))]), probeCloud.value ? (__mf_132(), __mf_83("label", _hoisted_17$1, [__mf_168(__mf_84("input", {
							type: "checkbox",
							"onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => forceProbe.value = $event)
						}, null, 512), [[__mf_17, forceProbe.value]]), _cache[54] || (_cache[54] = __mf_90(" 下次预览强制重新探测 ", -1))])) : __mf_82("", true)], 64)) : (__mf_132(), __mf_83("button", {
							key: 1,
							type: "button",
							class: "vn-fm-outline-btn vn-fm-tree-btn",
							"aria-pressed": showTree.value,
							"aria-label": "目录树",
							onClick: toggleTree
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-file-tree-outline",
							size: "18"
						}), _cache[55] || (_cache[55] = __mf_84("span", null, "目录树", -1))], 8, _hoisted_18$1)),
						__mf_84("label", _hoisted_19$1, [__mf_91(_component_v_icon, {
							icon: "mdi-magnify",
							size: "18",
							class: "vn-fm-search-icon"
						}), __mf_168(__mf_84("input", {
							"onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => search.value = $event),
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
							onClick: _cache[11] || (_cache[11] = ($event) => {
								ignoreCase.value = !ignoreCase.value;
								__mf_37(lastSelectedIndex) ? lastSelectedIndex.value = -1 : lastSelectedIndex = -1;
							})
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-format-letter-case",
							size: "20"
						})], 10, _hoisted_20$1),
						!selectionCount.value && (!cloud.value || __mf_55(cloudIds).has(currentPath.value)) ? (__mf_132(), __mf_83("button", {
							key: 2,
							type: "button",
							class: "vn-fm-outline-btn",
							disabled: browsing.value || !currentPath.value || currentPath.value === "/" || submitting.value,
							title: "在后台命名当前文件夹、分季目录及其中的媒体文件",
							onClick: _cache[12] || (_cache[12] = ($event) => submitDirect([currentPath.value]))
						}, "命名当前目录", 8, _hoisted_21$1)) : __mf_82("", true)
					]),
					selectionCount.value ? (__mf_132(), __mf_83("div", _hoisted_22$1, [
						__mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn",
							onClick: clearSelection
						}, "取消选择"),
						__mf_84("span", _hoisted_23$1, "已选 " + __mf_61(selectionCount.value) + " 项", 1),
						__mf_84("div", _hoisted_24$1, [cloud.value && !cloudHasFolder.value ? (__mf_132(), __mf_83("button", {
							key: 0,
							type: "button",
							class: "vn-fm-outline-btn",
							onClick: _cache[13] || (_cache[13] = ($event) => previewCloud([...selected.value]))
						}, "预览所选")) : __mf_82("", true), __mf_84("button", {
							type: "button",
							class: "vn-fm-outline-btn vn-fm-batch-btn",
							disabled: submitting.value,
							onClick: _cache[14] || (_cache[14] = ($event) => submitDirect(selected.value))
						}, [__mf_91(_component_v_icon, {
							icon: "mdi-rename-box",
							size: "18"
						}), __mf_84("span", null, __mf_61(submitting.value ? "提交中…" : "直接命名"), 1)], 8, _hoisted_25$1)])
					])) : __mf_82("", true),
					browseError.value ? (__mf_132(), __mf_83("div", _hoisted_26$1, __mf_61(browseError.value), 1)) : __mf_82("", true),
					__mf_84("div", _hoisted_27$1, [showTree.value ? (__mf_132(), __mf_83("aside", _hoisted_28$1, [__mf_84("div", _hoisted_29$1, [
						__mf_84("div", {
							class: __mf_58(["vn-fm-tree-item vn-fm-tree-root", { active: currentPath.value === "/" }]),
							onClick: navigateTreeRoot
						}, [_cache[57] || (_cache[57] = __mf_84("span", { class: "vn-fm-tree-toggle" }, null, -1)), __mf_84("span", _hoisted_30$1, [__mf_91(_component_v_icon, {
							icon: "mdi-home",
							color: "primary",
							size: "20"
						}), _cache[56] || (_cache[56] = __mf_84("span", null, "本地", -1))])], 2),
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
							}, null, 8, ["icon"]))], 8, _hoisted_31$1), __mf_84("button", {
								type: "button",
								class: "vn-fm-tree-folder",
								title: node.path,
								onClick: __mf_24(($event) => loadDirectory(node.path), ["stop"])
							}, [__mf_91(_component_v_icon, {
								icon: treeExpanded.has(node.path) ? "mdi-folder-open" : "mdi-folder",
								color: currentPath.value === node.path ? "primary" : void 0,
								size: "18"
							}, null, 8, ["icon", "color"]), __mf_84("span", _hoisted_33$1, __mf_61(node.name), 1)], 8, _hoisted_32$1)], 6);
						}), 128)),
						treeChildren["/"] && !treeChildren["/"].length && !treeItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_34$1, "没有子目录")) : __mf_82("", true)
					])])) : __mf_82("", true), __mf_84("div", _hoisted_35$1, [
						__mf_84("div", _hoisted_36$1, [
							__mf_84("div", _hoisted_37$1, [__mf_84("input", {
								type: "checkbox",
								class: "vn-fm-check",
								"aria-label": "全选已显示项目",
								checked: allVisibleSelected.value,
								indeterminate: !allVisibleSelected.value && selectableEntries.value.some((e) => selected.value.includes(e.path)),
								disabled: !selectableEntries.value.length,
								onChange: toggleSelectAll
							}, null, 40, _hoisted_38$1), __mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "name" }]),
								"aria-sort": sortKey.value === "name" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[15] || (_cache[15] = ($event) => toggleSort("name"))
							}, [_cache[58] || (_cache[58] = __mf_84("span", null, "文件名", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("name"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_39$1)]),
							__mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "size" }]),
								"aria-sort": sortKey.value === "size" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[16] || (_cache[16] = ($event) => toggleSort("size"))
							}, [_cache[59] || (_cache[59] = __mf_84("span", null, "大小", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("size"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_40$1),
							__mf_84("button", {
								type: "button",
								class: __mf_58(["vn-fm-sort", { "is-active": sortKey.value === "time" }]),
								"aria-sort": sortKey.value === "time" ? sortOrder.value === "asc" ? "ascending" : "descending" : "none",
								onClick: _cache[17] || (_cache[17] = ($event) => toggleSort("time"))
							}, [_cache[60] || (_cache[60] = __mf_84("span", null, "修改时间", -1)), __mf_91(_component_v_icon, {
								icon: sortIcon("time"),
								size: "14",
								class: "vn-fm-sort-icon"
							}, null, 8, ["icon"])], 10, _hoisted_41$1),
							_cache[61] || (_cache[61] = __mf_84("span", null, null, -1))
						]),
						__mf_84("div", _hoisted_42$1, [browsing.value ? (__mf_132(), __mf_83("div", _hoisted_43$1, "读取目录中…")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [!entries.value.length ? (__mf_132(), __mf_83("div", _hoisted_44$1, [__mf_91(_component_v_icon, {
							icon: "mdi-folder-open-outline",
							size: "40"
						}), browseError.value ? (__mf_132(), __mf_83("p", _hoisted_45$1, "未能读取此目录")) : cloud.value && currentPath.value === "/" ? (__mf_132(), __mf_83(__mf_69, { key: 1 }, [_cache[62] || (_cache[62] = __mf_84("p", null, "MP 未返回文件或目录", -1)), _cache[63] || (_cache[63] = __mf_84("p", null, "如果网盘里有文件，请在「设定 → 储存 & 整理 → 存储」检查该 115 网盘的授权。", -1))], 64)) : (__mf_132(), __mf_83("p", _hoisted_46$1, "此目录为空"))])) : !displayedEntries.value.length ? (__mf_132(), __mf_83("div", _hoisted_47$1, [__mf_91(_component_v_icon, {
							icon: "mdi-folder-open-outline",
							size: "40"
						}), __mf_84("p", null, "没有匹配“" + __mf_61(search.value) + "”的项目", 1)])) : (__mf_132(true), __mf_83(__mf_69, { key: 2 }, __mf_138(displayedEntries.value, (entry, idx) => {
							return __mf_132(), __mf_83("div", {
								key: entry.path,
								class: __mf_58(["vn-fm-row", { "is-active": selected.value.includes(entry.path) }]),
								role: "listitem",
								tabindex: "0",
								onClick: ($event) => handleRowClick(entry, $event),
								onKeydown: __mf_23(__mf_24(($event) => handleRowClick(entry, $event), ["self", "prevent"]), ["enter"])
							}, [
								__mf_84("div", _hoisted_49$1, [
									__mf_84("span", {
										class: "vn-fm-check-wrap",
										onClick: _cache[18] || (_cache[18] = __mf_24(() => {}, ["stop"]))
									}, [entry.type === "dir" || entry.is_media ? (__mf_132(), __mf_83("input", {
										key: 0,
										type: "checkbox",
										class: "vn-fm-check",
										checked: selected.value.includes(entry.path),
										"aria-label": "选择 " + entry.name,
										onClick: __mf_24(($event) => toggleSelect(entry, $event.shiftKey), ["stop"])
									}, null, 8, _hoisted_50$1)) : __mf_82("", true)]),
									__mf_91(_component_v_icon, {
										class: "vn-fm-row-icon",
										icon: fileIcon(entry),
										color: entry.type === "dir" ? "primary" : void 0,
										size: "24"
									}, null, 8, ["icon", "color"]),
									__mf_84("span", {
										class: "vn-fm-filename",
										title: entry.name
									}, __mf_61(entry.name), 9, _hoisted_51$1)
								]),
								__mf_84("span", _hoisted_52$1, __mf_61(fileSizeText(entry)), 1),
								__mf_84("span", _hoisted_53$1, __mf_61(formatTime(entry.mtime)), 1),
								__mf_84("span", {
									class: "vn-fm-row-actions",
									onClick: _cache[19] || (_cache[19] = __mf_24(() => {}, ["stop"]))
								}, [cloud.value && entry.is_media ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: "vn-fm-menu-btn",
									onClick: __mf_24(($event) => previewCloud([entry.path]), ["stop"])
								}, "预览", 8, _hoisted_54$1)) : __mf_82("", true), entry.type === "dir" || entry.is_media ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: "vn-fm-menu-btn",
									disabled: submitting.value,
									"aria-label": "直接命名 " + entry.name,
									title: "提交后台命名",
									onClick: __mf_24(($event) => submitDirect([entry.path]), ["stop"])
								}, "命名", 8, _hoisted_55$1)) : __mf_82("", true)])
							], 42, _hoisted_48$1);
						}), 128))], 64))]),
						hasMoreEntries.value && !browsing.value ? (__mf_132(), __mf_83("div", _hoisted_56$1, [__mf_84("span", _hoisted_57$1, "已显示 " + __mf_61(displayedEntries.value.length) + " / " + __mf_61(filteredEntries.value.length) + " 条 · 排序作用于当前目录", 1), __mf_84("button", {
							type: "button",
							class: "vn-fm-text-btn is-primary",
							onClick: loadMoreEntries
						}, "加载更多")])) : truncated.value && !browsing.value ? (__mf_132(), __mf_83("p", _hoisted_58$1, "此目录共有 " + __mf_61(totalEntries.value) + " 项，只显示前 " + __mf_61(entries.value.length) + " 项；可进入子目录或筛选。", 1)) : __mf_82("", true)
					])])
				], 2),
				(__mf_132(), __mf_81(__mf_73, { to: ".v-application" }, [modalOpen.value ? (__mf_132(), __mf_83("div", {
					key: 0,
					class: "vn-modal-mask",
					role: "presentation",
					onClick: __mf_24(closeModal, ["self"])
				}, [__mf_84("section", {
					ref_key: "dialog",
					ref: dialog,
					onKeydown: __mf_23(trapFocus, ["tab"]),
					class: "vn-modal",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": "规范命名预览"
				}, [
					__mf_84("header", _hoisted_59$1, [__mf_84("div", _hoisted_60$1, [_cache[64] || (_cache[64] = __mf_84("h3", null, "改名预览", -1)), previewLabel.value ? (__mf_132(), __mf_83("span", {
						key: 0,
						class: "vn-modal-source vn-mono",
						title: previewLabel.value
					}, __mf_61(previewLabel.value), 9, _hoisted_61$1)) : __mf_82("", true)]), __mf_84("button", {
						type: "button",
						class: "vn-icon-btn vn-modal-close",
						"aria-label": "关闭预览",
						onClick: closeModal
					}, "✕")]),
					__mf_84("div", {
						class: "vn-modal-body",
						inert: batch.busy || batchRenaming.value || correcting.value || !!renamingPath.value || isJobRunning.value
					}, [
						previewLoading.value ? (__mf_132(), __mf_83("div", _hoisted_63$1, __mf_61(cloudPreview.value ? probeCloud.value ? "正在读取视频规格并识别作品…" : "正在根据名称识别作品…" : "正在识别并调用 ffprobe…"), 1)) : __mf_82("", true),
						previewError.value ? (__mf_132(), __mf_83("div", _hoisted_64$1, __mf_61(previewError.value), 1)) : __mf_82("", true),
						preview.value ? (__mf_132(), __mf_83(__mf_69, { key: 2 }, [
							isJobRunning.value ? (__mf_132(), __mf_83("div", _hoisted_65$1, [preview.value.scanning ? (__mf_132(), __mf_83("div", _hoisted_66$1, "正在扫描目录…")) : (__mf_132(), __mf_83("div", _hoisted_67$1, [__mf_84("span", null, [
								_cache[65] || (_cache[65] = __mf_84("strong", null, "正在探测", -1)),
								_cache[66] || (_cache[66] = __mf_90(" ", -1)),
								__mf_84("span", _hoisted_68$1, __mf_61(preview.value.processed || 0) + " / " + __mf_61(preview.value.total || 0) + " 项", 1)
							]), __mf_84("span", _hoisted_69$1, __mf_61(jobPercent.value) + "%", 1)])), !preview.value.scanning ? (__mf_132(), __mf_83("div", {
								key: 2,
								class: "vn-progress",
								role: "progressbar",
								"aria-valuenow": jobPercent.value,
								"aria-valuemin": "0",
								"aria-valuemax": "100"
							}, [__mf_84("span", { style: __mf_60({ width: jobPercent.value + "%" }) }, null, 4)], 8, _hoisted_70$1)) : __mf_82("", true)])) : __mf_82("", true),
							preview.value.state === "error" && !previewError.value ? (__mf_132(), __mf_83("div", _hoisted_71$1, __mf_61(preview.value.error || "预览任务失败"), 1)) : __mf_82("", true),
							authNotice.value ? (__mf_132(), __mf_83("p", _hoisted_72$1, __mf_61(authNotice.value), 1)) : __mf_82("", true),
							!isJobRunning.value && mediaItems.value.length ? (__mf_132(), __mf_81(PreviewHeading_default, {
								key: 3,
								items: mediaItems.value,
								fallback: primaryPreviewRecognition.value
							}, {
								default: __mf_166(() => [showBatchPanel.value ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: "vn-btn vn-btn-sm",
									"aria-expanded": batchOpen.value,
									onClick: _cache[20] || (_cache[20] = ($event) => batchOpen.value = !batchOpen.value)
								}, __mf_61(batchOpen.value ? "收起编辑" : mediaItems.value.length > 1 ? "整批指定剧集 / TMDB" : "指定剧集 / TMDB"), 9, _hoisted_73$1)) : __mf_82("", true)]),
								_: 1
							}, 8, ["items", "fallback"])) : __mf_82("", true),
							!inspecting.value && batchConflictText.value && !batchOpen.value && !batch.applied ? (__mf_132(), __mf_83("p", _hoisted_74$1, __mf_61(batchConflictText.value), 1)) : __mf_82("", true),
							showBatchPanel.value && batchOpen.value ? (__mf_132(), __mf_83("section", _hoisted_75, [
								__mf_84("div", _hoisted_76, [__mf_168(__mf_84("input", {
									"onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => seriesSearch.query = $event),
									class: "vn-input",
									type: "search",
									"aria-label": "搜索电视剧",
									placeholder: "输入剧名搜索，或在下方直接填写 TMDB 电视剧 ID",
									disabled: seriesSearch.busy || batch.loadingOptions,
									onKeydown: _cache[22] || (_cache[22] = __mf_23(__mf_24(($event) => !$event.isComposing && findSeries(), ["prevent"]), ["enter"]))
								}, null, 40, _hoisted_77), [[__mf_21, seriesSearch.query]]), __mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: seriesSearch.busy || !seriesSearch.query.trim() || batch.loadingOptions,
									onClick: findSeries
								}, __mf_61(seriesSearch.busy ? "搜索中…" : "搜索电视剧"), 9, _hoisted_78)]),
								seriesSearch.message ? (__mf_132(), __mf_83("p", _hoisted_79, __mf_61(seriesSearch.message), 1)) : __mf_82("", true),
								seriesSearch.matches.length ? (__mf_132(), __mf_83("div", _hoisted_80, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(seriesSearch.matches, (match) => {
									return __mf_132(), __mf_83("button", {
										key: match.tmdb_id,
										type: "button",
										class: "vn-btn vn-btn-sm",
										onClick: ($event) => selectSeries(match)
									}, __mf_61(match.title) + " " + __mf_61(match.year) + " · TMDB " + __mf_61(match.tmdb_id), 9, _hoisted_81);
								}), 128))])) : __mf_82("", true),
								mediaItems.value.length > 1 ? (__mf_132(), __mf_83("p", _hoisted_82, "更新整批预览会覆盖单项编辑，包含未勾选文件。默认保留各集原集号。")) : !folderItems.value.length ? (__mf_132(), __mf_83("p", _hoisted_83, "只处理当前文件。需要同步目录名时，请选择作品文件夹。")) : __mf_82("", true),
								__mf_84("div", _hoisted_84, [
									mediaItems.value.length > 1 ? (__mf_132(), __mf_83("label", _hoisted_85, [_cache[67] || (_cache[67] = __mf_84("span", null, "参考剧集", -1)), __mf_168(__mf_84("select", {
										"onUpdate:modelValue": _cache[23] || (_cache[23] = ($event) => batch.baselinePath = $event),
										class: "vn-input",
										disabled: batch.busy || batch.loadingOptions,
										onChange: onBaselineChange
									}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(mediaItems.value, (bi, bii) => {
										return __mf_132(), __mf_83("option", {
											key: bi.path || bii,
											value: bi.path
										}, "#" + __mf_61(bii + 1) + " " + __mf_61(bi.old_name), 9, _hoisted_87);
									}), 128))], 40, _hoisted_86), [[__mf_20, batch.baselinePath]])])) : __mf_82("", true),
									__mf_84("label", _hoisted_88, [_cache[68] || (_cache[68] = __mf_84("span", null, "TMDB ID", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => batch.tmdbId = $event),
										class: "vn-input",
										type: "text",
										inputmode: "numeric",
										autocomplete: "off",
										disabled: batch.busy || batch.loadingOptions,
										onInput: clearSeriesOptions,
										onKeydown: _cache[25] || (_cache[25] = __mf_23(__mf_24(($event) => loadTvOptions({ selectDefaultSeason: true }), ["prevent"]), ["enter"]))
									}, null, 40, _hoisted_89), [[
										__mf_21,
										batch.tmdbId,
										void 0,
										{ trim: true }
									]])]),
									__mf_84("button", {
										type: "button",
										class: "vn-btn vn-btn-sm vn-btn-primary vn-batch-load",
										disabled: batch.loadingOptions || batch.busy,
										onClick: _cache[26] || (_cache[26] = ($event) => loadTvOptions({ selectDefaultSeason: true }))
									}, __mf_61(batch.loadingOptions ? "加载中…" : "加载"), 9, _hoisted_90),
									batch.options ? (__mf_132(), __mf_83("label", _hoisted_91, [_cache[70] || (_cache[70] = __mf_84("span", null, "剧集组", -1)), __mf_168(__mf_84("select", {
										"onUpdate:modelValue": _cache[27] || (_cache[27] = ($event) => batch.episodeGroupId = $event),
										class: "vn-input",
										disabled: batch.loadingOptions || batch.busy,
										onChange: onBatchGroupChange
									}, [_cache[69] || (_cache[69] = __mf_84("option", { value: "" }, "默认季顺序", -1)), (__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options.episode_groups || [], (g) => {
										return __mf_132(), __mf_83("option", {
											key: g.id,
											value: g.id
										}, __mf_61(g.name) + " · " + __mf_61(g.episode_count) + " 集", 9, _hoisted_93);
									}), 128))], 40, _hoisted_92), [[__mf_20, batch.episodeGroupId]])])) : __mf_82("", true),
									batch.options && batch.episodeGroupId && (batch.options.group_seasons || []).length ? (__mf_132(), __mf_83("label", _hoisted_94, [_cache[71] || (_cache[71] = __mf_84("span", null, "组内季", -1)), __mf_168(__mf_84("select", {
										"onUpdate:modelValue": _cache[28] || (_cache[28] = ($event) => batch.groupSeason = $event),
										class: "vn-input",
										disabled: batch.loadingOptions || batch.busy,
										onChange: onGroupSeasonChange
									}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options.group_seasons || [], (gs) => {
										return __mf_132(), __mf_83("option", {
											key: gs.order,
											value: gs.order
										}, __mf_61(gs.name || "第" + gs.order + "季") + " · " + __mf_61(gs.episode_count) + " 集", 9, _hoisted_96);
									}), 128))], 40, _hoisted_95), [[
										__mf_20,
										batch.groupSeason,
										void 0,
										{ number: true }
									]])])) : __mf_82("", true),
									batch.options && !batch.episodeGroupId ? (__mf_132(), __mf_83("label", _hoisted_97, [_cache[72] || (_cache[72] = __mf_84("span", null, "目标季", -1)), __mf_168(__mf_84("select", {
										"onUpdate:modelValue": _cache[29] || (_cache[29] = ($event) => batch.season = $event),
										class: "vn-input",
										disabled: batch.loadingOptions || batch.busy,
										onChange: onBatchInput
									}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(batch.options.seasons || [], (s) => {
										return __mf_132(), __mf_83("option", {
											key: s.season_number,
											value: s.season_number
										}, "第" + __mf_61(s.season_number) + "季" + __mf_61(s.name ? " · " + s.name : "") + " · " + __mf_61(s.episode_count) + " 集", 9, _hoisted_99);
									}), 128))], 40, _hoisted_98), [[
										__mf_20,
										batch.season,
										void 0,
										{ number: true }
									]])])) : (__mf_132(), __mf_83("label", _hoisted_100, [_cache[73] || (_cache[73] = __mf_84("span", null, "目标季", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[30] || (_cache[30] = ($event) => batch.season = $event),
										class: "vn-input",
										type: "number",
										min: "0",
										step: "1",
										disabled: batch.loadingOptions || batch.busy,
										onInput: onBatchInput
									}, null, 40, _hoisted_101), [[
										__mf_21,
										batch.season,
										void 0,
										{ number: true }
									]])])),
									mediaItems.value.length === 1 && !batch.episodeGroupId ? (__mf_132(), __mf_83("label", _hoisted_102, [_cache[74] || (_cache[74] = __mf_84("span", null, "目标集", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[31] || (_cache[31] = ($event) => batch.episode = $event),
										class: "vn-input",
										type: "number",
										min: "1",
										step: "1",
										onInput: onBatchInput
									}, null, 544), [[
										__mf_21,
										batch.episode,
										void 0,
										{ number: true }
									]])])) : __mf_82("", true)
								]),
								batch.options ? (__mf_132(), __mf_83("p", _hoisted_103, [
									__mf_84("strong", null, __mf_61(batch.options.title), 1),
									batch.options.first_air_date ? (__mf_132(), __mf_83("span", _hoisted_104, " · " + __mf_61(String(batch.options.first_air_date).slice(0, 4)), 1)) : __mf_82("", true),
									__mf_84("span", null, " · TMDB " + __mf_61(batch.options.tmdb_id), 1)
								])) : __mf_82("", true),
								batch.optionsError ? (__mf_132(), __mf_83("p", _hoisted_105, __mf_61(batch.optionsError), 1)) : __mf_82("", true),
								__mf_84("details", null, [_cache[80] || (_cache[80] = __mf_84("summary", null, "高级设置 · 来源与制作组", -1)), __mf_84("fieldset", {
									class: "vn-batch-shared",
									disabled: batch.busy || batch.loadingOptions
								}, [__mf_84("div", _hoisted_107, [
									__mf_84("label", _hoisted_108, [_cache[75] || (_cache[75] = __mf_84("span", null, "剪辑版本", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[32] || (_cache[32] = ($event) => batch.shared.edition = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.edition]])]),
									__mf_84("label", _hoisted_109, [_cache[76] || (_cache[76] = __mf_84("span", null, "平台", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[33] || (_cache[33] = ($event) => batch.shared.web_source = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.web_source]])]),
									__mf_84("label", _hoisted_110, [_cache[77] || (_cache[77] = __mf_84("span", null, "来源", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[34] || (_cache[34] = ($event) => batch.shared.resource_type = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.resource_type]])]),
									__mf_84("label", _hoisted_111, [_cache[78] || (_cache[78] = __mf_84("span", null, "制作组", -1)), __mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[35] || (_cache[35] = ($event) => batch.shared.release_group = $event),
										class: "vn-input",
										type: "text",
										autocomplete: "off",
										onInput: onBatchInput
									}, null, 544), [[__mf_21, batch.shared.release_group]])]),
									__mf_84("label", _hoisted_112, [__mf_168(__mf_84("input", {
										"onUpdate:modelValue": _cache[36] || (_cache[36] = ($event) => batch.shared.remux = $event),
										type: "checkbox",
										onChange: onBatchInput
									}, null, 544), [[__mf_17, batch.shared.remux]]), _cache[79] || (_cache[79] = __mf_84("span", null, "REMUX", -1))])
								])], 8, _hoisted_106)]),
								__mf_84("div", _hoisted_113, [__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm vn-btn-primary",
									disabled: batch.busy || batch.loadingOptions || !mediaItems.value.length,
									onClick: _cache[37] || (_cache[37] = ($event) => applyBatch(false))
								}, __mf_61(batch.busy ? "处理中…" : mediaItems.value.length > 1 ? "更新整批预览" : "更新预览"), 9, _hoisted_114)]),
								batch.error ? (__mf_132(), __mf_83("p", _hoisted_115, __mf_61(batch.error), 1)) : __mf_82("", true),
								batchAnalysis.value && batchAnalysis.value.group_conflict && !batch.showConflict && !(batch.applied && batch.appliedInfo && batch.appliedInfo.confirmed_group_conflict) ? (__mf_132(), __mf_83("p", _hoisted_116, "⚠ " + __mf_61(batchConflictText.value), 1)) : __mf_82("", true),
								batch.applied && previewSummary.value.review ? (__mf_132(), __mf_83("p", _hoisted_117, __mf_61(previewSummary.value.review) + " 集需逐集确认", 1)) : __mf_82("", true),
								batch.showConflict ? (__mf_132(), __mf_83("div", _hoisted_118, [__mf_84("strong", null, __mf_61(batchConflictText.value), 1), __mf_84("div", _hoisted_119, [__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm vn-btn-primary",
									disabled: batch.busy,
									onClick: continueBatchUnified
								}, __mf_61(batch.busy ? "处理中…" : "继续统一应用"), 9, _hoisted_120), __mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: batch.busy,
									onClick: splitBatchInstead
								}, "改为分批规范", 8, _hoisted_121)])])) : __mf_82("", true)
							])) : __mf_82("", true),
							isMultiMode.value ? (__mf_132(), __mf_83("div", _hoisted_122, [__mf_84("div", _hoisted_123, [__mf_168(__mf_84("input", {
								"onUpdate:modelValue": _cache[38] || (_cache[38] = ($event) => dirView.query = $event),
								class: "vn-input vn-preview-search",
								type: "search",
								placeholder: "搜索旧名或新名…",
								"aria-label": "搜索预览项",
								onInput: onDirSearch
							}, null, 544), [[__mf_21, dirView.query]])]), __mf_84("div", _hoisted_124, [
								__mf_84("button", {
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "all" }]),
									onClick: _cache[39] || (_cache[39] = ($event) => setDirFilter("all"))
								}, "全部 " + __mf_61(dirStatusCounts.value.all), 3),
								comparison.value.samples.length || dirView.status === "exceptions" ? (__mf_132(), __mf_83("button", {
									key: 0,
									type: "button",
									class: __mf_58(["vn-filter-btn vn-exceptions", { "vn-has-diff": comparison.value.exceptions.size }]),
									"aria-pressed": dirView.status === "exceptions",
									onClick: _cache[40] || (_cache[40] = ($event) => setDirFilter(dirView.status === "exceptions" ? "all" : "exceptions"))
								}, [_cache[81] || (_cache[81] = __mf_90(" 只看例外 ", -1)), __mf_84("b", null, __mf_61(comparison.value.exceptions.size), 1)], 10, _hoisted_125)) : __mf_82("", true),
								issues.value.length || dirView.status === "issues" ? (__mf_132(), __mf_83("button", {
									key: 1,
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "issues" }]),
									onClick: _cache[41] || (_cache[41] = ($event) => setDirFilter("issues"))
								}, "待处理 " + __mf_61(issues.value.length), 3)) : __mf_82("", true),
								dirStatusCounts.value.ready ? (__mf_132(), __mf_83("button", {
									key: 2,
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "ready" }]),
									onClick: _cache[42] || (_cache[42] = ($event) => setDirFilter("ready"))
								}, __mf_61(cloudPreview.value ? "建议修改" : "可改名") + " " + __mf_61(dirStatusCounts.value.ready), 3)) : __mf_82("", true),
								dirStatusCounts.value.same ? (__mf_132(), __mf_83("button", {
									key: 3,
									type: "button",
									class: __mf_58(["vn-filter-btn", { "vn-filter-on": dirView.status === "same" }]),
									onClick: _cache[43] || (_cache[43] = ($event) => setDirFilter("same"))
								}, "已规范 " + __mf_61(dirStatusCounts.value.same), 3)) : __mf_82("", true),
								filtering.value ? (__mf_132(), __mf_83("button", {
									key: 4,
									type: "button",
									class: "vn-filter-btn",
									onClick: _cache[44] || (_cache[44] = ($event) => {
										dirView.query = "";
										setDirFilter("all");
									})
								}, "清除筛选")) : __mf_82("", true)
							])])) : __mf_82("", true),
							!inspecting.value && filtering.value ? (__mf_132(), __mf_83("p", _hoisted_126, "只处理筛选结果中勾选的文件，暂停文件夹改名。")) : __mf_82("", true),
							!isJobRunning.value && !actionItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_127, "没有可预览的项目。")) : !isJobRunning.value && isMultiMode.value && !filteredItems.value.length ? (__mf_132(), __mf_83("div", _hoisted_128, "没有符合当前搜索或筛选条件的项目。")) : __mf_82("", true),
							comparison.value.samples.length ? (__mf_132(), __mf_83("details", {
								key: 10,
								open: comparison.value.samples.length === 1,
								class: "vn-details"
							}, [__mf_84("summary", null, __mf_61(comparison.value.samples.length > 1 ? "分季命名示例（" + comparison.value.samples.length + " 组）" : "剧集命名示例"), 1), (__mf_132(true), __mf_83(__mf_69, null, __mf_138(comparison.value.samples, (example, i) => {
								return __mf_132(), __mf_83("div", {
									key: i,
									class: "vn-example vn-names"
								}, [comparison.value.samples.length > 1 ? (__mf_132(), __mf_83("small", _hoisted_130, __mf_61(example.season) + " · 例外 " + __mf_61(example.count), 1)) : __mf_82("", true), __mf_84("strong", null, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(example.parts, (part, index) => {
									return __mf_132(), __mf_83(__mf_69, { key: index }, [__mf_90(__mf_61(part.prefix), 1), __mf_84("span", {
										class: __mf_58(["vn-segment", "vn-tone-" + index % 5]),
										title: part.label
									}, __mf_61(part.text), 11, _hoisted_131)], 64);
								}), 128))])]);
							}), 128))], 8, _hoisted_129)) : __mf_82("", true),
							folderItems.value.length && !filtering.value ? (__mf_132(), __mf_83("div", _hoisted_132, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(folderItems.value, (folder, fi) => {
								return __mf_132(), __mf_83("div", {
									key: folder.path || fi,
									class: __mf_58(["vn-folder-card", ["vn-folder-" + (folder.status || "error"), { "vn-item-renamed": folder._renamed }]])
								}, [
									__mf_84("div", _hoisted_133, [
										!inspecting.value ? (__mf_132(), __mf_83("input", {
											key: 0,
											type: "checkbox",
											class: "vn-pick",
											"aria-label": "同步改名文件夹 " + folder.old_name,
											checked: chosen(folder),
											disabled: !eligible(folder),
											onChange: ($event) => choose(folder, $event.target.checked)
										}, null, 40, _hoisted_134)) : __mf_82("", true),
										__mf_91(_component_v_icon, {
											icon: "mdi-folder-outline",
											size: "20",
											class: "vn-folder-icon"
										}),
										__mf_84("span", _hoisted_135, [inspecting.value ? (__mf_132(), __mf_83("small", _hoisted_136, "当前　" + __mf_61(folder.old_name), 1)) : (__mf_132(), __mf_83("small", _hoisted_137, "文件夹")), __mf_84("strong", null, __mf_61(effectiveNewName(folder) || folder.old_name), 1)]),
										folder._renamed ? (__mf_132(), __mf_83("span", _hoisted_138, "已改名")) : !inspecting.value && folder.preview_token ? (__mf_132(), __mf_83("button", {
											key: 2,
											type: "button",
											class: "vn-btn vn-btn-sm",
											"aria-expanded": !!folder._editing,
											onClick: ($event) => folder._editing = !folder._editing
										}, __mf_61(folder._editing ? "收起" : "编辑"), 9, _hoisted_139)) : __mf_82("", true)
									]),
									folder._editing ? (__mf_132(), __mf_83("div", _hoisted_140, "原文件夹名　" + __mf_61(folder.old_name), 1)) : __mf_82("", true),
									folder._editing && !folder._renamed ? (__mf_132(), __mf_83("div", _hoisted_141, [
										__mf_84("label", { for: "vn-folder-name-" + fi }, "文件夹新名", 8, _hoisted_142),
										__mf_84("input", {
											id: "vn-folder-name-" + fi,
											class: "vn-input vn-mono vn-folder-input",
											type: "text",
											spellcheck: "false",
											autocomplete: "off",
											value: effectiveNewName(folder),
											onInput: ($event) => setManualName(folder, $event)
										}, null, 40, _hoisted_143),
										__mf_84("button", {
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-ghost",
											onClick: ($event) => resetManualName(folder)
										}, "恢复自动", 8, _hoisted_144)
									])) : __mf_82("", true),
									folder.status === "unrecognized" ? (__mf_132(), __mf_83("p", _hoisted_145, __mf_61(folder.warnings && folder.warnings[0] || "未识别到文件夹信息"), 1)) : folder.status === "collection" && !canRenameNow(folder) ? (__mf_132(), __mf_83("p", _hoisted_146, "多部作品合集，默认保留目录名；可手动填写新名。")) : __mf_82("", true),
									folder.error || folder._renameError || manualNameError(folder) && folder._manual_name !== void 0 ? (__mf_132(), __mf_83("p", _hoisted_147, __mf_61(folder.error || folder._renameError || manualNameError(folder)), 1)) : __mf_82("", true)
								], 2);
							}), 128))])) : __mf_82("", true),
							!inspecting.value && isMultiMode.value && selectableFiles.value.length ? (__mf_132(), __mf_83("label", _hoisted_148, [__mf_84("input", {
								type: "checkbox",
								class: "vn-pick",
								checked: chosenFiles.value.length === selectableFiles.value.length,
								indeterminate: !!chosenFiles.value.length && chosenFiles.value.length < selectableFiles.value.length,
								onChange: _cache[45] || (_cache[45] = ($event) => selectableFiles.value.forEach((it) => choose(it, $event.target.checked)))
							}, null, 40, _hoisted_149), __mf_90(" 全选" + __mf_61(filtering.value ? "匹配的" : "") + "可改名文件（" + __mf_61(selectableFiles.value.length) + "，含所有页） ", 1)])) : __mf_82("", true),
							__mf_84("div", _hoisted_150, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(displayedItems.value, (item, idx) => {
								return __mf_132(), __mf_83("div", {
									key: item.path || idx,
									class: "vn-review-row"
								}, [!inspecting.value && hasMultipleActions.value ? (__mf_132(), __mf_83("input", {
									key: 0,
									type: "checkbox",
									class: "vn-pick",
									"aria-label": "改名 " + item.old_name,
									checked: selectable(item) && chosen(item),
									disabled: !selectable(item),
									onChange: ($event) => choose(item, $event.target.checked)
								}, null, 40, _hoisted_151)) : __mf_82("", true), __mf_84("details", {
									class: __mf_58(["vn-item", ["vn-item-" + (item.status || "error"), {
										"vn-item-renamed": item._renamed,
										"vn-dir-item": isMultiMode.value
									}]]),
									open: isDetailOpen(item),
									onToggle: ($event) => onItemToggle(item, $event)
								}, [
									__mf_84("summary", _hoisted_153, [
										__mf_84("span", _hoisted_154, [
											inspecting.value && item.old_name !== effectiveNewName(item) ? (__mf_132(), __mf_83("small", _hoisted_155, [
												__mf_90("当前　" + __mf_61(item.old_name), 1),
												_cache[82] || (_cache[82] = __mf_84("br", null, null, -1)),
												_cache[83] || (_cache[83] = __mf_90("重新推算", -1))
											])) : __mf_82("", true),
											difference(item) ? (__mf_132(), __mf_83("strong", _hoisted_156, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(difference(item).parts, (part, index) => {
												return __mf_132(), __mf_83(__mf_69, { key: index }, [__mf_90(__mf_61(part.prefix), 1), __mf_84("span", {
													class: __mf_58({ "vn-changed": part.changed }),
													title: part.changed && part.expected ? "示例为 " + part.expected : part.label
												}, __mf_61(part.text), 11, _hoisted_157)], 64);
											}), 128))])) : (__mf_132(), __mf_83("strong", _hoisted_158, __mf_61(effectiveNewName(item) || "未生成新文件名"), 1)),
											difference(item)?.missing.length ? (__mf_132(), __mf_83("span", _hoisted_159, "缺少 " + __mf_61(difference(item).missing.join("、")), 1)) : __mf_82("", true),
											item._renameError || item.error || item.needs_review ? (__mf_132(), __mf_83("span", _hoisted_160, __mf_61(item._renameError || item.error || item.batch_differences?.[0] || "请核对差异后单独确认"), 1)) : __mf_82("", true)
										]),
										item._renamed || itemStatusKey(item) !== "ready" ? (__mf_132(), __mf_83("span", {
											key: 0,
											class: __mf_58(["vn-status-badge", "vn-st-" + itemStatusKey(item)])
										}, __mf_61(itemStatusText(item)), 3)) : __mf_82("", true),
										cloudPreview.value && !item.extra ? (__mf_132(), __mf_83("span", _hoisted_161, __mf_61(measured(item) ? item.cloud_status : "名称推断"), 1)) : __mf_82("", true),
										__mf_84("span", _hoisted_162, __mf_61(isDetailOpen(item) ? "收起" : inspecting.value ? "详情" : isIssue(item) ? "处理" : "编辑"), 1)
									]),
									__mf_84("div", _hoisted_163, __mf_61(inspecting.value ? "当前名称" : "原文件名") + "　" + __mf_61(item.old_name), 1),
									!inspecting.value ? (__mf_132(), __mf_83("div", _hoisted_164, [__mf_84("div", _hoisted_165, [
										!item._renamed ? (__mf_132(), __mf_83("button", {
											key: 0,
											type: "button",
											class: "vn-btn vn-btn-sm",
											onClick: ($event) => toggleCandidates(item)
										}, __mf_61(candState[item.path] && candState[item.path].open ? "收起候选" : "搜索作品"), 9, _hoisted_166)) : __mf_82("", true),
										!item._renamed ? (__mf_132(), __mf_83("button", {
											key: 1,
											type: "button",
											class: "vn-btn vn-btn-sm",
											onClick: ($event) => toggleCorrection(item)
										}, __mf_61(editState[item.path] && editState[item.path].open ? "收起纠错" : "修改识别"), 9, _hoisted_167)) : __mf_82("", true),
										item.preview_token && !item._renamed && item.needs_review ? (__mf_132(), __mf_83("button", {
											key: 2,
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-primary",
											disabled: !canRenameNow(item) || renamingPath.value === item.path || isJobRunning.value || batchRenaming.value,
											onClick: ($event) => enqueue([item])
										}, __mf_61(renamingPath.value === item.path ? "改名中…" : "已核对，仅改此项"), 9, _hoisted_168)) : __mf_82("", true),
										item._renamed ? (__mf_132(), __mf_83("span", _hoisted_169, "✓ 已改名")) : __mf_82("", true)
									])])) : __mf_82("", true),
									candState[item.path] && candState[item.path].open ? (__mf_132(), __mf_83("div", _hoisted_170, [
										__mf_84("div", _hoisted_171, [_cache[84] || (_cache[84] = __mf_84("strong", null, "搜索 TMDB 候选", -1)), candState[item.path].query ? (__mf_132(), __mf_83("span", _hoisted_172, "查询词：" + __mf_61(candState[item.path].query), 1)) : __mf_82("", true)]),
										__mf_84("div", _hoisted_173, [
											__mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => candState[item.path].query = $event,
												class: "vn-input",
												type: "search",
												"aria-label": "搜索作品名称",
												placeholder: "输入片名",
												onKeydown: __mf_23(__mf_24(($event) => !$event.isComposing && searchCandidates(item), ["prevent"]), ["enter"])
											}, null, 40, _hoisted_174), [[__mf_21, candState[item.path].query]]),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm",
												disabled: candState[item.path].loading,
												onClick: ($event) => searchCandidates(item)
											}, __mf_61(candState[item.path].loading ? "搜索中…" : "搜索候选"), 9, _hoisted_175),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-ghost",
												onClick: ($event) => candState[item.path].open = false
											}, "收起", 8, _hoisted_176)
										]),
										candState[item.path].error ? (__mf_132(), __mf_83("p", _hoisted_177, __mf_61(candState[item.path].error), 1)) : !candState[item.path].loading && candState[item.path].searched && !candState[item.path].list.length ? (__mf_132(), __mf_83("p", _hoisted_178, "没有找到候选，可以换个查询词再试。")) : __mf_82("", true),
										candState[item.path].list.length ? (__mf_132(), __mf_83("ul", _hoisted_179, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(candState[item.path].list, (c, ci) => {
											return __mf_132(), __mf_83("li", {
												key: candidateKey(c, ci),
												class: "vn-cand-item"
											}, [__mf_84("div", _hoisted_180, [
												__mf_84("div", null, [
													__mf_84("strong", null, __mf_61(c.title || "（无标题）"), 1),
													_cache[85] || (_cache[85] = __mf_90(" ", -1)),
													c.year ? (__mf_132(), __mf_83("span", _hoisted_181, "(" + __mf_61(c.year) + ")", 1)) : __mf_82("", true)
												]),
												candidateAlt(c) ? (__mf_132(), __mf_83("div", _hoisted_182, __mf_61(candidateAlt(c)), 1)) : __mf_82("", true),
												__mf_84("div", _hoisted_183, [__mf_90(__mf_61(c.type || "未知类型") + " · " + __mf_61(c.media_source) + " · ID " + __mf_61(c.media_id), 1), c.tmdb_id ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_90(" · TMDB " + __mf_61(c.tmdb_id), 1)], 64)) : __mf_82("", true)])
											]), __mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary",
												disabled: previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => useCandidate(item, c)
											}, "选择此作品", 8, _hoisted_184)]);
										}), 128))])) : __mf_82("", true)
									])) : __mf_82("", true),
									item.origin_name && item.origin_name !== item.old_name ? (__mf_132(), __mf_83("div", _hoisted_185, [_cache[86] || (_cache[86] = __mf_84("span", { class: "vn-lineage-tag" }, "最初", -1)), __mf_84("span", {
										class: "vn-mono vn-lineage-name",
										title: item.origin_path
									}, __mf_61(item.origin_name), 9, _hoisted_186)])) : __mf_82("", true),
									!inspecting.value && item.preview_token && !item._renamed ? (__mf_132(), __mf_83("div", _hoisted_187, [
										__mf_84("label", {
											class: "vn-manual-label",
											for: "vn-manual-name-" + idx
										}, "新文件名", 8, _hoisted_188),
										__mf_84("div", _hoisted_189, [__mf_84("input", {
											id: "vn-manual-name-" + idx,
											class: "vn-input vn-mono vn-manual-input",
											type: "text",
											spellcheck: "false",
											autocomplete: "off",
											value: effectiveNewName(item),
											onInput: ($event) => setManualName(item, $event)
										}, null, 40, _hoisted_190), __mf_84("button", {
											type: "button",
											class: "vn-btn vn-btn-sm vn-btn-ghost",
											onClick: ($event) => resetManualName(item)
										}, "恢复自动", 8, _hoisted_191)]),
										manualNameError(item) ? (__mf_132(), __mf_83("p", _hoisted_192, __mf_61(manualNameError(item)), 1)) : __mf_82("", true)
									])) : __mf_82("", true),
									item.error || item._renameError ? (__mf_132(), __mf_83("p", _hoisted_193, __mf_61(item.error || item._renameError), 1)) : __mf_82("", true),
									item.warnings && item.warnings.length ? (__mf_132(), __mf_83("ul", _hoisted_194, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.warnings, (w, wi) => {
										return __mf_132(), __mf_83("li", { key: wi }, "⚠ " + __mf_61(w), 1);
									}), 128))])) : __mf_82("", true),
									item.batch_differences && item.batch_differences.length ? (__mf_132(), __mf_83("ul", _hoisted_195, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.batch_differences, (d, di) => {
										return __mf_132(), __mf_83("li", { key: di }, "⚑ " + __mf_61(d), 1);
									}), 128))])) : __mf_82("", true),
									__mf_84("div", _hoisted_196, [
										item.recognized ? (__mf_132(), __mf_83("span", _hoisted_197, "识别 · " + __mf_61(recognitionLine(item.recognized)), 1)) : (__mf_132(), __mf_83("span", _hoisted_198, "未识别")),
										tmdbUrl(item.recognized) ? (__mf_132(), __mf_83("a", {
											key: 2,
											class: "vn-tmdb-link",
											href: tmdbUrl(item.recognized),
											target: "_blank",
											rel: "noopener noreferrer",
											title: "在新标签页打开 TMDB"
										}, "TMDB ↗", 8, _hoisted_199)) : __mf_82("", true),
										!cloudPreview.value && item.probe && item.probe.ok === false ? (__mf_132(), __mf_83("span", _hoisted_200, "ffprobe 未成功")) : __mf_82("", true),
										item.batch_applied && (item.batch_source_season !== item.batch_target_season || item.batch_source_episode !== item.batch_target_episode) ? (__mf_132(), __mf_83("span", _hoisted_201, __mf_61(batchMappingLabel(item)), 1)) : __mf_82("", true),
										item.applied_candidate && !item.batch_applied ? (__mf_132(), __mf_83("span", _hoisted_202, "TMDB 已修正")) : __mf_82("", true),
										item.applied_overrides && Object.keys(item.applied_overrides).length && !item.batch_applied ? (__mf_132(), __mf_83("span", _hoisted_203, "已手动修正")) : __mf_82("", true)
									]),
									editState[item.path] && editState[item.path].open ? (__mf_132(), __mf_83("div", _hoisted_204, [
										_cache[106] || (_cache[106] = __mf_84("div", { class: "vn-correct-head" }, [__mf_84("strong", null, "修改识别")], -1)),
										__mf_84("div", _hoisted_205, [
											__mf_84("label", _hoisted_206, [_cache[87] || (_cache[87] = __mf_84("span", null, "TMDB ID", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].tmdbId = $event,
												class: "vn-input",
												type: "text",
												inputmode: "numeric",
												autocomplete: "off",
												placeholder: "例如 226145",
												onKeydown: __mf_23(__mf_24(($event) => applyTmdbId(item), ["prevent"]), ["enter"])
											}, null, 40, _hoisted_207), [[
												__mf_21,
												editState[item.path].tmdbId,
												void 0,
												{ trim: true }
											]])]),
											__mf_84("label", _hoisted_208, [_cache[89] || (_cache[89] = __mf_84("span", null, "类型", -1)), __mf_168(__mf_84("select", {
												"onUpdate:modelValue": ($event) => editState[item.path].tmdbType = $event,
												class: "vn-input"
											}, [..._cache[88] || (_cache[88] = [
												__mf_84("option", { value: "auto" }, "自动（先电影后剧集）", -1),
												__mf_84("option", { value: "电影" }, "电影", -1),
												__mf_84("option", { value: "电视剧" }, "电视剧", -1)
											])], 8, _hoisted_209), [[__mf_20, editState[item.path].tmdbType]])]),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary vn-correct-submit",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => applyTmdbId(item)
											}, __mf_61(editState[item.path].busy ? "处理中…" : "重新识别"), 9, _hoisted_210)
										]),
										_cache[107] || (_cache[107] = __mf_84("div", { class: "vn-correct-rule" }, [__mf_84("span", null, "或手动编辑识别字段与原文件名信息")], -1)),
										__mf_84("div", _hoisted_211, [
											__mf_84("label", _hoisted_212, [_cache[90] || (_cache[90] = __mf_84("span", null, "标题", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_213), [[__mf_21, editState[item.path].fields.title]])]),
											__mf_84("label", _hoisted_214, [_cache[91] || (_cache[91] = __mf_84("span", null, "原始标题", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.original_title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_215), [[__mf_21, editState[item.path].fields.original_title]])]),
											__mf_84("label", _hoisted_216, [_cache[92] || (_cache[92] = __mf_84("span", null, "英文标题", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.en_title = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off"
											}, null, 8, _hoisted_217), [[__mf_21, editState[item.path].fields.en_title]])]),
											__mf_84("label", _hoisted_218, [_cache[93] || (_cache[93] = __mf_84("span", null, "原语种", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.original_language = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "zh / en / ja…"
											}, null, 8, _hoisted_219), [[__mf_21, editState[item.path].fields.original_language]])]),
											__mf_84("label", _hoisted_220, [_cache[94] || (_cache[94] = __mf_84("span", null, "年份", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.year = $event,
												class: "vn-input",
												type: "text",
												inputmode: "numeric",
												autocomplete: "off"
											}, null, 8, _hoisted_221), [[__mf_21, editState[item.path].fields.year]])]),
											__mf_84("label", _hoisted_222, [_cache[96] || (_cache[96] = __mf_84("span", null, "类型", -1)), __mf_168(__mf_84("select", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.type = $event,
												class: "vn-input"
											}, [..._cache[95] || (_cache[95] = [__mf_84("option", { value: "电影" }, "电影", -1), __mf_84("option", { value: "电视剧" }, "电视剧", -1)])], 8, _hoisted_223), [[__mf_20, editState[item.path].fields.type]])]),
											__mf_84("label", _hoisted_224, [_cache[97] || (_cache[97] = __mf_84("span", null, "季", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.season = $event,
												class: "vn-input",
												type: "number",
												min: "0",
												step: "1",
												disabled: editState[item.path].fields.type === "电影"
											}, null, 8, _hoisted_225), [[__mf_21, editState[item.path].fields.season]])]),
											__mf_84("label", _hoisted_226, [_cache[98] || (_cache[98] = __mf_84("span", null, "集", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.episode = $event,
												class: "vn-input",
												type: "number",
												min: "0",
												step: "1",
												disabled: editState[item.path].fields.type === "电影"
											}, null, 8, _hoisted_227), [[__mf_21, editState[item.path].fields.episode]])]),
											_cache[105] || (_cache[105] = __mf_84("div", { class: "vn-edit-section-title" }, "原文件名信息", -1)),
											__mf_84("label", _hoisted_228, [_cache[99] || (_cache[99] = __mf_84("span", null, "剪辑版本", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.edition = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "Director's Cut / Extended / Uncut…"
											}, null, 8, _hoisted_229), [[__mf_21, editState[item.path].fields.edition]])]),
											__mf_84("label", _hoisted_230, [_cache[100] || (_cache[100] = __mf_84("span", null, "平台", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.web_source = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "NF / DSNP / AMZN / TVB…"
											}, null, 8, _hoisted_231), [[__mf_21, editState[item.path].fields.web_source]])]),
											__mf_84("label", _hoisted_232, [_cache[101] || (_cache[101] = __mf_84("span", null, "来源", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.resource_type = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "WEB-DL / BluRay / BDRip / HDTV…"
											}, null, 8, _hoisted_233), [[__mf_21, editState[item.path].fields.resource_type]])]),
											__mf_84("label", _hoisted_234, [_cache[102] || (_cache[102] = __mf_84("span", null, "发布修订", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.revision = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "PROPER / REPACK / RERIP…"
											}, null, 8, _hoisted_235), [[__mf_21, editState[item.path].fields.revision]])]),
											__mf_84("label", _hoisted_236, [_cache[103] || (_cache[103] = __mf_84("span", null, "制作组", -1)), __mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.release_group = $event,
												class: "vn-input",
												type: "text",
												autocomplete: "off",
												placeholder: "留空则使用 NoGroup"
											}, null, 8, _hoisted_237), [[__mf_21, editState[item.path].fields.release_group]])]),
											__mf_84("label", _hoisted_238, [__mf_168(__mf_84("input", {
												"onUpdate:modelValue": ($event) => editState[item.path].fields.remux = $event,
												type: "checkbox"
											}, null, 8, _hoisted_239), [[__mf_17, editState[item.path].fields.remux]]), _cache[104] || (_cache[104] = __mf_84("span", null, "REMUX", -1))])
										]),
										__mf_84("div", _hoisted_240, [
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-primary",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												onClick: ($event) => applyManualFields(item)
											}, __mf_61(editState[item.path].busy ? "重算中…" : "应用并重算"), 9, _hoisted_241),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm",
												disabled: editState[item.path].busy,
												onClick: ($event) => resetEditForm(item)
											}, "重置表单", 8, _hoisted_242),
											__mf_84("button", {
												type: "button",
												class: "vn-btn vn-btn-sm vn-btn-ghost",
												disabled: editState[item.path].busy || previewLoading.value || isJobRunning.value || batchRenaming.value,
												title: "忽略保存的人工修正，重新按最初文件名自动识别",
												onClick: ($event) => resetAutoRecognition(item)
											}, "恢复自动", 8, _hoisted_243)
										]),
										editState[item.path].error ? (__mf_132(), __mf_83("p", _hoisted_244, __mf_61(editState[item.path].error), 1)) : __mf_82("", true),
										_cache[108] || (_cache[108] = __mf_84("p", { class: "vn-correct-hint" }, "技术参数由 ffprobe 读取；确认改名后保存修正。", -1))
									])) : __mf_82("", true),
									__mf_84("details", _hoisted_245, [
										__mf_84("summary", null, [_cache[109] || (_cache[109] = __mf_90("字段明细 ", -1)), __mf_84("span", _hoisted_246, __mf_61(item.fields ? item.fields.length : 0), 1)]),
										__mf_84("div", _hoisted_247, [item.fields && item.fields.length ? (__mf_132(), __mf_83("table", _hoisted_248, [__mf_84("thead", null, [__mf_84("tr", null, [
											_cache[110] || (_cache[110] = __mf_84("th", null, "字段", -1)),
											_cache[111] || (_cache[111] = __mf_84("th", null, "值", -1)),
											_cache[112] || (_cache[112] = __mf_84("th", null, "来源", -1)),
											!cloudPreview.value || measured(item) ? (__mf_132(), __mf_83("th", _hoisted_249, "ffprobe 实测")) : __mf_82("", true),
											_cache[113] || (_cache[113] = __mf_84("th", null, "原文件名推断", -1))
										])]), __mf_84("tbody", null, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.fields, (field, fi) => {
											return __mf_132(), __mf_83("tr", { key: field.key || fi }, [
												__mf_84("td", _hoisted_250, __mf_61(field.label || field.key), 1),
												__mf_84("td", _hoisted_251, [__mf_90(__mf_61(showValue(field.value)), 1), field.key === "audio_codec" && field.value === "DDP" ? (__mf_132(), __mf_83("small", _hoisted_252, "Dolby Digital Plus（EAC3）")) : __mf_82("", true)]),
												__mf_84("td", null, [__mf_84("span", _hoisted_253, __mf_61(field.source || ""), 1)]),
												!cloudPreview.value || measured(item) ? (__mf_132(), __mf_83("td", _hoisted_254, __mf_61(field.probe_value || ""), 1)) : __mf_82("", true),
												__mf_84("td", _hoisted_255, __mf_61(field.filename_value || ""), 1)
											]);
										}), 128))])])) : __mf_82("", true)]),
										!item.fields || !item.fields.length ? (__mf_132(), __mf_83("p", _hoisted_256, "没有字段明细。")) : __mf_82("", true)
									]),
									!cloudPreview.value || measured(item) ? (__mf_132(), __mf_83("details", _hoisted_257, [_cache[116] || (_cache[116] = __mf_84("summary", null, "音轨与字幕", -1)), item.probe && item.probe.ok ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
										__mf_84("div", _hoisted_258, [_cache[114] || (_cache[114] = __mf_90("音轨 ", -1)), __mf_84("span", _hoisted_259, __mf_61(item.probe.audio_count !== void 0 && item.probe.audio_count !== null ? item.probe.audio_count : (item.probe.audio_tracks || []).length), 1)]),
										item.probe.audio_tracks && item.probe.audio_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_260, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.audio_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: ti }, [
												__mf_84("span", _hoisted_261, "音轨 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.audio_channels,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_262, "默认音轨")) : __mf_82("", true),
												t.selected_for_naming ? (__mf_132(), __mf_83("span", _hoisted_263, "命名采用")) : __mf_82("", true),
												t.atmos ? (__mf_132(), __mf_83("span", _hoisted_264, "Atmos")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_265, "没有检测到音轨。")),
										__mf_84("div", _hoisted_266, [_cache[115] || (_cache[115] = __mf_90("字幕 ", -1)), __mf_84("span", _hoisted_267, __mf_61(item.probe.subtitle_count || 0), 1)]),
										item.probe.subtitle_tracks && item.probe.subtitle_tracks.length ? (__mf_132(), __mf_83("ul", _hoisted_268, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(item.probe.subtitle_tracks, (t, ti) => {
											return __mf_132(), __mf_83("li", { key: t.index !== void 0 ? t.index : ti }, [
												__mf_84("span", _hoisted_269, "字幕 " + __mf_61(ti + 1), 1),
												__mf_90(" " + __mf_61([
													t.codec,
													t.language,
													t.title
												].filter(Boolean).join(" · ") || "—") + " ", 1),
												t.default ? (__mf_132(), __mf_83("span", _hoisted_270, "默认")) : __mf_82("", true),
												t.forced ? (__mf_132(), __mf_83("span", _hoisted_271, "强制")) : __mf_82("", true),
												t.hearing_impaired ? (__mf_132(), __mf_83("span", _hoisted_272, "SDH")) : __mf_82("", true)
											]);
										}), 128))])) : (__mf_132(), __mf_83("p", _hoisted_273, "没有内嵌字幕（外挂 .srt/.ass 文件不在视频流里，ffprobe 对视频看不出来）。")),
										__mf_84("p", _hoisted_274, "探测方式：" + __mf_61(cloudPreview.value ? "115 分段读取 · ffprobe · " + item.cloud_status : item.probe.source || "—"), 1)
									], 64)) : (__mf_132(), __mf_83("p", _hoisted_275, __mf_61(item.probe && item.probe.error || "ffprobe 未运行或没有返回结果。"), 1))])) : __mf_82("", true)
								], 42, _hoisted_152)]);
							}), 128))]),
							isMultiMode.value && pageCount.value > 1 ? (__mf_132(), __mf_83("nav", _hoisted_276, [
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value <= 1,
									onClick: _cache[46] || (_cache[46] = ($event) => goDirPage(-1))
								}, "上一页", 8, _hoisted_277),
								__mf_84("span", _hoisted_278, __mf_61(currentPage.value) + " / " + __mf_61(pageCount.value), 1),
								__mf_84("button", {
									type: "button",
									class: "vn-btn vn-btn-sm",
									disabled: currentPage.value >= pageCount.value,
									onClick: _cache[47] || (_cache[47] = ($event) => goDirPage(1))
								}, "下一页", 8, _hoisted_279)
							])) : __mf_82("", true)
						], 64)) : __mf_82("", true)
					], 8, _hoisted_62$1),
					inspecting.value ? (__mf_132(), __mf_83("footer", _hoisted_280, [cloudPreview.value && previewLoading.value ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("span", _hoisted_281, "已完成 " + __mf_61(cloudProgress.done) + " / " + __mf_61(cloudProgress.total), 1), cloudProgress.total > 1 ? (__mf_132(), __mf_83("button", {
						key: 0,
						type: "button",
						class: "vn-btn",
						disabled: cloudProgress.stop,
						onClick: _cache[48] || (_cache[48] = ($event) => cloudProgress.stop = true)
					}, __mf_61(cloudProgress.stop ? "正在完成当前项…" : "停止并查看结果"), 9, _hoisted_282)) : __mf_82("", true)], 64)) : (__mf_132(), __mf_83("span", _hoisted_283, __mf_61(cloudPreview.value ? cloudSummary.value : "预览为实时推算结果，不会修改文件。"), 1)), __mf_84("button", {
						type: "button",
						class: "vn-btn",
						onClick: closeModal
					}, __mf_61(cloudPreview.value ? "关闭预览" : "返回记录"), 1)])) : preview.value && actionItems.value.length ? (__mf_132(), __mf_83("footer", _hoisted_284, [
						__mf_84("div", _hoisted_285, [result.value ? (__mf_132(), __mf_83("span", _hoisted_286, __mf_61(result.value), 1)) : __mf_82("", true), !batchRenaming.value ? (__mf_132(), __mf_83("strong", _hoisted_287, "已选 " + __mf_61(chosenFiles.value.length) + " 个文件 · " + __mf_61(chosenFolders.value.length) + " 个文件夹", 1)) : __mf_82("", true)]),
						renamedAny.value && !batchRenaming.value ? (__mf_132(), __mf_83("button", {
							key: 0,
							type: "button",
							class: "vn-btn",
							onClick: showHistory
						}, "查看记录")) : __mf_82("", true),
						__mf_84("button", {
							type: "button",
							class: "vn-btn",
							disabled: batchRenaming.value,
							onClick: closeModal
						}, __mf_61(renamedAny.value ? "完成" : "取消"), 9, _hoisted_288),
						!renamedAny.value || readyItems.value.length || batchRenaming.value ? (__mf_132(), __mf_83("button", {
							key: 1,
							type: "button",
							class: "vn-btn vn-btn-primary",
							disabled: !readyItems.value.length || batchOpen.value || correcting.value || batch.busy || !!renamingPath.value || isJobRunning.value || batchRenaming.value,
							onClick: _cache[49] || (_cache[49] = ($event) => enqueue(readyItems.value))
						}, __mf_61(batchOpen.value ? "请先更新预览或收起编辑" : batchRenaming.value ? "提交中…" : "确认改名（" + readyItems.value.length + "）"), 9, _hoisted_289)) : __mf_82("", true)
					])) : __mf_82("", true)
				], 544)])) : __mf_82("", true)]))
			]);
		};
	}
}, [["__scopeId", "data-v-05aedcc5"]]);
// src/taskProgress.js
var labels = {
	prepare: "准备任务",
	scan: "扫描目录",
	probe: "探测规格",
	busy: "其他文件正在探测",
	recognize: "识别作品",
	folder: "计算目录名",
	check: "核对源和目标",
	write: "执行改名",
	verify: "核对改名结果"
};
function receiveProgress(job, now = Date.now() / 1e3) {
	const p = job?.progress;
	if (!Number.isFinite(p?.server_time)) return job;
	return {
		...job,
		progress: {
			...p,
			clockOffset: p.server_time - now
		}
	};
}
function duration(seconds) {
	const n = Math.ceil(seconds);
	const hours = Math.floor(n / 3600);
	const minutes = Math.floor(n % 3600 / 60);
	const parts = [];
	if (hours) parts.push(hours + " 小时");
	if (minutes) parts.push(minutes + " 分");
	if (n % 60 && !hours) parts.push(n % 60 + " 秒");
	return parts.join(" ");
}
function waiting(wait, now) {
	if (!wait) return "";
	const left = wait.until - now;
	if (wait.reason === "spacing") return left > 0 ? "115 写入间隔 · " + duration(left) + "后继续" : "";
	if (wait.reason === "probe_spacing") return left > 0 ? "探测间隔 · " + duration(left) + "后继续" : "";
	const reason = wait.reason === "rate_limit" ? "115 限流" : "网络暂时不可用";
	if (!wait.attempt) return left > 0 ? reason + " · " + duration(left) + "后继续" : "";
	const action = left > 0 ? duration(left) + "后自动重试" : "重试中";
	return reason + " · " + action + "（" + wait.attempt + "/" + wait.limit + "）";
}
function progressView(job, now = Date.now() / 1e3) {
	const p = job.progress || {};
	const running = job.state === "running";
	const restore = job.mode === "restore";
	const preparing = job.mode === "direct" && job.prepared < job.total;
	const writing = !preparing && p.write_total > 0;
	const total = writing ? p.write_total : job.total;
	const done = writing ? p.write_done : preparing ? job.prepared : job.done;
	const view = {
		stage: "",
		count: (preparing ? "已检查" : writing ? restore ? "恢复进度" : "改名进度" : "已处理") + " " + done + " / " + total,
		done,
		total,
		eta: "",
		wait: ""
	};
	if (!running) return view;
	view.stage = restore && p.stage === "write" ? "恢复原名" : labels[p.stage] || "";
	if (p.stage === "scan") {
		view.total = 0;
		view.count = "已扫描 " + p.scanned + " 个目录 · 发现 " + p.found + " 个视频";
	}
	const serverNow = now + (p.clockOffset || 0);
	view.wait = waiting(p.wait, serverNow);
	const left = p.eta_at - serverNow;
	if (left > 0) view.eta = "预计剩余 " + duration(left);
	else if (p.stage && !view.wait && ![
		"scan",
		"busy",
		"verify"
	].includes(p.stage)) view.eta = "正在估算剩余时间";
	return view;
}
// src/taskFeed.js
var active = (j) => [
	"queued",
	"running",
	"paused",
	"interrupted"
].includes(j.state);
function mergeCards(previous, data) {
	if (data.unchanged) return previous;
	const cards = new Map(previous.map((job) => [job.id, job]));
	for (const job of data.items) cards.set(job.id, receiveProgress(job));
	const next = data.order.map((id) => cards.get(id));
	if (next.some((job) => !job)) throw new Error("记录列表已变化，请刷新");
	return next;
}
function createTaskFeed(client) {
	const page = __mf_48({
		items: [],
		page: 1,
		pages: 1,
		total: 0,
		counts: {}
	});
	const expanded = __mf_45("");
	const detail = __mf_48(null);
	const loading = __mf_45(false);
	const error = __mf_45("");
	const detailError = __mf_45("");
	let listSeq = 0, detailSeq = 0;
	function close() {
		++detailSeq;
		expanded.value = "";
		detail.value = null;
		detailError.value = "";
	}
	async function read(id, previous) {
		const data = await client.get("tasks", {
			detail: id,
			known: previous?.revision
		});
		if (data.unchanged) return previous;
		const job = receiveProgress(data.item);
		if (!job || job.id !== id) throw new Error("记录已变化，请刷新");
		if (data.patch) {
			job.items = previous.items.slice();
			for (const [index, row] of data.patch) job.items[index] = row;
		}
		if (!active(job)) compareRecords(job);
		return job;
	}
	async function open(id) {
		if (expanded.value !== id) close();
		expanded.value = id;
		detailError.value = "";
		const seq = ++detailSeq;
		try {
			const job = await read(id, detail.value);
			if (seq === detailSeq) detail.value = job;
		} catch (e) {
			if (seq === detailSeq) {
				detail.value = null;
				detailError.value = errText(e);
			}
		}
	}
	async function load(params) {
		const seq = ++listSeq;
		loading.value = true;
		const previous = page.value.items;
		try {
			const known = previous.map((j) => j.revision).join(",");
			const data = await client.get("tasks", {
				...params,
				focus: params.focus || expanded.value,
				known
			});
			if (seq !== listSeq) return;
			const items = mergeCards(previous, data);
			page.value = {
				...data,
				items
			};
			error.value = "";
			const current = items.find((j) => j.id === (params.focus || expanded.value));
			if (!current) close();
			else if (current.revision !== detail.value?.revision) await open(current.id);
		} catch (e) {
			if (seq === listSeq) error.value = errText(e);
		} finally {
			if (seq === listSeq) loading.value = false;
		}
	}
	function cancel() {
		++listSeq;
		loading.value = false;
		close();
	}
	return {
		page,
		expanded,
		detail,
		loading,
		error,
		detailError,
		load,
		open,
		close,
		read,
		cancel
	};
}
// src/components/TaskProgress.vue
var _hoisted_1$2 = { class: "progress-box" };
var _hoisted_2$2 = { class: "phase" };
var _hoisted_3$2 = { key: 0 };
var _hoisted_4$2 = {
	key: 1,
	class: "eta",
	role: "timer"
};
var _hoisted_5$2 = [
	"aria-label",
	"value",
	"max"
];
var _hoisted_6$2 = {
	key: 0,
	class: "context"
};
var _hoisted_7$1 = {
	key: 1,
	class: "current"
};
var TaskProgress_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "TaskProgress",
	props: { job: {
		type: Object,
		required: true
	} },
	setup(__props) {
		const props = __props;
		const now = __mf_45(Date.now() / 1e3);
		const view = __mf_80(() => progressView(props.job, now.value));
		let timer;
		function tick() {
			now.value = Date.now() / 1e3;
		}
		function syncClock() {
			clearInterval(timer);
			const p = props.job.progress;
			tick();
			if (!document.hidden && props.job.state === "running" && (p?.eta_at || p?.wait?.until)) timer = setInterval(tick, 1e3);
		}
		__mf_161(() => props.job, syncClock);
		__mf_126(() => {
			document.addEventListener("visibilitychange", syncClock);
			syncClock();
		});
		__mf_122(() => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", syncClock);
		});
		return (_ctx, _cache) => {
			return __mf_132(), __mf_83("div", _hoisted_1$2, [
				__mf_84("div", _hoisted_2$2, [
					view.value.stage ? (__mf_132(), __mf_83("strong", _hoisted_3$2, __mf_61(view.value.stage), 1)) : __mf_82("", true),
					__mf_84("span", null, __mf_61(view.value.count), 1),
					view.value.eta ? (__mf_132(), __mf_83("span", _hoisted_4$2, __mf_61(view.value.eta), 1)) : __mf_82("", true)
				]),
				__mf_84("progress", {
					"aria-label": view.value.count,
					value: view.value.total ? view.value.done : void 0,
					max: view.value.total || 1
				}, null, 8, _hoisted_5$2),
				view.value.wait || __props.job.current ? (__mf_132(), __mf_83("div", _hoisted_6$2, [view.value.wait ? (__mf_132(), __mf_83("span", {
					key: 0,
					class: __mf_58(["wait", { delay: ["network", "rate_limit"].includes(__props.job.progress.wait.reason) }])
				}, __mf_61(view.value.wait), 3)) : __mf_82("", true), __props.job.current && __props.job.state !== "queued" ? (__mf_132(), __mf_83("span", _hoisted_7$1, __mf_61(__props.job.current), 1)) : __mf_82("", true)])) : __mf_82("", true)
			]);
		};
	}
}, [["__scopeId", "data-v-c88de341"]]);
// src/components/HistoryWorkspace.vue
var _hoisted_1$1 = { class: "jobs" };
var _hoisted_2$1 = ["aria-pressed", "onClick"];
var _hoisted_3$1 = {
	key: 0,
	class: "pager"
};
var _hoisted_4$1 = ["value"];
var _hoisted_5$1 = ["disabled"];
var _hoisted_6$1 = ["value"];
var _hoisted_7 = ["value"];
var _hoisted_8 = ["disabled"];
var _hoisted_9 = {
	key: 1,
	role: "alert"
};
var _hoisted_10 = {
	key: 2,
	role: "status"
};
var _hoisted_11 = {
	key: 3,
	class: "empty"
};
var _hoisted_12 = { class: "top" };
var _hoisted_13 = ["aria-expanded", "onClick"];
var _hoisted_14 = { class: "arrow" };
var _hoisted_15 = { class: "name" };
var _hoisted_16 = {
	key: 0,
	class: "actions"
};
var _hoisted_17 = ["disabled", "onClick"];
var _hoisted_18 = ["disabled", "onClick"];
var _hoisted_19 = ["disabled", "onClick"];
var _hoisted_20 = {
	key: 1,
	class: "actions"
};
var _hoisted_21 = ["disabled", "onClick"];
var _hoisted_22 = ["disabled", "onClick"];
var _hoisted_23 = ["disabled", "onClick"];
var _hoisted_24 = ["disabled", "onClick"];
var _hoisted_25 = ["onClick"];
var _hoisted_26 = {
	key: 0,
	class: "stats"
};
var _hoisted_27 = { key: 0 };
var _hoisted_28 = { key: 1 };
var _hoisted_29 = { key: 2 };
var _hoisted_30 = {
	key: 1,
	class: "stats"
};
var _hoisted_31 = { key: 1 };
var _hoisted_32 = { key: 2 };
var _hoisted_33 = { key: 3 };
var _hoisted_34 = ["aria-pressed", "onClick"];
var _hoisted_35 = {
	key: 3,
	role: "alert"
};
var _hoisted_36 = {
	key: 4,
	class: "details tools"
};
var _hoisted_37 = { role: "alert" };
var _hoisted_38 = ["onClick"];
var _hoisted_39 = {
	key: 1,
	role: "status"
};
var _hoisted_40 = {
	key: 5,
	class: "details"
};
var _hoisted_41 = ["onClick"];
var _hoisted_42 = {
	key: 6,
	class: "details"
};
var _hoisted_43 = { key: 0 };
var _hoisted_44 = {
	key: 1,
	class: "tools"
};
var _hoisted_45 = [
	"indeterminate",
	"checked",
	"onChange"
];
var _hoisted_46 = ["disabled", "onClick"];
var _hoisted_47 = ["disabled"];
var _hoisted_48 = [
	"checked",
	"indeterminate",
	"aria-label",
	"onChange"
];
var _hoisted_49 = [
	"title",
	"aria-expanded",
	"disabled",
	"onClick"
];
var _hoisted_50 = { class: "arrow" };
var _hoisted_51 = { class: "name" };
var _hoisted_52 = { key: 0 };
var _hoisted_53 = ["title"];
var _hoisted_54 = { key: 1 };
var _hoisted_55 = { key: 2 };
var _hoisted_56 = { class: "missing" };
var _hoisted_57 = { key: 3 };
var _hoisted_58 = { key: 4 };
var _hoisted_59 = {
	key: 5,
	class: "warning"
};
var _hoisted_60 = { class: "meta" };
var _hoisted_61 = { key: 0 };
var _hoisted_62 = { key: 1 };
var _hoisted_63 = {
	key: 2,
	class: "warning"
};
var _hoisted_64 = {
	key: 3,
	class: "warning"
};
var _hoisted_65 = ["onClick"];
var _hoisted_66 = ["onClick"];
var _hoisted_67 = { class: "menu" };
var _hoisted_68 = ["onClick"];
var _hoisted_69 = ["onClick"];
var _hoisted_70 = ["onClick"];
var _hoisted_71 = ["onClick"];
var _hoisted_72 = { key: 4 };
var _hoisted_73 = ["disabled"];
var _hoisted_74 = ["disabled"];
var HistoryWorkspace_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "HistoryWorkspace",
	props: {
		api: Object,
		pluginId: String,
		taskId: String
	},
	emits: [
		"reopen",
		"changed",
		"inspect"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const client = createClient(props.api, props.pluginId);
		const feed = createTaskFeed(client);
		const { page: result, expanded, detail, detailError, loading, error } = feed;
		const header = __mf_45();
		const actionError = __mf_45("");
		const message = __mf_45("");
		const busy = __mf_45(false);
		const confirmBox = __mf_45();
		const prompt = __mf_45("");
		let pendingAction;
		function ask(text, action) {
			prompt.value = text;
			pendingAction = action;
			confirmBox.value.showModal();
		}
		const selected = __mf_45([]);
		const search = __mf_45("");
		const filter = __mf_45("all");
		const page = __mf_45(1);
		const pageSize = __mf_45(20);
		const changingPage = __mf_45(false);
		const labels = {
			queued: "排队中",
			running: "执行中",
			paused: "已暂停",
			interrupted: "已中断",
			completed: "已完成",
			cancelled: "已取消",
			partial: "待处理",
			resolved: "已处理"
		};
		const filters = {
			all: "全部",
			active: "进行中",
			pending: "待处理",
			completed: "已完成"
		};
		const visible = __mf_80(() => changingPage.value ? [] : result.value.items.map((j) => j.id === detail.value?.id ? detail.value : j));
		const basename = (path) => path.split("/").pop();
		const directory = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
		const onlyExceptions = __mf_45(false);
		const collapsed = __mf_45(/* @__PURE__ */ new Set());
		const scope = (j) => onlyExceptions.value ? j.items.filter((r) => r.exception) : j.items;
		const checked = __mf_80(() => new Set(selected.value));
		const chosen = __mf_80(() => detail.value ? scope(detail.value).filter((r) => checked.value.has(r.path)) : []);
		function filterExceptions(job) {
			if (expanded.value !== job.id) toggle(job);
			onlyExceptions.value = !onlyExceptions.value;
			collapsed.value.clear();
		}
		const opened = __mf_45(/* @__PURE__ */ new Set());
		const roots = __mf_80(() => historyTree(detail.value?.items || []));
		const rows = __mf_80(() => {
			function flatten(nodes) {
				return nodes.flatMap((node) => {
					if (onlyExceptions.value && !node.exceptions) return [];
					const open = onlyExceptions.value ? !collapsed.value.has(node.item.path) : opened.value.has(node.item.path);
					const count = node.branch.filter((r) => checked.value.has(r.path)).length;
					return [{
						node,
						r: node.item,
						open,
						count
					}, ...open ? flatten(node.children) : []];
				});
			}
			return flatten(roots.value);
		});
		function toggleFolder(path) {
			const set = onlyExceptions.value ? collapsed.value : opened.value;
			if (set.has(path)) set.delete(path);
			else set.add(path);
		}
		function toggle(job) {
			onlyExceptions.value = false;
			opened.value.clear();
			if (expanded.value === job.id) feed.close();
			else feed.open(job.id);
		}
		__mf_161(detail, (job, previous) => {
			if (!job) {
				selected.value = [];
				opened.value.clear();
				collapsed.value.clear();
				return;
			}
			if (!job.exceptions) onlyExceptions.value = false;
			if (!previous || previous.id !== job.id || active(previous) && !active(job)) selected.value = defaultSelection(job).map((r) => r.path);
			else {
				const paths = new Set(job.items.map((r) => r.path));
				selected.value = selected.value.filter((p) => paths.has(p));
			}
		});
		let timer, version = 0, navigation = 0, focus = props.taskId || "", disposed = false;
		async function refresh() {
			clearTimeout(timer);
			const id = ++version;
			await feed.load({
				page: page.value,
				page_size: pageSize.value,
				status: filter.value,
				q: search.value.trim(),
				focus
			});
			if (id !== version) return;
			if (!error.value) {
				changingPage.value = false;
				page.value = result.value.page;
				if (focus) {
					focus = "";
					await __mf_119();
					header.value?.parentElement.querySelector("[aria-expanded=true].heading")?.scrollIntoView({ block: "center" });
				}
			}
			if (id === version && !document.hidden && (result.value.polling || error.value)) timer = setTimeout(refresh, error.value ? 8e3 : 1800);
		}
		function goPage(number, status = filter.value, delay = 0) {
			clearTimeout(timer);
			++version;
			++navigation;
			changingPage.value = true;
			feed.cancel();
			focus = actionError.value = message.value = "";
			page.value = number;
			filter.value = status;
			if (delay) timer = setTimeout(refresh, delay);
			else {
				refresh();
				if (header.value?.getBoundingClientRect().top < 0) header.value.scrollIntoView({ block: "start" });
			}
		}
		__mf_161(search, () => goPage(1, filter.value, 260));
		function visibilityChanged() {
			clearTimeout(timer);
			if (!document.hidden) refresh();
		}
		__mf_126(() => {
			document.addEventListener("visibilitychange", visibilityChanged);
			refresh();
		});
		__mf_122(() => {
			disposed = true;
			document.removeEventListener("visibilitychange", visibilityChanged);
			clearTimeout(timer);
			++version;
			feed.cancel();
		});
		async function quickAction(card, retryRestore = false) {
			if (busy.value) return;
			const id = navigation;
			busy.value = true;
			actionError.value = "";
			try {
				const job = await feed.read(card.id, detail.value?.id === card.id ? detail.value : null);
				if (disposed || id !== navigation) return;
				if (job.revision !== card.revision || active(job) || job.stale_selection || !visible.value.some((j) => j.id === card.id && j.revision === card.revision)) {
					actionError.value = "任务记录已更新，请核对后再操作。";
					await refresh();
					return;
				}
				if (retryRestore) restore(job.items.filter((r) => r.state === "failed"));
				else reopen(defaultSelection(job), job);
			} catch (e) {
				actionError.value = errText(e);
			} finally {
				busy.value = false;
			}
		}
		async function send(body) {
			if (busy.value) return;
			busy.value = true;
			actionError.value = message.value = "";
			try {
				const response = await client.post(body.storage ? "cloud_task" : "task", body);
				if (disposed) return;
				if (response?.message) message.value = response.message;
				if (body.mode) {
					page.value = 1;
					filter.value = "all";
					search.value = "";
					feed.close();
					await __mf_119();
				}
				if (body.action === "forget") message.value = "已删除记录，磁盘文件未变动。";
				await refresh();
				emit("changed");
			} catch (e) {
				actionError.value = errText(e);
			} finally {
				busy.value = false;
			}
		}
		function control(j, action) {
			if (action === "dismiss") return ask("忽略这次过期选择的提醒？记录会标为已处理，网盘文件和原任务不受影响。", () => send({
				action,
				id: j.id,
				storage: j.storage
			}));
			if (action === "cancel") return ask("取消剩余任务？已完成的项目将保持当前名称。", () => send({
				action,
				id: j.id,
				storage: j.storage
			}));
			send({
				action,
				id: j.id,
				storage: j.storage
			});
		}
		function restore(items) {
			const records = items.filter((r) => r.id).map(({ id, operation_id }) => ({
				id,
				operation_id
			}));
			const cloud = items[0]?.storage;
			const payload = cloud ? cloudRecords(items.filter((r) => r.id)) : { records };
			if (records.length) ask("将 " + records.length + (cloud ? " 个 115 网盘项目" : " 项") + "恢复最初名称和附加视频原位置？同名目标将跳过。", () => send({
				mode: "restore",
				...payload
			}));
		}
		function forget(r) {
			ask("仅删除该记录，文件保持原样。之后无法再按最初名称识别或恢复，确定继续？", () => send({
				action: "forget",
				id: r.id,
				operation_id: r.operation_id
			}));
		}
		function reopen(items, job) {
			const includeSeasons = items.length === job?.items.length && items.some((r) => r.folder);
			if (items.length) emit("reopen", {
				items,
				includeSeasons
			});
		}
		function elapsed(j) {
			if (!j.finished) return "";
			const seconds = Math.max(0, Math.round((Date.parse(j.finished) - Date.parse(j.created)) / 1e3));
			return " · " + (seconds >= 60 ? Math.floor(seconds / 60) + " 分 " : "") + seconds % 60 + " 秒";
		}
		return (_ctx, _cache) => {
			const _component_v_icon = __mf_140("v-icon");
			return __mf_132(), __mf_83("section", _hoisted_1$1, [
				__mf_84("dialog", {
					ref_key: "confirmBox",
					ref: confirmBox,
					"aria-label": "确认操作"
				}, [__mf_84("p", null, __mf_61(prompt.value), 1), __mf_84("footer", null, [__mf_84("button", {
					autofocus: "",
					onClick: _cache[0] || (_cache[0] = ($event) => confirmBox.value.close())
				}, "返回"), __mf_84("button", {
					class: "primary",
					onClick: _cache[1] || (_cache[1] = ($event) => {
						confirmBox.value.close();
						__mf_55(pendingAction)();
					})
				}, "确认")])], 512),
				__mf_84("header", {
					ref_key: "header",
					ref: header
				}, [
					__mf_84("nav", null, [(__mf_132(), __mf_83(__mf_69, null, __mf_138(filters, (label, key) => {
						return __mf_84("button", {
							key,
							"aria-pressed": filter.value === key,
							onClick: ($event) => goPage(1, key)
						}, __mf_61(label) + " " + __mf_61(__mf_55(result).counts[key] ?? 0), 9, _hoisted_2$1);
					}), 64))]),
					__mf_168(__mf_84("input", {
						type: "search",
						"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => search.value = $event),
						placeholder: "搜索作品、原名或当前名称",
						"aria-label": "搜索记录"
					}, null, 512), [[__mf_21, search.value]]),
					__mf_84("button", { onClick: refresh }, "刷新")
				], 512),
				__mf_55(result).counts.all > 20 || search.value ? (__mf_132(), __mf_83("div", _hoisted_3$1, [
					__mf_84("small", null, "共 " + __mf_61(__mf_55(result).total) + " 条", 1),
					__mf_168(__mf_84("select", {
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => pageSize.value = $event),
						"aria-label": "每页任务数",
						onChange: _cache[4] || (_cache[4] = ($event) => goPage(1))
					}, [(__mf_132(), __mf_83(__mf_69, null, __mf_138([
						20,
						50,
						100
					], (n) => {
						return __mf_84("option", {
							key: n,
							value: n
						}, "每页 " + __mf_61(n) + " 条", 9, _hoisted_4$1);
					}), 64))], 544), [[
						__mf_20,
						pageSize.value,
						void 0,
						{ number: true }
					]]),
					__mf_55(result).pages > 1 ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [
						__mf_84("button", {
							disabled: page.value <= 1,
							onClick: _cache[5] || (_cache[5] = ($event) => goPage(page.value - 1)),
							"aria-label": "上一页"
						}, "‹", 8, _hoisted_5$1),
						__mf_84("select", {
							"aria-label": "跳转到任务页",
							value: page.value,
							onChange: _cache[6] || (_cache[6] = ($event) => goPage(Number($event.target.value)))
						}, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(__mf_55(result).pages, (n) => {
							return __mf_132(), __mf_83("option", {
								key: n,
								value: n
							}, __mf_61(n) + " / " + __mf_61(__mf_55(result).pages), 9, _hoisted_7);
						}), 128))], 40, _hoisted_6$1),
						__mf_84("button", {
							disabled: page.value >= __mf_55(result).pages,
							onClick: _cache[7] || (_cache[7] = ($event) => goPage(page.value + 1)),
							"aria-label": "下一页"
						}, "›", 8, _hoisted_8)
					], 64)) : __mf_82("", true)
				])) : __mf_82("", true),
				__mf_55(error) || actionError.value ? (__mf_132(), __mf_83("p", _hoisted_9, __mf_61(__mf_55(error) || actionError.value), 1)) : __mf_82("", true),
				message.value ? (__mf_132(), __mf_83("p", _hoisted_10, __mf_61(message.value), 1)) : __mf_82("", true),
				!visible.value.length && !__mf_55(error) ? (__mf_132(), __mf_83("p", _hoisted_11, __mf_61(__mf_55(loading) || changingPage.value ? "读取任务中…" : __mf_55(result).counts.all ? "没有匹配的任务" : "还没有改名任务"), 1)) : __mf_82("", true),
				(__mf_132(true), __mf_83(__mf_69, null, __mf_138(visible.value, (j) => {
					return __mf_132(), __mf_83("article", { key: j.id }, [
						__mf_84("div", _hoisted_12, [
							__mf_84("button", {
								class: "heading",
								"aria-expanded": __mf_55(expanded) === j.id,
								onClick: ($event) => toggle(j)
							}, [__mf_84("span", _hoisted_14, __mf_61(__mf_55(expanded) === j.id ? "▾" : "▸"), 1), __mf_84("span", _hoisted_15, [__mf_84("strong", null, __mf_61(j.mode === "restore" ? "恢复原名 · " : "") + __mf_61(j.title), 1), __mf_84("small", null, __mf_61(j.created.slice(0, 16).replace("T", " ")) + " · " + __mf_61(j.storage ? "115 网盘" : "本地") + " · " + __mf_61(j.total) + " 项" + __mf_61(elapsed(j)), 1)])], 8, _hoisted_13),
							__mf_84("span", { class: __mf_58(["status", {
								warning: j.pending || j.state === "interrupted",
								live: __mf_55(active)(j)
							}]) }, __mf_61(j.stale_selection && j.pending ? "目录已变化" : labels[j.state]), 3),
							__mf_55(active)(j) ? (__mf_132(), __mf_83("div", _hoisted_16, [["paused", "interrupted"].includes(j.state) ? (__mf_132(), __mf_83("button", {
								key: 0,
								disabled: busy.value,
								onClick: ($event) => control(j, "resume")
							}, "继续", 8, _hoisted_17)) : (__mf_132(), __mf_83("button", {
								key: 1,
								disabled: busy.value,
								onClick: ($event) => control(j, "pause")
							}, "暂停", 8, _hoisted_18)), __mf_84("button", {
								disabled: busy.value,
								onClick: ($event) => control(j, "cancel")
							}, "取消", 8, _hoisted_19)])) : j.stale_selection && j.pending ? (__mf_132(), __mf_83("div", _hoisted_20, [j.can_reconcile ? (__mf_132(), __mf_83("button", {
								key: 0,
								class: "primary",
								disabled: busy.value,
								onClick: ($event) => control(j, "reconcile")
							}, "核对目录", 8, _hoisted_21)) : __mf_82("", true), __mf_84("button", {
								disabled: busy.value,
								onClick: ($event) => control(j, "dismiss")
							}, "忽略提醒", 8, _hoisted_22)])) : j.storage && j.mode === "restore" && j.pending ? (__mf_132(), __mf_83("button", {
								key: 2,
								class: "primary",
								disabled: busy.value,
								onClick: ($event) => quickAction(j, true)
							}, "重试恢复", 8, _hoisted_23)) : !j.stale_selection && j.total ? (__mf_132(), __mf_83("button", {
								key: 3,
								class: "primary",
								disabled: busy.value,
								onClick: ($event) => quickAction(j)
							}, "重新命名", 8, _hoisted_24)) : __mf_82("", true),
							__mf_84("button", { onClick: ($event) => toggle(j) }, __mf_61(__mf_55(expanded) === j.id ? "收起" : "详情"), 9, _hoisted_25)
						]),
						j.stale_selection ? (__mf_132(), __mf_83("div", _hoisted_26, [!j.pending ? (__mf_132(), __mf_83("span", _hoisted_27, "已忽略过期选择，网盘未改动。")) : j.can_reconcile ? (__mf_132(), __mf_83("span", _hoisted_28, "旧目录已失效，本次未改名。核对 115 目录 ID 后可找回原任务记录。")) : (__mf_132(), __mf_83("span", _hoisted_29, "目录已变化，本批未改名。请刷新文件浏览后重新选择。"))])) : !__mf_55(active)(j) || j.done || j.progress?.probed ? (__mf_132(), __mf_83("div", _hoisted_30, [
							j.mode === "direct" && j.progress?.files && j.progress.stage !== "scan" ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("span", null, [__mf_90("规格确认 " + __mf_61(j.progress.probed) + " / " + __mf_61(j.progress.files), 1), j.progress.cached ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_90("（缓存 " + __mf_61(j.progress.cached) + "）", 1)], 64)) : __mf_82("", true)]), __mf_84("span", null, "识别通过 " + __mf_61(j.progress.recognized) + " / " + __mf_61(j.progress.files), 1)], 64)) : __mf_82("", true),
							!__mf_55(active)(j) || j.done ? (__mf_132(), __mf_83("span", _hoisted_31, "成功 " + __mf_61(j.success), 1)) : __mf_82("", true),
							j.extras ? (__mf_132(), __mf_83("span", _hoisted_32, "含附加内容 " + __mf_61(j.extras) + " 项", 1)) : __mf_82("", true),
							j.same ? (__mf_132(), __mf_83("span", _hoisted_33, "无需修改 " + __mf_61(j.same), 1)) : __mf_82("", true),
							j.failed ? (__mf_132(), __mf_83("span", {
								key: 4,
								class: __mf_58({ warning: j.pending })
							}, "失败 " + __mf_61(j.failed) + " · 待处理 " + __mf_61(j.pending), 3)) : __mf_82("", true),
							j.exceptions && !__mf_55(active)(j) ? (__mf_132(), __mf_83("button", {
								key: 5,
								class: "exceptions",
								"aria-pressed": __mf_55(expanded) === j.id && onlyExceptions.value,
								onClick: ($event) => filterExceptions(j)
							}, __mf_61(__mf_55(expanded) === j.id && onlyExceptions.value ? "显示全部" : "只看例外") + " · " + __mf_61(j.exceptions), 9, _hoisted_34)) : __mf_82("", true)
						])) : __mf_82("", true),
						__mf_55(active)(j) && (j.state !== "queued" || j.done || j.prepared) ? (__mf_132(), __mf_81(TaskProgress_default, {
							key: 2,
							job: j
						}, null, 8, ["job"])) : __mf_82("", true),
						j.message ? (__mf_132(), __mf_83("p", _hoisted_35, __mf_61(j.message), 1)) : __mf_82("", true),
						__mf_55(expanded) === j.id && !j.items ? (__mf_132(), __mf_83("div", _hoisted_36, [__mf_55(detailError) ? (__mf_132(), __mf_83(__mf_69, { key: 0 }, [__mf_84("span", _hoisted_37, __mf_61(__mf_55(detailError)), 1), __mf_84("button", { onClick: ($event) => __mf_55(feed).open(j.id) }, "重试", 8, _hoisted_38)], 64)) : (__mf_132(), __mf_83("small", _hoisted_39, "正在读取明细…"))])) : __mf_55(expanded) === j.id && j.stale_selection ? (__mf_132(), __mf_83("div", _hoisted_40, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(j.items, (r) => {
							return __mf_132(), __mf_83("div", {
								class: "tools",
								key: r.fileid
							}, [__mf_84("span", null, __mf_61(r.path), 1), __mf_84("button", { onClick: ($event) => emit("reopen", {
								storage: j.storage,
								directory: directory(r.path)
							}) }, "打开所在目录", 8, _hoisted_41)]);
						}), 128))])) : __mf_55(expanded) === j.id ? (__mf_132(), __mf_83("div", _hoisted_42, [!j.items.length ? (__mf_132(), __mf_83("p", _hoisted_43, "正在准备任务…")) : !__mf_55(active)(j) ? (__mf_132(), __mf_83("div", _hoisted_44, [
							__mf_84("label", null, [__mf_84("input", {
								type: "checkbox",
								indeterminate: chosen.value.length > 0 && chosen.value.length < scope(j).length,
								checked: chosen.value.length === scope(j).length,
								onChange: ($event) => selected.value = $event.target.checked ? scope(j).map((r) => r.path) : []
							}, null, 40, _hoisted_45), __mf_90(" " + __mf_61(onlyExceptions.value ? "全选例外" : "全选") + " " + __mf_61(scope(j).length) + " 项", 1)]),
							__mf_84("button", {
								disabled: !chosen.value.length,
								onClick: ($event) => reopen(chosen.value, j)
							}, "重新命名（" + __mf_61(chosen.value.length) + "）", 9, _hoisted_46),
							__mf_84("button", {
								disabled: busy.value || !chosen.value.some((r) => r.id),
								onClick: _cache[8] || (_cache[8] = ($event) => restore(chosen.value))
							}, "恢复原名或位置", 8, _hoisted_47)
						])) : __mf_82("", true), (__mf_132(true), __mf_83(__mf_69, null, __mf_138(rows.value, ({ node, r, open, count }) => {
							return __mf_132(), __mf_83("div", {
								class: __mf_58(["row", { branch: r.folder }]),
								key: r.path,
								style: __mf_60({ "--level": Math.min(node.depth, 5) })
							}, [
								!__mf_55(active)(j) && !(onlyExceptions.value && r.folder) ? (__mf_132(), __mf_83("input", {
									key: 0,
									type: "checkbox",
									checked: count === node.branch.length,
									indeterminate: count > 0 && count < node.branch.length,
									"aria-label": "选择 " + basename(r.path),
									onChange: ($event) => selected.value = __mf_55(selectBranch)(selected.value, node, $event.target.checked)
								}, null, 40, _hoisted_48)) : __mf_82("", true),
								__mf_84("button", {
									class: "entry",
									title: r.path,
									"aria-expanded": node.children.length ? open : void 0,
									disabled: !node.children.length && (__mf_55(active)(j) || r.storage && r.folder),
									onClick: ($event) => node.children.length ? toggleFolder(r.path) : emit("inspect", node.branch)
								}, [
									__mf_84("span", _hoisted_50, __mf_61(node.children.length ? open ? "▾" : "▸" : ""), 1),
									__mf_91(_component_v_icon, {
										icon: r.folder ? open ? "mdi-folder-open" : "mdi-folder" : "mdi-file-video-outline",
										color: r.folder ? "primary" : void 0,
										size: "20"
									}, null, 8, ["icon", "color"]),
									__mf_84("span", _hoisted_51, [
										r.diff ? (__mf_132(), __mf_83("strong", _hoisted_52, [(__mf_132(true), __mf_83(__mf_69, null, __mf_138(r.diff.parts, (part, i) => {
											return __mf_132(), __mf_83(__mf_69, { key: i }, [__mf_90(__mf_61(part.prefix), 1), part.changed ? (__mf_132(), __mf_83("mark", {
												key: 0,
												title: part.expected ? "本季常见规格为 " + part.expected : "本集新增"
											}, __mf_61(part.text), 9, _hoisted_53)) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [__mf_90(__mf_61(part.text), 1)], 64))], 64);
										}), 128))])) : (__mf_132(), __mf_83("strong", _hoisted_54, __mf_61(basename(r.path)), 1)),
										r.diff?.missing.length ? (__mf_132(), __mf_83("small", _hoisted_55, [__mf_84("mark", _hoisted_56, "缺少 " + __mf_61(r.diff.missing.join("、")), 1)])) : __mf_82("", true),
										r.extra ? (__mf_132(), __mf_83("small", _hoisted_57, "附加内容 · " + __mf_61(r.extra) + " · " + __mf_61(r.state === "ok" ? j.mode === "restore" ? "已恢复原位" : "已归类" : r.state === "same" ? "保留原位" : "未归类"), 1)) : __mf_82("", true),
										r.original && r.original !== basename(r.path) ? (__mf_132(), __mf_83("small", _hoisted_58, "最初　" + __mf_61(r.original), 1)) : __mf_82("", true),
										r.error ? (__mf_132(), __mf_83("span", _hoisted_59, __mf_61(r.error), 1)) : __mf_82("", true)
									])
								], 8, _hoisted_49),
								__mf_84("span", _hoisted_60, [
									r.folder && node.files ? (__mf_132(), __mf_83("span", _hoisted_61, __mf_61(node.files) + " 个视频", 1)) : __mf_82("", true),
									r.state === "same" ? (__mf_132(), __mf_83("span", _hoisted_62, "无需修改")) : __mf_82("", true),
									node.failed ? (__mf_132(), __mf_83("span", _hoisted_63, "失败 " + __mf_61(node.failed), 1)) : __mf_82("", true),
									r.folder && node.exceptions ? (__mf_132(), __mf_83("span", _hoisted_64, "规格例外 " + __mf_61(node.exceptions), 1)) : __mf_82("", true)
								]),
								!__mf_55(active)(j) && !(onlyExceptions.value && r.folder) ? (__mf_132(), __mf_83(__mf_69, { key: 1 }, [
									!r.storage || node.branch.some((x) => !x.folder) ? (__mf_132(), __mf_83("button", {
										key: 0,
										class: "link",
										onClick: ($event) => emit("inspect", node.branch)
									}, "预览", 8, _hoisted_65)) : __mf_82("", true),
									__mf_84("button", {
										class: "link retry",
										onClick: ($event) => reopen(node.branch, j)
									}, "重新命名", 8, _hoisted_66),
									__mf_84("details", null, [_cache[11] || (_cache[11] = __mf_84("summary", { "aria-label": "更多操作" }, "•••", -1)), __mf_84("div", _hoisted_67, [
										__mf_84("button", {
											class: "mobile",
											onClick: ($event) => reopen(node.branch, j)
										}, "重新命名", 8, _hoisted_68),
										__mf_84("button", { onClick: ($event) => emit("reopen", {
											storage: r.storage,
											directory: directory(r.path)
										}) }, "打开所在目录", 8, _hoisted_69),
										r.id ? (__mf_132(), __mf_83("button", {
											key: 0,
											onClick: ($event) => restore([r])
										}, __mf_61(r.extra ? "恢复原位" : "恢复原名"), 9, _hoisted_70)) : __mf_82("", true),
										r.id && !r.storage ? (__mf_132(), __mf_83("button", {
											key: 1,
											onClick: ($event) => forget(r)
										}, "删除记录", 8, _hoisted_71)) : __mf_82("", true)
									])])
								], 64)) : __mf_82("", true)
							], 6);
						}), 128))])) : __mf_82("", true)
					]);
				}), 128)),
				__mf_55(result).pages > 1 ? (__mf_132(), __mf_83("footer", _hoisted_72, [
					__mf_84("button", {
						disabled: page.value <= 1,
						onClick: _cache[9] || (_cache[9] = ($event) => goPage(page.value - 1))
					}, "上一页", 8, _hoisted_73),
					__mf_90(__mf_61(page.value) + " / " + __mf_61(__mf_55(result).pages), 1),
					__mf_84("button", {
						disabled: page.value >= __mf_55(result).pages,
						onClick: _cache[10] || (_cache[10] = ($event) => goPage(page.value + 1))
					}, "下一页", 8, _hoisted_74)
				])) : __mf_82("", true)
			]);
		};
	}
}, [["__scopeId", "data-v-a8a151ec"]]);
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
		const taskId = new URLSearchParams(location.hash.split("?")[1] || location.search).get("task");
		const tab = __mf_45(taskId ? "history" : "rename");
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
				renameRef.value?.openRecord?.(payload);
			});
		}
		function refreshRename() {
			renameRef.value?.refresh?.();
		}
		return (_ctx, _cache) => {
			const _component_v_icon = __mf_140("v-icon");
			return __mf_132(), __mf_83("div", { class: __mf_58(["vn-shell", "vn-view-" + __props.view]) }, [!hasApi.value ? (__mf_132(), __mf_83("div", _hoisted_1, " 宿主 API 不可用。请从 MoviePilot 的插件页面打开「视频规范命名」。 ")) : (__mf_132(), __mf_83(__mf_69, { key: 1 }, [
				__mf_84("header", _hoisted_2, [_cache[4] || (_cache[4] = __mf_84("h2", { class: "vn-page-title" }, "视频规范命名", -1)), __mf_84("div", _hoisted_3, [__mf_84("div", _hoisted_4, [__mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "rename" }]),
					role: "tab",
					"aria-selected": tab.value === "rename",
					onClick: _cache[0] || (_cache[0] = ($event) => selectTab("rename"))
				}, "文件浏览", 10, _hoisted_5), __mf_84("button", {
					type: "button",
					class: __mf_58(["vn-tab", { "is-active": tab.value === "history" }]),
					role: "tab",
					"aria-selected": tab.value === "history",
					onClick: _cache[1] || (_cache[1] = ($event) => selectTab("history"))
				}, "任务记录", 10, _hoisted_6)]), tab.value === "rename" ? (__mf_132(), __mf_83("button", {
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
					onChanged,
					onHistory: _cache[2] || (_cache[2] = ($event) => selectTab("history"))
				}, null, 8, ["api", "plugin-id"]), [[__mf_22, tab.value === "rename"]]),
				tab.value === "history" ? (__mf_132(), __mf_81(HistoryWorkspace_default, {
					key: 0,
					api: props.api,
					"plugin-id": props.pluginId,
					"task-id": __mf_55(taskId),
					onChanged: onHistoryChanged,
					onReopen: onHistoryReopen,
					onInspect: _cache[3] || (_cache[3] = ($event) => renameRef.value.inspectRecords($event))
				}, null, 8, [
					"api",
					"plugin-id",
					"task-id"
				])) : __mf_82("", true)
			], 64))], 2);
		};
	}
}, [["__scopeId", "data-v-14f240f4"]]);
export { VideoNormalizerPanel_default as t };
