var _excluded = ["to", "context", "onClick", "className", "children"];
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function _objectWithoutProperties(e, t) { if (null == e) return {}; var o, r, i = _objectWithoutPropertiesLoose(e, t); if (Object.getOwnPropertySymbols) { var s = Object.getOwnPropertySymbols(e); for (r = 0; r < s.length; r++) o = s[r], t.includes(o) || {}.propertyIsEnumerable.call(e, o) && (i[o] = e[o]); } return i; }
function _objectWithoutPropertiesLoose(r, e) { if (null == r) return {}; var t = {}; for (var n in r) if ({}.hasOwnProperty.call(r, n)) { if (e.includes(n)) continue; t[n] = r[n]; } return t; }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
function asyncGeneratorStep(n, t, e, r, o, a, c) { try { var i = n[a](c), u = i.value; } catch (n) { return void e(n); } i.done ? t(u) : Promise.resolve(u).then(r, o); }
function _asyncToGenerator(n) { return function () { var t = this, e = arguments; return new Promise(function (r, o) { var a = n.apply(t, e); function _next(n) { asyncGeneratorStep(a, r, o, _next, _throw, "next", n); } function _throw(n) { asyncGeneratorStep(a, r, o, _next, _throw, "throw", n); } _next(void 0); }); }; }
var triggerHaptic = function () {
  var _ref = _asyncToGenerator(function* () {
    var style = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 'Medium';
    try {
      var _window$Capacitor;
      var stored = localStorage.getItem('dbd_settings_v1');
      if (stored) {
        var s = JSON.parse(stored);
        if (s.hapticEnabled === false) return;
      }
      if ((_window$Capacitor = window.Capacitor) !== null && _window$Capacitor !== void 0 && (_window$Capacitor = _window$Capacitor.Plugins) !== null && _window$Capacitor !== void 0 && _window$Capacitor.Haptics) {
        yield window.Capacitor.Plugins.Haptics.impact({
          style
        });
      }
    } catch (e) {}
  });
  return function triggerHaptic() {
    return _ref.apply(this, arguments);
  };
}();
var ROUTE_CONTEXT_KEYS = ['id', 'search', 'mode', 'tab', 'targetId', 'targetType', 'cosmeticId', 'scroll'];
var pickRouteContext = raw => {
  var context = {};
  ROUTE_CONTEXT_KEYS.forEach(key => {
    if (raw && raw[key]) context[key] = String(raw[key]);
  });
  return context;
};
var buildRouteUrl = function buildRouteUrl(view) {
  var context = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
  var params = new URLSearchParams();
  if (view && view !== 'home') params.set('view', view);
  Object.entries(pickRouteContext(context)).forEach(_ref2 => {
    var [key, value] = _ref2;
    return params.set(key, value);
  });
  var query = params.toString();
  return (window.location.pathname || '/') + (query ? "?".concat(query) : '');
};
var readLaunchContext = () => {
  try {
    var params = new URLSearchParams(window.location.search || '');
    var hasRoute = ['view', 'search', 'mode', 'tab', 'targetId', 'targetType', 'profileId', 'cosmeticId'].some(key => params.has(key));
    var view = params.get('view') || 'home';
    var context = pickRouteContext(Object.fromEntries(params));
    return {
      view,
      context,
      profileId: params.get('profileId') || '',
      cosmeticId: params.get('cosmeticId') || '',
      hasRoute
    };
  } catch (error) {
    return {
      view: 'home',
      context: {},
      profileId: '',
      cosmeticId: '',
      hasRoute: false
    };
  }
};
var ROUTE_SCROLL_KEY = 'wiki_route_scroll';
var useWikiRouter = _ref3 => {
  var {
    initialView,
    initialContext,
    keepAddress,
    mainRef,
    onRouteChange
  } = _ref3;
  var newKey = () => "".concat(Date.now().toString(36)).concat(Math.random().toString(36).slice(2, 8));
  var [route, setRoute] = useState(() => {
    var _window$history$state;
    var saved = (_window$history$state = window.history.state) === null || _window$history$state === void 0 ? void 0 : _window$history$state.wikiRoute;
    return {
      key: (saved === null || saved === void 0 ? void 0 : saved.key) || newKey(),
      index: (saved === null || saved === void 0 ? void 0 : saved.index) || 0,
      view: initialView || 'home',
      context: pickRouteContext(initialContext),
      restored: Boolean(saved)
    };
  });
  var routeRef = useRef(route);
  var searchTimer = useRef(null);
  var unsavedContexts = useRef({});
  var onRouteChangeRef = useRef(onRouteChange);
  onRouteChangeRef.current = onRouteChange;
  var scrollPositions = useRef(null);
  if (!scrollPositions.current) {
    try {
      scrollPositions.current = JSON.parse(sessionStorage.getItem(ROUTE_SCROLL_KEY)) || {};
    } catch (e) {
      scrollPositions.current = {};
    }
  }
  var getScroller = () => {
    var _mainRef$current;
    return ((_mainRef$current = mainRef.current) === null || _mainRef$current === void 0 ? void 0 : _mainRef$current.querySelector('.overflow-y-auto')) || null;
  };
  var rememberScroll = () => {
    var scroller = getScroller();
    if (scroller) scrollPositions.current[routeRef.current.key] = Math.round(scroller.scrollTop);
  };
  var writeHistory = function writeHistory(method, entry) {
    var url = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : buildRouteUrl(entry.view, entry.context);
    try {
      window.history[method]({
        wikiRoute: {
          key: entry.key,
          index: entry.index
        }
      }, '', url);
    } catch (e) {}
  };
  var flushSearch = () => {
    if (!searchTimer.current) return;
    window.clearTimeout(searchTimer.current);
    searchTimer.current = null;
    writeHistory('replaceState', routeRef.current);
  };
  var showRoute = next => {
    var _onRouteChangeRef$cur;
    routeRef.current = next;
    setRoute(next);
    (_onRouteChangeRef$cur = onRouteChangeRef.current) === null || _onRouteChangeRef$cur === void 0 || _onRouteChangeRef$cur.call(onRouteChangeRef, next);
  };
  var navigate = function navigate(view) {
    var context = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
    var {
      replace = false
    } = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : {};
    flushSearch();
    var current = routeRef.current;
    var nextContext = pickRouteContext(context);
    var sameAddress = buildRouteUrl(view, nextContext) === buildRouteUrl(current.view, current.context);
    if (sameAddress) {
      var _onRouteChangeRef$cur2;
      (_onRouteChangeRef$cur2 = onRouteChangeRef.current) === null || _onRouteChangeRef$cur2 === void 0 || _onRouteChangeRef$cur2.call(onRouteChangeRef, current);
      return;
    }
    rememberScroll();
    var next = {
      key: newKey(),
      index: replace ? current.index : current.index + 1,
      view,
      context: nextContext,
      restored: false
    };
    writeHistory(replace ? 'replaceState' : 'pushState', next);
    showRoute(next);
  };
  var syncSearch = value => {
    var current = routeRef.current;
    var search = value || '';
    if ((current.context.search || '') === search) return;
    routeRef.current = _objectSpread(_objectSpread({}, current), {}, {
      context: pickRouteContext(_objectSpread(_objectSpread({}, current.context), {}, {
        search
      }))
    });
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(flushSearch, 250);
  };
  useEffect(() => {
    var entry = routeRef.current;
    writeHistory('replaceState', entry, keepAddress ? window.location.href : undefined);
    var onPopState = event => {
      var _event$state;
      if (searchTimer.current) {
        unsavedContexts.current[routeRef.current.key] = routeRef.current.context;
        window.clearTimeout(searchTimer.current);
        searchTimer.current = null;
      }
      rememberScroll();
      var saved = (_event$state = event.state) === null || _event$state === void 0 ? void 0 : _event$state.wikiRoute;
      var {
        view,
        context
      } = readLaunchContext();
      var key = (saved === null || saved === void 0 ? void 0 : saved.key) || newKey();
      var unsaved = unsavedContexts.current[key];
      delete unsavedContexts.current[key];
      var next = {
        key,
        index: (saved === null || saved === void 0 ? void 0 : saved.index) || 0,
        view,
        context: unsaved || context,
        restored: true
      };
      if (unsaved) writeHistory('replaceState', next);else if (!saved) writeHistory('replaceState', next, window.location.href);
      showRoute(next);
    };
    var onPageHide = () => {
      flushSearch();
      rememberScroll();
      try {
        var recent = Object.entries(scrollPositions.current).slice(-100);
        sessionStorage.setItem(ROUTE_SCROLL_KEY, JSON.stringify(Object.fromEntries(recent)));
      } catch (e) {}
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pagehide', onPageHide);
      window.clearTimeout(searchTimer.current);
    };
  }, []);
  useEffect(() => {
    var top = route.restored ? scrollPositions.current[route.key] : 0;
    if (!top || route.context.targetId || route.context.cosmeticId) return undefined;
    var deadline = Date.now() + 1500;
    var frame = 0;
    var stop = () => window.cancelAnimationFrame(frame);
    var step = () => {
      var _mainRef$current2;
      var scroller = getScroller();
      if (scroller) scroller.scrollTop = top;
      if ((_mainRef$current2 = mainRef.current) !== null && _mainRef$current2 !== void 0 && _mainRef$current2.querySelector('[data-lazy-state="loading"]')) deadline = Date.now() + 1500;
      var reached = scroller && Math.abs(scroller.scrollTop - top) < 2;
      if (!reached && Date.now() < deadline) frame = window.requestAnimationFrame(step);
    };
    step();
    var userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    userEvents.forEach(name => window.addEventListener(name, stop, {
      passive: true
    }));
    return () => {
      stop();
      userEvents.forEach(name => window.removeEventListener(name, stop));
    };
  }, [route.key]);
  return {
    route,
    routeRef,
    navigate,
    syncSearch
  };
};
var WikiNavContext = React.createContext(null);
var RouteLink = _ref4 => {
  var {
      to,
      context,
      onClick,
      className = '',
      children
    } = _ref4,
    rest = _objectWithoutProperties(_ref4, _excluded);
  var go = React.useContext(WikiNavContext);
  var handleClick = event => {
    event.stopPropagation();
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    onClick === null || onClick === void 0 || onClick(event);
    if (event.defaultPrevented || !go) return;
    event.preventDefault();
    go(to, context);
  };
  return React.createElement("a", _extends({}, rest, {
    href: buildRouteUrl(to, context),
    className: "cx-route ".concat(className),
    onClick: handleClick
  }), children);
};
var lazyScripts = new Map();
var loadLazyScript = src => {
  if (!lazyScripts.has(src)) {
    lazyScripts.set(src, new Promise((resolve, reject) => {
      var tag = document.createElement('script');
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = () => {
        tag.remove();
        lazyScripts.delete(src);
        reject(new Error("".concat(src, " failed to load")));
      };
      document.head.appendChild(tag);
    }));
  }
  return lazyScripts.get(src);
};
var useLazyData = function useLazyData(src, read) {
  var wanted = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : true;
  var [attempt, setAttempt] = useState(0);
  var [settled, setSettled] = useState({
    src: null,
    failed: false
  });
  var data = src ? read() : null;
  var needed = Boolean(src) && wanted && !data;
  useEffect(() => {
    if (!needed) return undefined;
    var cancelled = false;
    var settle = failed => {
      if (!cancelled) setSettled({
        src,
        failed
      });
    };
    setSettled({
      src: null,
      failed: false
    });
    loadLazyScript(src).then(() => {
      var missing = !read();
      if (missing) lazyScripts.delete(src);
      settle(missing);
    }, error => {
      console.error('[lazy-data]', error.message);
      settle(true);
    });
    return () => {
      cancelled = true;
    };
  }, [src, needed, attempt]);
  var retry = useCallback(() => setAttempt(count => count + 1), []);
  var failed = needed && settled.failed && settled.src === src;
  return {
    data,
    loading: needed && !failed,
    failed,
    retry
  };
};
var LazyDataNotice = _ref5 => {
  var {
    source,
    label
  } = _ref5;
  if (source.failed) return React.createElement("p", {
    className: "cx-hatnote",
    role: "alert",
    "data-lazy-state": "failed"
  }, label, " could not load. Check your connection, then ", React.createElement("button", {
    type: "button",
    className: "cx-alink",
    onClick: source.retry
  }, "try again"), ".");
  if (source.loading) return React.createElement("p", {
    className: "cx-hatnote",
    role: "status",
    "data-lazy-state": "loading"
  }, "Loading ", label.toLowerCase(), "\u2026");
  return null;
};
var getNoteKey = (type, id) => "".concat(type, ":").concat(id);
