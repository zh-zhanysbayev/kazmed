import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getProduct, products } from "@/data/products";
import { staffApi, type PhotoPending, type ReplacedPhoto } from "@/lib/staff-api";
import { ERROR_TEXT, staffText as T } from "@/lib/staff-texts";

interface Props {
  onExpired: () => void;
  onMessage: (text: string) => void;
}

const TYPE_LABEL: Record<string, string> = { "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP" };

const listbox =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function productName(id: string): string {
  return getProduct(id)?.name.ru ?? id;
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ` : `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

/** Раздел «Фото товаров»: показывается только владельцу (роль owner); сервер всё равно проверяет роль сам */
export function PhotoManager({ onExpired, onMessage }: Props) {
  const [link, setLink] = useState("");
  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("");
  const [pending, setPending] = useState<PhotoPending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [replaced, setReplaced] = useState<ReplacedPhoto[]>([]);
  const [listFailed, setListFailed] = useState(false);

  const found = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => query === "" || product.name.ru.toLowerCase().includes(query));
  }, [search]);

  const loadList = useCallback(async () => {
    const result = await staffApi.photosList();
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      setListFailed(true);
      return;
    }
    setListFailed(false);
    setReplaced(result.data.photos);
  }, [onExpired]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  function describe(result: { status: number; error: string }): string {
    return ERROR_TEXT[result.error] ?? T.photoFailed;
  }

  async function onGet(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (link.trim() === "") return setError(T.photoNeedLink);
    if (productId === "") return setError(T.photoNeedProduct);
    const sent = link;
    // Ссылка стирается из поля сразу после отправки: она одноразовая и секретная
    setLink("");
    setBusy(true);
    const result = await staffApi.photoFetch(sent, productId);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      return setError(describe(result));
    }
    setPending(result.data);
  }

  async function onReplace() {
    if (!pending) return;
    setBusy(true);
    const result = await staffApi.photoConfirm(pending.pendingId, pending.productId);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      setPending(null);
      return setError(describe(result));
    }
    setPending(null);
    setProductId("");
    setError("");
    onMessage(T.photoReplaced);
    await loadList();
  }

  async function onCancel() {
    if (!pending) return;
    const id = pending.pendingId;
    setPending(null);
    await staffApi.photoCancel(id);
    onMessage(T.photoCancelled);
  }

  async function onRevert(id: string, to: "previous" | "original") {
    if (to === "original" && !window.confirm(T.photoOriginalConfirm)) return;
    setBusy(true);
    const result = await staffApi.photoRevert(id, to);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      return onMessage(describe(result));
    }
    onMessage(to === "previous" ? T.photoRevertedPrevious : T.photoRevertedOriginal);
    await loadList();
  }

  return (
    <section aria-labelledby="photos-title" className="space-y-6">
      <div>
        <h2 id="photos-title" className="mb-1 text-xl font-semibold">
          {T.photosTitle}
        </h2>
        <p className="text-muted-foreground">{T.photosIntro}</p>
      </div>

      {pending === null ? (
        <form onSubmit={(event) => void onGet(event)} className="max-w-2xl space-y-4 rounded-lg border bg-card p-5 text-card-foreground">
          <div className="space-y-1">
            <label htmlFor="photo-link" className="block font-medium">
              {T.photoLinkLabel}
            </label>
            <Input id="photo-link" value={link} onChange={(event) => setLink(event.target.value)} autoComplete="off" spellCheck={false} />
            <p className="text-sm text-muted-foreground">{T.photoLinkHint}</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="photo-search" className="block font-medium">
              {T.photoSearchLabel}
            </label>
            <Input id="photo-search" value={search} onChange={(event) => setSearch(event.target.value)} autoComplete="off" />
            <label htmlFor="photo-product" className="mt-3 block font-medium">
              {T.photoProductLabel}
            </label>
            {found.length === 0 ? (
              <p className="text-muted-foreground">{T.photoNoProducts}</p>
            ) : (
              <select
                id="photo-product"
                size={Math.min(8, found.length + 1)}
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                className={listbox}
              >
                {found.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name.ru}
                  </option>
                ))}
              </select>
            )}
          </div>
          {error !== "" && (
            <p role="alert" className="rounded-lg border border-destructive px-3 py-2 font-medium">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? T.photoGetting : T.photoGet}
          </Button>
        </form>
      ) : (
        <div className="max-w-3xl space-y-4 rounded-lg border bg-card p-5 text-card-foreground">
          <h3 className="text-lg font-semibold">{T.photoPreviewTitle}</h3>
          <img
            src={`/api/staff/photos/pending/${pending.pendingId}`}
            alt={T.photoPreviewAlt(productName(pending.productId))}
            className="max-h-[28rem] w-full rounded-lg border object-contain"
          />
          <p className="font-medium">
            {T.photoPreviewInfo(productName(pending.productId), TYPE_LABEL[pending.type] ?? pending.type, formatSize(pending.size))}
          </p>
          {error !== "" && (
            <p role="alert" className="rounded-lg border border-destructive px-3 py-2 font-medium">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => void onReplace()}>
              {busy ? T.photoReplacing : T.photoReplace}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void onCancel()}>
              {T.photoCancel}
            </Button>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-3 text-lg font-semibold">{T.photoListTitle}</h3>
        {listFailed && <p role="alert">{T.photoFailed}</p>}
        {!listFailed && replaced.length === 0 && <p className="text-muted-foreground">{T.photoListEmpty}</p>}
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {replaced.map((item) => (
            <li key={item.productId} className="space-y-3 rounded-lg border bg-card p-4 text-card-foreground">
              <p className="font-semibold">{productName(item.productId)}</p>
              <img
                src={`/api/photo/${encodeURIComponent(item.productId)}?v=${item.version}`}
                alt={T.photoCurrentAlt(productName(item.productId))}
                className="aspect-[4/3] w-full max-w-xs rounded-lg border object-cover"
              />
              <p className="text-sm text-muted-foreground">{T.photoVersion(item.version)}</p>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" disabled={busy || !item.canPrevious} onClick={() => void onRevert(item.productId, "previous")}>
                  {T.photoRevertPrevious}
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => void onRevert(item.productId, "original")}>
                  {T.photoRevertOriginal}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
