import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatKzt, formatTime, staffApi, STAFF_STATUSES, type ListResult, type StaffStatus } from "@/lib/staff-api";
import { METHOD_LABEL, STATUS_LABEL, staffText as T } from "@/lib/staff-texts";
import { StatusBadge } from "./StatusBadge";

interface Props {
  onOpen: (publicId: string) => void;
  onExpired: () => void;
  onMessage: (text: string) => void;
  /** Фокус возвращается сюда при возврате из карточки */
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

export function RequestList({ onOpen, onExpired, onMessage, headingRef }: Props) {
  const [status, setStatus] = useState<StaffStatus | "">("");
  const [includeSmoke, setIncludeSmoke] = useState(false);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<ListResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const manual = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await staffApi.list(status, includeSmoke, page);
    setLoading(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      setFailed(true);
      return;
    }
    setFailed(false);
    setData(result.data);
    if (manual.current) onMessage(T.refreshed);
    manual.current = false;
  }, [status, includeSmoke, page, onExpired, onMessage]);

  useEffect(() => void load(), [load, reload]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <section aria-labelledby="staff-list-title">
      <h2 id="staff-list-title" ref={headingRef} tabIndex={-1} className="mb-3 text-xl font-semibold outline-none">
        {T.listTitle}
      </h2>

      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="staff-status" className="text-sm font-medium">
            {T.filterStatus}
          </label>
          <Select
            value={status === "" ? "all" : status}
            onValueChange={(value) => {
              setStatus(value === "all" ? "" : (value as StaffStatus));
              setPage(1);
            }}
          >
            <SelectTrigger id="staff-status" className="h-10 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{T.filterAll}</SelectItem>
              {STAFF_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {STATUS_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex h-10 items-center gap-2">
          <Switch
            id="staff-smoke"
            checked={includeSmoke}
            onCheckedChange={(value) => {
              setIncludeSmoke(value);
              setPage(1);
            }}
          />
          <label htmlFor="staff-smoke" className="text-sm font-medium">
            {T.showTest}
          </label>
        </div>

        <Button
          variant="outline"
          onClick={() => {
            manual.current = true;
            setReload((value) => value + 1);
          }}
          disabled={loading}
        >
          <RefreshCw className={loading ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
          {T.refresh}
        </Button>
      </div>

      {failed && (
        <p role="alert" className="mb-3 font-medium text-destructive">
          {T.loadFailed}
        </p>
      )}
      {loading && !data && <p className="text-muted-foreground">{T.loading}</p>}

      {data && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">{T.total(data.total)}</p>
          {data.requests.length === 0 ? (
            <p className="py-6 text-muted-foreground">{T.empty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.requests.map((item) => (
                <li key={item.public_id} className="rounded-lg border bg-card p-3 text-card-foreground">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="font-mono text-base font-semibold">{item.public_id}</span>
                    <StatusBadge status={item.status} />
                    <span className="text-sm">
                      {T.priorityLabel} {T.priorityShort(item.priority)}
                    </span>
                    <span className="text-sm text-muted-foreground">{formatTime(item.created_at)}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="ml-auto"
                      aria-label={T.openRequest(item.public_id)}
                      onClick={() => onOpen(item.public_id)}
                    >
                      {T.open}
                    </Button>
                  </div>
                  <p className="mt-2 text-sm">
                    {METHOD_LABEL[item.contact_method] ?? item.contact_method}
                    {" · "}
                    {item.name ?? T.noName}
                    {" · "}
                    {T.itemsCount(item.items_count)}
                    {" · "}
                    {formatKzt(item.total_kzt)}
                  </p>
                  {item.note_start && (
                    <p className="mt-1 text-sm break-words text-muted-foreground">
                      {item.note_start}
                      {item.note_truncated ? "…" : ""}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label={T.pagesNav} className="mt-4 flex items-center gap-3">
              <Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
                {T.prevPage}
              </Button>
              <span className="text-sm">{T.pageOf(page, pages)}</span>
              <Button variant="outline" disabled={!data.has_more || loading} onClick={() => setPage(page + 1)}>
                {T.nextPage}
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
