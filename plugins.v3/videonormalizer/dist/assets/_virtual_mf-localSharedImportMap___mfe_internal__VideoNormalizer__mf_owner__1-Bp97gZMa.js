const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify_mf_1_styles__prebuild__-B_GqXYSF.css"])))=>i.map(i=>d[i]);
import "./dist-C_Si945e.js";
import { t as __vitePreload } from "./vite-preload-helper-DCCMlpyX.js";
// \0virtual:mf-localSharedImportMap:__mfe_internal__VideoNormalizer__mf_owner__1
var __mfNormalizeRuntimeShare = (mod) => {
	let current = mod;
	for (let i = 0; i < 5; i++) {
		const defaultExport = current?.default;
		if (!defaultExport || typeof defaultExport !== "object" || Object.keys(defaultExport).length === 0) break;
		const proto = Object.getPrototypeOf(defaultExport);
		if (proto !== null && proto !== Object.prototype) break;
		const namedValues = Object.keys(current).filter((key) => key !== "default").map((key) => current[key]);
		if (namedValues.length > 0 && namedValues.some((value) => value !== void 0)) break;
		current = defaultExport;
	}
	return current;
};
var importMap = {
	"vue": async () => {
		return await __vitePreload(() => import("./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vue__prebuild__-QnGwVqHH.js"), []);
	},
	"vuetify/styles": async () => {
		return await __vitePreload(() => import("./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify_mf_1_styles__prebuild__-D-pmmMtD.js"), __vite__mapDeps([0]));
	},
	"vuetify": async () => {
		return await __vitePreload(() => import("./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vuetify__prebuild__-D6x1UkmJ.js"), []);
	}
};
var usedShared = {
	"vue": {
		name: "vue",
		version: "3.5.48",
		scope: ["default"],
		loaded: false,
		materialize: true,
		eager: false,
		from: "VideoNormalizer",
		canLiveRebind: true,
		get() {
			const share = usedShared["vue"];
			if (share.lib) return share.lib;
			if (share.loading) return share.loading;
			share.loading = (async () => {
				try {
					const { "vue": pkgDynamicImport } = importMap;
					const exportModule = __mfNormalizeRuntimeShare({ ...await pkgDynamicImport() });
					if (exportModule.__esModule !== true) Object.defineProperty(exportModule, "__esModule", {
						value: true,
						enumerable: false
					});
					share.lib = function() {
						return exportModule;
					};
					share.loaded = true;
					return share.lib;
				} finally {
					share.loading = void 0;
				}
			})();
			return share.loading;
		},
		shareConfig: {
			singleton: true,
			requiredVersion: false,
			strictVersion: false,
			eager: false
		}
	},
	"vuetify/styles": {
		name: "vuetify/styles",
		version: "3.7.3",
		scope: ["default"],
		loaded: false,
		materialize: false,
		eager: false,
		from: "VideoNormalizer",
		canLiveRebind: true,
		get() {
			const share = usedShared["vuetify/styles"];
			if (share.lib) return share.lib;
			if (share.loading) return share.loading;
			share.loading = (async () => {
				try {
					const { "vuetify/styles": pkgDynamicImport } = importMap;
					const exportModule = __mfNormalizeRuntimeShare({ ...await pkgDynamicImport() });
					if (exportModule.__esModule !== true) Object.defineProperty(exportModule, "__esModule", {
						value: true,
						enumerable: false
					});
					share.lib = function() {
						return exportModule;
					};
					share.loaded = true;
					return share.lib;
				} finally {
					share.loading = void 0;
				}
			})();
			return share.loading;
		},
		shareConfig: {
			singleton: true,
			requiredVersion: false,
			strictVersion: false,
			eager: false
		}
	},
	"vuetify": {
		name: "vuetify",
		version: "3.7.3",
		scope: ["default"],
		loaded: false,
		materialize: false,
		eager: false,
		from: "VideoNormalizer",
		canLiveRebind: true,
		get() {
			const share = usedShared["vuetify"];
			if (share.lib) return share.lib;
			if (share.loading) return share.loading;
			share.loading = (async () => {
				try {
					const { "vuetify": pkgDynamicImport } = importMap;
					const exportModule = __mfNormalizeRuntimeShare({ ...await pkgDynamicImport() });
					if (exportModule.__esModule !== true) Object.defineProperty(exportModule, "__esModule", {
						value: true,
						enumerable: false
					});
					share.lib = function() {
						return exportModule;
					};
					share.loaded = true;
					return share.lib;
				} finally {
					share.loading = void 0;
				}
			})();
			return share.loading;
		},
		shareConfig: {
			singleton: true,
			requiredVersion: false,
			strictVersion: false,
			eager: false
		}
	}
};
var usedRemotes = [];
var shareBatches = [
	["vue"],
	["vuetify/styles"],
	["vuetify"]
];
export { shareBatches, usedRemotes, usedShared };
