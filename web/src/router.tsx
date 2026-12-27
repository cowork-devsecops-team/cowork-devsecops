import {
  createContext,
  useContext,
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

type Route = 'home' | 'login' | 'register' | 'payment' | 'not-found';

interface RouterContext {
  route: Route;
  navigate: (to: string) => void;
}

const Router = createContext<RouterContext | null>(null);

function routeForPath(pathname: string): Route {
  if (pathname === '/') return 'home';
  if (pathname === '/login') return 'login';
  if (pathname === '/register') return 'register';
  if (pathname === '/payment') return 'payment';
  return 'not-found';
}

// [FIX : routeur URL] L'accueil dépend de l'URL réelle et le bouton retour reste fonctionnel.
export function RouterProvider({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  const navigate = (to: string) => {
    const url = new URL(to, window.location.href);
    if (url.origin !== window.location.origin) return;
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setPathname(url.pathname);
    if (url.hash) {
      window.setTimeout(() => {
        document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView();
      }, 0);
    } else {
      window.scrollTo(0, 0);
    }
  };

  return (
    <Router.Provider value={{ route: routeForPath(pathname), navigate }}>
      {children}
    </Router.Provider>
  );
}

// [FIX : fast refresh] Le hook est exporté avec les composants du routeur SPA.
/* eslint-disable-next-line react-refresh/only-export-components */
export function useRouter(): RouterContext {
  const context = useContext(Router);
  if (!context) throw new Error('useRouter must be used inside RouterProvider');
  return context;
}

// [FIX : liens SPA] Les liens internes conservent les actions natives et l'historique.
export function RouterLink({
  to,
  onClick,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string }) {
  const { navigate } = useRouter();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target ||
      props.download
    ) return;

    const url = new URL(to, window.location.href);
    if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
    event.preventDefault();
    navigate(`${url.pathname}${url.search}${url.hash}`);
  };

  return <a {...props} href={to} onClick={handleClick} />;
}
