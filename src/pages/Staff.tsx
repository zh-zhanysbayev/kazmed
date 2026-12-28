import { useCallback, useEffect, useRef, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { Logo } from "@/components/Logo";
import { PhotoManager } from "@/components/staff/PhotoManager";
import { RequestCardView } from "@/components/staff/RequestCardView";
import { RequestList } from "@/components/staff/RequestList";
import { Button } from "@/components/ui/button";
import { staffApi, type StaffMe } from "@/lib/staff-api";
import { staffText as T } from "@/lib/staff-texts";

type Auth = "loading" | "out" | "in";
type Section = "requests" | "photos";

/** Страница не должна индексироваться: meta robots (его же ставит Worker в HTML) и заголовок страницы */
function useNoindex() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = T.pageTitle;
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = meta === null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "robots";
      document.head.appendChild(meta);
    }
    const previousContent = meta.content;
    meta.content = "noindex";
    return () => {
      document.title = previousTitle;
      if (created) meta.remove();
      else meta.content = previousContent;
    };
  }, []);
}

/** Кабинет персонала: отдельный от публичного сайта интерфейс (без боковой панели и консультанта), только на русском */
export function Staff() {
  useNoindex();
  const [auth, setAuth] = useState<Auth>("loading");
  const [me, setMe] = useState<StaffMe | null>(null);
  const [message, setMessage] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("requests");
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let cancelled = false;
    void staffApi.me().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setMe(result.data);
        setAuth("in");
      } else {
        setAuth("out");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onExpired = useCallback(() => {
    setMe(null);
    setOpenId(null);
    setSection("requests");
    setAuth("out");
    setMessage(T.sessionExpired);
  }, []);

  async function logout() {
    const result = await staffApi.logout();
    if (!result.ok) return setMessage(T.logoutFailed);
    setMe(null);
    setOpenId(null);
    setSection("requests");
    setMessage("");
    setAuth("out");
  }

  function backToList() {
    setOpenId(null);
    setMessage("");
    // После отрисовки списка фокус возвращается на его заголовок
    setTimeout(() => listHeading.current?.focus(), 0);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Logo className="size-8" />
          <span className="text-lg font-bold tracking-tight">KazMed</span>
          {me && (
            <div className="ml-auto flex flex-wrap items-center gap-3">
              <span className="text-sm">
                {T.signedInAs} <strong className="font-semibold break-all">{me.email}</strong>
              </span>
              <Button variant="outline" onClick={() => void logout()}>
                <LogOut aria-hidden="true" />
                {T.logout}
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="mb-3 text-2xl font-bold">{T.heading}</h1>
        <p className="mb-4 rounded-lg border border-dashed px-3 py-2 text-sm">{T.demoNotice}</p>
        {/* Сообщения о результате действий; читалка экрана объявляет их сама */}
        <p role="status" aria-live="polite" className={message ? "mb-4 rounded-lg bg-muted px-3 py-2 text-sm font-medium" : "sr-only"}>
          {message}
        </p>

        {auth === "loading" && <p className="text-muted-foreground">{T.loading}</p>}

        {auth === "out" && (
          <section aria-labelledby="staff-login-title" className="max-w-md rounded-lg border bg-card p-5 text-card-foreground">
            <h2 id="staff-login-title" className="mb-2 text-xl font-semibold">
              {T.loginTitle}
            </h2>
            <p className="mb-4">{T.loginText}</p>
            <Button asChild>
              <a href="/api/staff/auth/login">
                <LogIn aria-hidden="true" />
                {T.loginButton}
              </a>
            </Button>
          </section>
        )}

        {/* Раздел «Фото товаров» есть только у владельца; сервер проверяет роль сам */}
        {auth === "in" && me?.role === "owner" && (
          <nav aria-label={T.sectionsNav} className="mb-5 flex flex-wrap gap-3">
            <Button variant={section === "requests" ? "default" : "outline"} aria-pressed={section === "requests"} onClick={() => setSection("requests")}>
              {T.sectionRequests}
            </Button>
            <Button variant={section === "photos" ? "default" : "outline"} aria-pressed={section === "photos"} onClick={() => setSection("photos")}>
              {T.sectionPhotos}
            </Button>
          </nav>
        )}

        {auth === "in" && section === "photos" && me?.role === "owner" && <PhotoManager onExpired={onExpired} onMessage={setMessage} />}

        {auth === "in" && section === "requests" && openId === null && (
          <RequestList onOpen={setOpenId} onExpired={onExpired} onMessage={setMessage} headingRef={listHeading} />
        )}
        {auth === "in" && section === "requests" && openId !== null && (
          <RequestCardView publicId={openId} onBack={backToList} onExpired={onExpired} onMessage={setMessage} />
        )}
      </main>
    </div>
  );
}
