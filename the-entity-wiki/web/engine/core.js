/* Wiki Engine - app core: haptics gate, address router, entity note keys. Game-agnostic; shares globals. */
    const triggerHaptic = async (style = 'Medium') => {
      try {
        const stored = localStorage.getItem('dbd_settings_v1');
        if (stored) {
          const s = JSON.parse(stored);
          if (s.hapticEnabled === false) return;
        }
        if (window.Capacitor?.Plugins?.Haptics) {
          await window.Capacitor.Plugins.Haptics.impact({ style });
        }
      } catch (e) {
      }
    };
    /* Everything a page needs to be reopened from its address. */
    const ROUTE_CONTEXT_KEYS = ['id', 'search', 'mode', 'tab', 'targetId', 'targetType', 'cosmeticId', 'scroll'];
    const pickRouteContext = (raw) => {
      const context = {};
      ROUTE_CONTEXT_KEYS.forEach((key) => {
        if (raw && raw[key]) context[key] = String(raw[key]);
      });
      return context;
    };
    const buildRouteUrl = (view, context = {}) => {
      const params = new URLSearchParams();
      if (view && view !== 'home') params.set('view', view);
      Object.entries(pickRouteContext(context)).forEach(([key, value]) => params.set(key, value));
      const query = params.toString();
      return (window.location.pathname || '/') + (query ? `?${query}` : '');
    };
    const readLaunchContext = () => {
      try {
        const params = new URLSearchParams(window.location.search || '');
        const hasRoute = ['view', 'search', 'mode', 'tab', 'targetId', 'targetType', 'profileId', 'cosmeticId'].some((key) => params.has(key));
        const view = params.get('view') || 'home';
        const context = pickRouteContext(Object.fromEntries(params));
        return {
          view,
          context,
          profileId: params.get('profileId') || '',
          cosmeticId: params.get('cosmeticId') || '',
          hasRoute
        };
      } catch (error) {
        return { view: 'home', context: {}, profileId: '', cosmeticId: '', hasRoute: false };
      }
    };
    /* Keeps the browser address, history and current page in step.
       Pages scroll inside mainRef rather than the window, so the browser cannot
       restore scroll on Back; positions are kept here, one per history entry. */
    const ROUTE_SCROLL_KEY = 'wiki_route_scroll';
    const useWikiRouter = ({ initialView, initialContext, keepAddress, mainRef, onRouteChange }) => {
      const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const [route, setRoute] = useState(() => {
        const saved = window.history.state?.wikiRoute;
        return {
          key: saved?.key || newKey(),
          index: saved?.index || 0,
          view: initialView || 'home',
          context: pickRouteContext(initialContext),
          restored: Boolean(saved)
        };
      });
      const routeRef = useRef(route);
      const searchTimer = useRef(null);
      const unsavedContexts = useRef({});
      const onRouteChangeRef = useRef(onRouteChange);
      onRouteChangeRef.current = onRouteChange;
      const scrollPositions = useRef(null);
      if (!scrollPositions.current) {
        try { scrollPositions.current = JSON.parse(sessionStorage.getItem(ROUTE_SCROLL_KEY)) || {}; }
        catch (e) { scrollPositions.current = {}; }
      }
      const getScroller = () => mainRef.current?.querySelector('.overflow-y-auto') || null;
      const rememberScroll = () => {
        const scroller = getScroller();
        if (scroller) scrollPositions.current[routeRef.current.key] = Math.round(scroller.scrollTop);
      };
      const writeHistory = (method, entry, url = buildRouteUrl(entry.view, entry.context)) => {
        try {
          window.history[method]({ wikiRoute: { key: entry.key, index: entry.index } }, '', url);
        } catch (e) { /* browsers cap rapid history writes; the page still changes */ }
      };
      const flushSearch = () => {
        if (!searchTimer.current) return;
        window.clearTimeout(searchTimer.current);
        searchTimer.current = null;
        writeHistory('replaceState', routeRef.current);
      };
      const showRoute = (next) => {
        routeRef.current = next;
        setRoute(next);
        onRouteChangeRef.current?.(next);
      };
      const navigate = (view, context = {}, { replace = false } = {}) => {
        flushSearch();
        const current = routeRef.current;
        const nextContext = pickRouteContext(context);
        const sameAddress = buildRouteUrl(view, nextContext) === buildRouteUrl(current.view, current.context);
        if (sameAddress) {
          onRouteChangeRef.current?.(current);
          return;
        }
        rememberScroll();
        const next = {
          key: newKey(),
          index: replace ? current.index : current.index + 1,
          view,
          context: nextContext,
          restored: false
        };
        writeHistory(replace ? 'replaceState' : 'pushState', next);
        showRoute(next);
      };
      /* Typing in a page's search box updates its address without adding a
         history entry, so Back and copied links keep the search. */
      const syncSearch = (value) => {
        const current = routeRef.current;
        const search = value || '';
        if ((current.context.search || '') === search) return;
        routeRef.current = { ...current, context: pickRouteContext({ ...current.context, search }) };
        window.clearTimeout(searchTimer.current);
        searchTimer.current = window.setTimeout(flushSearch, 250);
      };
      useEffect(() => {
        const entry = routeRef.current;
        writeHistory('replaceState', entry, keepAddress ? window.location.href : undefined);
        const onPopState = (event) => {
          /* The entry being left can no longer be written, so a search still
             waiting for the timer is held until the visitor returns to it. */
          if (searchTimer.current) {
            unsavedContexts.current[routeRef.current.key] = routeRef.current.context;
            window.clearTimeout(searchTimer.current);
            searchTimer.current = null;
          }
          rememberScroll();
          const saved = event.state?.wikiRoute;
          const { view, context } = readLaunchContext();
          const key = saved?.key || newKey();
          const unsaved = unsavedContexts.current[key];
          delete unsavedContexts.current[key];
          const next = { key, index: saved?.index || 0, view, context: unsaved || context, restored: true };
          if (unsaved) writeHistory('replaceState', next);
          else if (!saved) writeHistory('replaceState', next, window.location.href);
          showRoute(next);
        };
        const onPageHide = () => {
          flushSearch();
          rememberScroll();
          try {
            const recent = Object.entries(scrollPositions.current).slice(-100);
            sessionStorage.setItem(ROUTE_SCROLL_KEY, JSON.stringify(Object.fromEntries(recent)));
          } catch (e) { /* scroll memory is optional */ }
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
        const top = route.restored ? scrollPositions.current[route.key] : 0;
        /* Pages opened on a specific entry scroll to it themselves. */
        if (!top || route.context.targetId || route.context.cosmeticId) return undefined;
        /* Lists can take a few frames to reach their full height. */
        let deadline = Date.now() + 1500;
        let frame = 0;
        const stop = () => window.cancelAnimationFrame(frame);
        const step = () => {
          const scroller = getScroller();
          if (scroller) scroller.scrollTop = top;
          /* Data still downloading: the page is not at its full height yet. */
          if (mainRef.current?.querySelector('[data-lazy-state="loading"]')) deadline = Date.now() + 1500;
          const reached = scroller && Math.abs(scroller.scrollTop - top) < 2;
          if (!reached && Date.now() < deadline) frame = window.requestAnimationFrame(step);
        };
        step();
        const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
        userEvents.forEach((name) => window.addEventListener(name, stop, { passive: true }));
        return () => {
          stop();
          userEvents.forEach((name) => window.removeEventListener(name, stop));
        };
      }, [route.key]);
      return { route, routeRef, navigate, syncSearch };
    };
    /* Moves to another page. Provided by the app around everything it renders. */
    const WikiNavContext = React.createContext(null);
    /* A link to a wiki page. It carries the page's real address, so search
       engines can follow it and visitors can open it in a new tab; a plain click
       changes page without reloading. onClick runs first and can cancel the move
       with preventDefault. */
    const RouteLink = ({ to, context, onClick, className = '', children, ...rest }) => {
      const go = React.useContext(WikiNavContext);
      const handleClick = (event) => {
        /* Clickable table rows must not act on the same click. */
        event.stopPropagation();
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        onClick?.(event);
        if (event.defaultPrevented || !go) return;
        event.preventDefault();
        go(to, context);
      };
      return <a {...rest} href={buildRouteUrl(to, context)} className={`cx-route ${className}`} onClick={handleClick}>{children}</a>;
    };
    /* Large data files load on demand through script tags, which also work from
       the files bundled in the Android app. Each address is requested once; a
       failed one can be asked for again. */
    const lazyScripts = new Map();
    const loadLazyScript = (src) => {
      if (!lazyScripts.has(src)) {
        lazyScripts.set(src, new Promise((resolve, reject) => {
          const tag = document.createElement('script');
          tag.src = src;
          tag.onload = resolve;
          tag.onerror = () => {
            tag.remove();
            lazyScripts.delete(src);
            reject(new Error(`${src} failed to load`));
          };
          document.head.appendChild(tag);
        }));
      }
      return lazyScripts.get(src);
    };
    /* read() returns the data once its file has run, or null before that.
       Nothing is requested until wanted is true. */
    const useLazyData = (src, read, wanted = true) => {
      const [attempt, setAttempt] = useState(0);
      const [settled, setSettled] = useState({ src: null, failed: false });
      const data = src ? read() : null;
      const needed = Boolean(src) && wanted && !data;
      useEffect(() => {
        if (!needed) return undefined;
        let cancelled = false;
        const settle = (failed) => { if (!cancelled) setSettled({ src, failed }); };
        setSettled({ src: null, failed: false });
        loadLazyScript(src).then(() => {
          const missing = !read();
          if (missing) lazyScripts.delete(src);
          settle(missing);
        }, (error) => {
          console.error('[lazy-data]', error.message);
          settle(true);
        });
        return () => { cancelled = true; };
      }, [src, needed, attempt]);
      const retry = useCallback(() => setAttempt((count) => count + 1), []);
      const failed = needed && settled.failed && settled.src === src;
      return { data, loading: needed && !failed, failed, retry };
    };
    const LazyDataNotice = ({ source, label }) => {
      if (source.failed) return (
        <p className="cx-hatnote" role="alert" data-lazy-state="failed">
          {label} could not load. Check your connection, then <button type="button" className="cx-alink" onClick={source.retry}>try again</button>.
        </p>
      );
      if (source.loading) return <p className="cx-hatnote" role="status" data-lazy-state="loading">Loading {label.toLowerCase()}…</p>;
      return null;
    };
    const getNoteKey = (type, id) => `${type}:${id}`;
