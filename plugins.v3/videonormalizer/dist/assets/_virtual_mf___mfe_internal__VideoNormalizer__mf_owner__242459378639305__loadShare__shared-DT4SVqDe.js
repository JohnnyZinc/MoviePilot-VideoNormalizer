import { t as __vitePreload } from "./vite-preload-helper-DCCMlpyX.js";
// \0virtual:mf:__mfe_internal__VideoNormalizer__mf_owner__242459378639305__mf_v__loadShareHelpers__mf_v__.js
var __mfReadSharedCache = (cache, descriptor) => {
	const value = cache[descriptor.canonical];
	if (value !== void 0) return value;
	const aliases = descriptor.aliases || [];
	for (const alias of aliases) {
		if (!Object.prototype.hasOwnProperty.call(cache, alias)) continue;
		const aliasValue = cache[alias];
		if (aliasValue !== void 0) {
			cache[descriptor.canonical] = aliasValue;
			return aliasValue;
		}
	}
};
var __mfSharedCacheListenersKey = Symbol.for("module-federation.shared-cache-listeners");
var __mfGetSharedCacheListeners = (cache) => {
	let listeners = cache[__mfSharedCacheListenersKey];
	if (listeners === void 0) {
		listeners = Object.create(null);
		Object.defineProperty(cache, __mfSharedCacheListenersKey, {
			value: listeners,
			enumerable: false,
			configurable: false,
			writable: false
		});
	}
	return listeners;
};
var __mfSubscribeSharedCache = (cache, descriptor, listener) => {
	const listeners = __mfGetSharedCacheListeners(cache);
	(listeners[descriptor.canonical] ||= /* @__PURE__ */ new Set()).add(listener);
};
var __mfSharedCacheOwnersKey = Symbol.for("module-federation.shared-cache-owners");
var __mfGetSharedCacheOwners = (cache) => {
	let owners = cache[__mfSharedCacheOwnersKey];
	if (owners === void 0) {
		owners = Object.create(null);
		Object.defineProperty(cache, __mfSharedCacheOwnersKey, {
			value: owners,
			enumerable: false,
			configurable: false,
			writable: false
		});
	}
	return owners;
};
var __mfGetSharedModuleIdentity = (value) => {
	const candidates = [value, value?.default];
	for (const candidate of candidates) {
		if (!candidate || typeof candidate !== "object") continue;
		for (const key of [
			"__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
			"__TEST_INTERNALS",
			"__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED"
		]) {
			const internals = candidate[key];
			if (internals && typeof internals === "object") return { internals };
		}
		if (typeof candidate.useState === "function") return { hook: candidate.useState };
	}
};
var __mfIsSameSharedModule = (current, next) => {
	if (current === next) return true;
	const currentIdentity = __mfGetSharedModuleIdentity(current);
	const nextIdentity = __mfGetSharedModuleIdentity(next);
	if (!currentIdentity || !nextIdentity) return false;
	const currentInternals = currentIdentity.internals;
	const nextInternals = nextIdentity.internals;
	if (currentInternals !== void 0 || nextInternals !== void 0) return currentInternals !== void 0 && currentInternals === nextInternals;
	return typeof currentIdentity.hook === "function" && currentIdentity.hook === nextIdentity.hook;
};
var __mfWriteSharedCache = (cache, descriptor, value, owner) => {
	const current = __mfReadSharedCache(cache, descriptor);
	if (current !== void 0 && __mfIsSameSharedModule(current, value)) return value;
	cache[descriptor.canonical] = value;
	const aliases = descriptor.aliases || [];
	for (const alias of aliases) Object.defineProperty(cache, alias, {
		value,
		enumerable: true,
		configurable: true,
		writable: true
	});
	const owners = cache[__mfSharedCacheOwnersKey];
	if (owner === void 0) {
		if (owners) delete owners[descriptor.canonical];
	} else __mfGetSharedCacheOwners(cache)[descriptor.canonical] = owner;
	const listeners = cache[__mfSharedCacheListenersKey]?.[descriptor.canonical];
	if (listeners) for (const listener of listeners) listener(value);
	return value;
};
// \0virtual:mf:__mfe_internal__VideoNormalizer__mf_owner__242459378639305__loadShare__vue__loadShare__.js
var __mfPromiseGlobalKey = "__mf_init__virtual:mf:__mfe_internal__VideoNormalizer__mf_owner__242459378639305__mf_v__runtimeInit__mf_v__.js__";
var __mfPromiseState = globalThis[__mfPromiseGlobalKey];
if (!__mfPromiseState) {
	let initResolve, initReject;
	const initPromise = new Promise((re, rj) => {
		initResolve = re;
		initReject = rj;
	});
	__mfPromiseState = globalThis[__mfPromiseGlobalKey] = {
		initPromise,
		initResolve,
		initReject
	};
}
var initPromise = __mfPromiseState.initPromise;
var __mfCacheGlobalKey = "__mf_module_cache__";
globalThis[__mfCacheGlobalKey] ||= {
	share: {},
	remote: {}
};
globalThis[__mfCacheGlobalKey].share ||= {};
globalThis[__mfCacheGlobalKey].remote ||= {};
var __mfModuleCache = globalThis[__mfCacheGlobalKey];
var __mfTrackPendingShareLoad = (promise) => {
	const pendingShareLoads = __mfModuleCache.pendingShareLoads ||= [];
	pendingShareLoads.push(promise);
	const cleanup = () => {
		const index = pendingShareLoads.indexOf(promise);
		if (index !== -1) pendingShareLoads.splice(index, 1);
	};
	promise.then(cleanup, cleanup);
	return promise;
};
for (const __mfShareKey of Object.keys(__mfModuleCache.share)) if (__mfShareKey.startsWith("default:")) {
	const __mfLegacyShareKey = __mfShareKey.slice(8);
	if (__mfModuleCache.share[__mfLegacyShareKey] === void 0) __mfModuleCache.share[__mfLegacyShareKey] = __mfModuleCache.share[__mfShareKey];
} else if (!__mfShareKey.includes(":")) {
	const __mfDefaultShareKey = "default:" + __mfShareKey;
	if (__mfModuleCache.share[__mfDefaultShareKey] === void 0) __mfModuleCache.share[__mfDefaultShareKey] = __mfModuleCache.share[__mfShareKey];
}
var __mfNormalizeShareModule = (mod) => {
	const normalized = (() => {
		let current = mod;
		for (let i = 0; i < 5; i++) {
			const defaultExport = current?.default;
			if (!defaultExport || typeof defaultExport !== "object") break;
			const namedValues = Object.keys(current).filter((key) => key !== "default").map((key) => current[key]);
			if (namedValues.length > 0 && namedValues.some((value) => value !== void 0)) break;
			current = defaultExport;
		}
		return current;
	})();
	return normalized && Object.getPrototypeOf(normalized) === null ? Object.assign({}, normalized) : normalized;
};
var __mf_4;
var __mf_17;
var __mf_20;
var __mf_21;
var __mf_22;
var __mf_23;
var __mf_24;
var __mf_31;
var __mf_37;
var __mf_40;
var __mf_43;
var __mf_45;
var __mf_48;
var __mf_50;
var __mf_52;
var __mf_55;
var __mf_58;
var __mf_60;
var __mf_61;
var __mf_69;
var __mf_73;
var __mf_80;
var __mf_81;
var __mf_82;
var __mf_83;
var __mf_84;
var __mf_89;
var __mf_90;
var __mf_91;
var __mf_93;
var __mf_101;
var __mf_104;
var __mf_112;
var __mf_118;
var __mf_119;
var __mf_122;
var __mf_126;
var __mf_132;
var __mf_134;
var __mf_138;
var __mf_139;
var __mf_140;
var __mf_160;
var __mf_161;
var __mf_162;
var __mf_166;
var __mf_168;
var __mfApplyLazyShareExports = (mod) => {
	exportModule = mod;
	mod["compile"];
	mod["Transition"];
	mod["TransitionGroup"];
	mod["VueElement"];
	__mf_4 = mod["createApp"];
	mod["createSSRApp"];
	mod["defineCustomElement"];
	mod["defineSSRCustomElement"];
	mod["hydrate"];
	mod["initDirectivesForSSR"];
	mod["nodeOps"];
	mod["patchProp"];
	mod["render"];
	mod["useCssModule"];
	mod["useCssVars"];
	mod["useHost"];
	mod["useShadowRoot"];
	__mf_17 = mod["vModelCheckbox"];
	mod["vModelDynamic"];
	mod["vModelRadio"];
	__mf_20 = mod["vModelSelect"];
	__mf_21 = mod["vModelText"];
	__mf_22 = mod["vShow"];
	__mf_23 = mod["withKeys"];
	__mf_24 = mod["withModifiers"];
	mod["EffectScope"];
	mod["ReactiveEffect"];
	mod["TrackOpTypes"];
	mod["TriggerOpTypes"];
	mod["customRef"];
	mod["effect"];
	__mf_31 = mod["effectScope"];
	mod["getCurrentScope"];
	mod["getCurrentWatcher"];
	mod["isProxy"];
	mod["isReactive"];
	mod["isReadonly"];
	__mf_37 = mod["isRef"];
	mod["isShallow"];
	mod["markRaw"];
	__mf_40 = mod["onScopeDispose"];
	mod["onWatcherCleanup"];
	mod["proxyRefs"];
	__mf_43 = mod["reactive"];
	mod["readonly"];
	__mf_45 = mod["ref"];
	mod["shallowReactive"];
	mod["shallowReadonly"];
	__mf_48 = mod["shallowRef"];
	mod["stop"];
	__mf_50 = mod["toRaw"];
	mod["toRef"];
	__mf_52 = mod["toRefs"];
	mod["toValue"];
	mod["triggerRef"];
	__mf_55 = mod["unref"];
	mod["camelize"];
	mod["capitalize"];
	__mf_58 = mod["normalizeClass"];
	mod["normalizeProps"];
	__mf_60 = mod["normalizeStyle"];
	__mf_61 = mod["toDisplayString"];
	mod["toHandlerKey"];
	mod["BaseTransition"];
	mod["BaseTransitionPropsValidators"];
	mod["Comment"];
	mod["DeprecationTypes"];
	mod["ErrorCodes"];
	mod["ErrorTypeStrings"];
	__mf_69 = mod["Fragment"];
	mod["KeepAlive"];
	mod["Static"];
	mod["Suspense"];
	__mf_73 = mod["Teleport"];
	mod["Text"];
	mod["assertNumber"];
	mod["callWithAsyncErrorHandling"];
	mod["callWithErrorHandling"];
	mod["cloneVNode"];
	mod["compatUtils"];
	__mf_80 = mod["computed"];
	__mf_81 = mod["createBlock"];
	__mf_82 = mod["createCommentVNode"];
	__mf_83 = mod["createElementBlock"];
	__mf_84 = mod["createElementVNode"];
	mod["createHydrationRenderer"];
	mod["createPropsRestProxy"];
	mod["createRenderer"];
	mod["createSlots"];
	__mf_89 = mod["createStaticVNode"];
	__mf_90 = mod["createTextVNode"];
	__mf_91 = mod["createVNode"];
	mod["defineAsyncComponent"];
	__mf_93 = mod["defineComponent"];
	mod["defineEmits"];
	mod["defineExpose"];
	mod["defineModel"];
	mod["defineOptions"];
	mod["defineProps"];
	mod["defineSlots"];
	mod["devtools"];
	__mf_101 = mod["getCurrentInstance"];
	mod["getTransitionRawChildren"];
	mod["guardReactiveProps"];
	__mf_104 = mod["h"];
	mod["handleError"];
	mod["hasInjectionContext"];
	mod["hydrateOnIdle"];
	mod["hydrateOnInteraction"];
	mod["hydrateOnMediaQuery"];
	mod["hydrateOnVisible"];
	mod["initCustomFormatter"];
	__mf_112 = mod["inject"];
	mod["isMemoSame"];
	mod["isRuntimeOnly"];
	mod["isVNode"];
	mod["mergeDefaults"];
	mod["mergeModels"];
	__mf_118 = mod["mergeProps"];
	__mf_119 = mod["nextTick"];
	mod["onActivated"];
	mod["onBeforeMount"];
	__mf_122 = mod["onBeforeUnmount"];
	mod["onBeforeUpdate"];
	mod["onDeactivated"];
	mod["onErrorCaptured"];
	__mf_126 = mod["onMounted"];
	mod["onRenderTracked"];
	mod["onRenderTriggered"];
	mod["onServerPrefetch"];
	mod["onUnmounted"];
	mod["onUpdated"];
	__mf_132 = mod["openBlock"];
	mod["popScopeId"];
	__mf_134 = mod["provide"];
	mod["pushScopeId"];
	mod["queuePostFlushCb"];
	mod["registerRuntimeCompiler"];
	__mf_138 = mod["renderList"];
	__mf_139 = mod["renderSlot"];
	__mf_140 = mod["resolveComponent"];
	mod["resolveDirective"];
	mod["resolveDynamicComponent"];
	mod["resolveFilter"];
	mod["resolveTransitionHooks"];
	mod["setBlockTracking"];
	mod["setDevtoolsHook"];
	mod["setTransitionHooks"];
	mod["ssrContextKey"];
	mod["ssrUtils"];
	mod["toHandlers"];
	mod["transformVNodeArgs"];
	mod["useAttrs"];
	mod["useId"];
	mod["useModel"];
	mod["useSSRContext"];
	mod["useSlots"];
	mod["useTemplateRef"];
	mod["useTransitionState"];
	mod["version"];
	__mf_160 = mod["warn"];
	__mf_161 = mod["watch"];
	__mf_162 = mod["watchEffect"];
	mod["watchPostEffect"];
	mod["watchSyncEffect"];
	mod["withAsyncContext"];
	__mf_166 = mod["withCtx"];
	mod["withDefaults"];
	__mf_168 = mod["withDirectives"];
	mod["withMemo"];
	mod["withScopeId"];
	mod.default;
};
__mfSubscribeSharedCache(__mfModuleCache.share, {
	"canonical": "default:vue",
	"aliases": ["vue"]
}, __mfApplyLazyShareExports);
var exportModule = __mfReadSharedCache(__mfModuleCache.share, {
	"canonical": "default:vue",
	"aliases": ["vue"]
});
if (exportModule === void 0) __mfTrackPendingShareLoad(initPromise.then(() => {
	exportModule = __mfReadSharedCache(__mfModuleCache.share, {
		"canonical": "default:vue",
		"aliases": ["vue"]
	});
	if (exportModule !== void 0) {
		__mfApplyLazyShareExports(exportModule);
		return;
	}
	return __vitePreload(() => import("./_virtual_mf___mfe_internal__VideoNormalizer__mf_owner__242459378639305__prebuild__vue__prebuild__-QnGwVqHH.js").then((mod) => {
		exportModule = __mfNormalizeShareModule(mod);
		__mfWriteSharedCache(__mfModuleCache.share, {
			"canonical": "default:vue",
			"aliases": ["vue"]
		}, exportModule, "VideoNormalizer");
	}), []);
}));
else __mfApplyLazyShareExports(exportModule);
export { __mf_48 as A, __mf_81 as B, __mf_24 as C, __mf_40 as D, __mf_4 as E, __mf_60 as F, __mf_90 as G, __mf_83 as H, __mf_61 as I, __mf_91 as K, __mf_69 as L, __mf_52 as M, __mf_55 as N, __mf_43 as O, __mf_58 as P, __mf_73 as R, __mf_23 as S, __mf_37 as T, __mf_84 as U, __mf_82 as V, __mf_89 as W, __mf_168 as _, __mf_119 as a, __mf_21 as b, __mf_132 as c, __mf_139 as d, __mf_140 as f, __mf_166 as g, __mf_162 as h, __mf_118 as i, __mf_50 as j, __mf_45 as k, __mf_134 as l, __mf_161 as m, __mf_104 as n, __mf_122 as o, __mf_160 as p, __mf_93 as q, __mf_112 as r, __mf_126 as s, __mf_101 as t, __mf_138 as u, __mf_17 as v, __mf_31 as w, __mf_22 as x, __mf_20 as y, __mf_80 as z };
