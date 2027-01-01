import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getProductForOwner, listProductsForOwner } from "@/data/access";
import { staffApi, type CheckResult, type PhotoPending, type ReplacedPhoto, type StudioStatus } from "@/lib/staff-api";
import {
  CHAIN_MAX_ESTIMATE,
  CHECK_NEURONS_ESTIMATE,
  CHECK_QUESTIONS,
  MAX_CHAIN_ATTEMPTS,
  buildStudioPrompt,
  chainPlan,
  nextAttemptPrompt,
  pickAttempt,
} from "../../../worker/studio-rules";
import { ERROR_TEXT, staffText as T } from "@/lib/staff-texts";

interface Props {
  onExpired: () => void;
  onMessage: (text: string) => void;
}

const TYPE_LABEL: Record<string, string> = { "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP" };

/** Предел размера в браузере; сервер проверяет его сам */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Имя файла для скачивания: id товара (только a-z, 0-9, дефис) и расширение по типу; без типа расширение не ставится */
function downloadName(productId: string, ext: string | null): string {
  const safe = productId.replace(/[^a-z0-9-]/gi, "");
  return ext ? `${safe}.${ext}` : safe;
}

function extensionOfPath(path: string): string | null {
  const match = /\.([a-z0-9]{2,5})$/i.exec(path);
  return match ? match[1].toLowerCase() : null;
}

/** Правки студии: id такие же, как в worker/studio-rules.ts (проверка сверяет их); по умолчанию отмечены все */
const STUDIO_PRESETS: readonly { id: string; label: string }[] = [
  { id: "gray_bg", label: T.studioPresetGrayBg },
  { id: "no_glare", label: T.studioPresetNoGlare },
  { id: "even_light", label: T.studioPresetEvenLight },
  { id: "clean_debris", label: T.studioPresetCleanDebris },
];
const STUDIO_NOTE_MAX = 300;
const STUDIO_ESTIMATE_FALLBACK = 110;
const STUDIO_CAP_FALLBACK = 3000;

/** Одна попытка цепочки «Создать с проверкой»: промпт считается теми же функциями, что и на сервере (worker/studio-rules.ts) */
interface Attempt {
  n: number;
  prompt: string;
  /** Правки этой попытки (для вопроса про фон при проверке) */
  presets: string[];
  pending: PhotoPending | null;
  check: CheckResult | null;
  /** Сколько нейронов потратила попытка (по оценкам: рисование 110, проверка 90 только если она состоялась) */
  neurons: number;
  /** Ошибка попытки (рисования или проверки): текст и код сбоя */
  failure: { text: string; code: string } | null;
}

type ChainEnd = "passed" | "max_attempts" | "budget" | "user" | "error";

interface ChainState {
  attempts: Attempt[];
  running: boolean;
  /** Идёт попытка с таким номером (для строки «Идёт попытка 2 из 3») */
  current: number;
  end: ChainEnd | null;
  /** Какая попытка открыта в превью после остановки (-1 — никакая) */
  opened: number;
}

const EMPTY_CHAIN: ChainState = { attempts: [], running: false, current: 0, end: null, opened: -1 };

const questionLabel = (id: string): string => CHECK_QUESTIONS.find((question) => question.id === id)?.labelRu ?? id;

/** Итог проверки: крупно, словом и значком (не только цветом), затем вопросы с «Да»/«Нет» и фразой модели */
function CheckBlock({ result }: { result: CheckResult }) {
  const passed = result.verdict === "pass";
  return (
    <div className={`space-y-3 rounded-lg border-2 p-4 ${passed ? "border-primary" : "border-destructive"}`} aria-live="polite">
      <p className="text-2xl font-bold">
        <span aria-hidden="true">{passed ? "✔ " : "✘ "}</span>
        {passed ? T.checkPassed : T.checkNotPassed}
      </p>
      <ul className="space-y-2">
        {result.answers.map((answer) => (
          <li key={answer.id} className="text-lg">
            <span className="font-bold">{answer.ok ? T.checkYes : T.checkNo}</span>
            {" · "}
            {questionLabel(answer.id)}
            {answer.note !== "" ? <span className="block text-base text-muted-foreground">{answer.note}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

const listbox =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function productName(id: string): string {
  return getProductForOwner(id)?.name.ru ?? id;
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
  /** Код сбоя студии (0.38.1) относится к тексту ошибки, с которым пришёл: другая ошибка его не наследует */
  const [failCode, setFailCode] = useState<{ forText: string; text: string } | null>(null);
  const [replaced, setReplaced] = useState<ReplacedPhoto[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [studioIds, setStudioIds] = useState<string[]>(() => STUDIO_PRESETS.map((preset) => preset.id));
  const [studioNote, setStudioNote] = useState("");
  const [studio, setStudio] = useState<StudioStatus>({ spent: 0, cap: STUDIO_CAP_FALLBACK, estimate: STUDIO_ESTIMATE_FALLBACK });
  /** Правки, с которыми получено превью (для вопроса про фон); у фото из pholab и с ПК пусто */
  const [pendingPresets, setPendingPresets] = useState<string[]>([]);
  /** Результаты проверки по номеру превью */
  const [checks, setChecks] = useState<Record<string, CheckResult>>({});
  const [confirmChain, setConfirmChain] = useState(false);
  const [chain, setChain] = useState<ChainState>(EMPTY_CHAIN);
  const [stopping, setStopping] = useState(false);
  const stopChain = useRef(false);

  useEffect(() => {
    const flag = stopChain;
    return () => {
      flag.current = true;
    };
  }, []);

  const found = useMemo(() => {
    const query = search.trim().toLowerCase();
    return listProductsForOwner().filter((product) => query === "" || product.name.ru.toLowerCase().includes(query));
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

  const loadStudio = useCallback(async () => {
    const result = await staffApi.studioStatus();
    if (result.ok) setStudio(result.data);
  }, []);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  /** Что сейчас видно у выбранного товара: заменённое фото из KV или исходный файл из каталога */
  const current = useMemo(() => {
    if (productId === "") return null;
    const item = replaced.find((entry) => entry.productId === productId);
    if (item) {
      return {
        src: `/api/photo/${encodeURIComponent(productId)}?v=${item.version}`,
        caption: T.photoCurrentReplaced(item.version, item.versions),
        fileName: downloadName(productId, item.type ? (EXTENSION[item.type] ?? null) : null),
      };
    }
    const original = getProductForOwner(productId)?.image ?? null;
    return {
      src: original,
      caption: T.photoCurrentOriginal,
      fileName: downloadName(productId, original ? extensionOfPath(original) : null),
    };
  }, [productId, replaced]);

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
    setPendingPresets([]);
    setPending(result.data);
  }

  async function onUpload() {
    setError("");
    if (!file) return setError(T.photoNeedFile);
    if (productId === "") return setError(T.photoNeedProduct);
    if (file.size === 0) return setError(T.photoFileEmpty);
    if (file.size > MAX_FILE_BYTES) return setError(T.photoFileTooLarge);
    const sent = file;
    // Файл стирается из поля сразу после отправки; сервер проверяет размер и тип по байтам сам
    setFile(null);
    setFileKey((key) => key + 1);
    setBusy(true);
    const result = await staffApi.photoUpload(sent, productId);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      return setError(describe(result));
    }
    setPendingPresets([]);
    setPending(result.data);
  }

  function toggleStudioPreset(id: string) {
    setStudioIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
  }

  /** Одно нажатие = один запуск: пока идёт запрос, busy блокирует кнопку */
  async function onStudio() {
    if (busy) return;
    setError("");
    if (productId === "") return setError(T.studioNeedProduct);
    if (studioIds.length === 0 && studioNote.trim() === "") return setError(T.studioNeedEdit);
    setBusy(true);
    const result = await staffApi.studioGenerate(productId, studioIds, studioNote.trim());
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      // Лимит студии или запуск, который мог что-то потратить: счётчик обновляется с сервера
      void loadStudio();
      const text = describe(result);
      setFailCode(result.reason ? { forText: text, text: T.studioFailCode(result.reason, result.code) } : null);
      return setError(text);
    }
    setStudio((old) => ({ ...old, spent: result.data.spent }));
    setPendingPresets(studioIds);
    setPending(result.data);
  }

  /** Описание сбоя для строки «Код сбоя»: этап, а при коде Cloudflare и он */
  function failureOf(result: { error: string; reason?: string; code?: number; status: number }): { text: string; code: string } {
    return { text: describe(result), code: result.reason ? T.studioFailCode(result.reason, result.code) : "" };
  }

  /** «Проверить» (0.39): одно нажатие = одна проверка; результат привязан к номеру превью */
  async function onCheck() {
    if (busy || !pending) return;
    setError("");
    setFailCode(null);
    const target = pending;
    setBusy(true);
    const result = await staffApi.studioCheck(target.productId, target.pendingId, pendingPresets);
    setBusy(false);
    void loadStudio();
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      const failure = failureOf(result);
      setFailCode(failure.code === "" ? null : { forText: failure.text, text: failure.code });
      return setError(failure.text);
    }
    setStudio((old) => ({ ...old, spent: result.data.spent }));
    setChecks((old) => ({ ...old, [target.pendingId]: result.data }));
  }

  /** «Создать с проверкой»: до MAX_CHAIN_ATTEMPTS попыток подряд (рисование, затем проверка); каждый шаг отдельным запросом */
  async function runChain() {
    if (busy) return;
    setConfirmChain(false);
    setError("");
    setFailCode(null);
    if (productId === "") return setError(T.studioNeedProduct);
    if (studioIds.length === 0 && studioNote.trim() === "") return setError(T.studioNeedEdit);
    const product = productId;
    const presets = studioIds;
    const note = studioNote.trim();
    const base = buildStudioPrompt(presets, note);
    stopChain.current = false;
    setStopping(false);
    setBusy(true);
    const attempts: Attempt[] = [];
    const verdicts: ("pass" | "fail")[] = [];
    let spent = studio.spent;
    let fixIds: string[] = [];
    let end: ChainEnd = "error";
    const show = (current: number, running: boolean, opened = -1, ended: ChainEnd | null = null) =>
      setChain({ attempts: attempts.map((attempt) => ({ ...attempt })), running, current, end: ended, opened });

    for (;;) {
      const plan = chainPlan(verdicts, spent);
      if (!plan.next) {
        end = plan.reason === "next" ? "error" : plan.reason;
        break;
      }
      if (stopChain.current) {
        end = "user";
        break;
      }
      const attempt: Attempt = { n: attempts.length + 1, prompt: nextAttemptPrompt(base, fixIds), presets, pending: null, check: null, neurons: 0, failure: null };
      attempts.push(attempt);
      show(attempt.n, true);
      const drawn = await staffApi.studioGenerate(product, presets, note, fixIds);
      if (!drawn.ok) {
        if (drawn.status === 401) return onExpired();
        attempt.failure = failureOf(drawn);
        void loadStudio();
        end = "error";
        break;
      }
      attempt.pending = drawn.data;
      attempt.neurons = STUDIO_ESTIMATE_FALLBACK;
      spent = drawn.data.spent;
      setStudio((old) => ({ ...old, spent }));
      show(attempt.n, true);
      const checked = await staffApi.studioCheck(product, drawn.data.pendingId, presets);
      if (!checked.ok) {
        if (checked.status === 401) return onExpired();
        attempt.failure = failureOf(checked);
        void loadStudio();
        end = "error";
        break;
      }
      attempt.check = checked.data;
      attempt.neurons += CHECK_NEURONS_ESTIMATE;
      spent = checked.data.spent;
      setStudio((old) => ({ ...old, spent }));
      setChecks((old) => ({ ...old, [drawn.data.pendingId]: checked.data }));
      verdicts.push(checked.data.verdict);
      fixIds = checked.data.answers.filter((answer) => !answer.ok).map((answer) => answer.id);
      show(attempt.n, true);
    }

    // В превью открывается первая прошедшая попытка, иначе последняя с проверенной картинкой
    const checkedAttempts = attempts.filter((attempt) => attempt.pending !== null && attempt.check !== null);
    const chosen = checkedAttempts.length > 0 ? checkedAttempts[pickAttempt(checkedAttempts.map((attempt) => attempt.check?.verdict ?? "fail"))] : null;
    setBusy(false);
    void loadStudio();
    show(0, false, chosen ? chosen.n : -1, end);
    if (chosen?.pending) {
      setPendingPresets(presets);
      setPending(chosen.pending);
    }
  }

  /** «Открыть это превью» на карточке попытки */
  function openAttempt(attempt: Attempt) {
    if (!attempt.pending || busy) return;
    setPendingPresets(attempt.presets);
    setPending(attempt.pending);
    setChain((old) => ({ ...old, opened: attempt.n }));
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
    setChain(EMPTY_CHAIN);
    setChecks({});
    setProductId("");
    setError("");
    onMessage(T.photoReplaced);
    await loadList();
  }

  async function onCancel() {
    if (!pending) return;
    const id = pending.pendingId;
    setPending(null);
    setError("");
    // Попытки цепочки остаются открываемыми: их превью живут 10 минут, поэтому из цепочки превью только закрывается
    if (chain.attempts.some((attempt) => attempt.pending?.pendingId === id)) {
      setChain((old) => ({ ...old, opened: -1 }));
      return onMessage(T.photoCancelled);
    }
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
            <label htmlFor="photo-file" className="block font-medium">
              {T.photoFileLabel}
            </label>
            <Input
              key={fileKey}
              id="photo-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="h-auto cursor-pointer py-2 text-base file:mr-3 file:h-9 file:text-base"
            />
            <p className="text-sm text-muted-foreground">{T.photoFileHint}</p>
            {file && <p className="font-medium">{T.photoFileChosen(file.name)}</p>}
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
                    {product.demo ? ` (${T.demoMark})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
          {current !== null && (
            <div className="space-y-3 rounded-lg border p-4" aria-live="polite">
              <h3 className="text-lg font-semibold">{T.photoCurrentTitle}</h3>
              {current.src === null ? (
                <p className="text-muted-foreground">{T.photoCurrentNone}</p>
              ) : (
                <>
                  <img
                    src={current.src}
                    alt={T.photoCurrentAlt(productName(productId))}
                    className="max-h-80 w-full max-w-md rounded-lg border object-contain"
                  />
                  <p className="font-medium">{current.caption}</p>
                  <Button asChild variant="outline" size="lg">
                    <a href={current.src} download={current.fileName}>
                      {T.photoDownload}
                    </a>
                  </Button>
                </>
              )}
            </div>
          )}
          {current !== null && current.src !== null && (
            <fieldset className="space-y-3 rounded-lg border p-4" disabled={busy}>
              <legend className="px-1 text-lg font-semibold">{T.studioTitle}</legend>
              <p className="text-muted-foreground">{T.studioIntro}</p>
              <div className="space-y-2" role="group" aria-label={T.studioPresetsLegend}>
                <p className="font-medium">{T.studioPresetsLegend}</p>
                {STUDIO_PRESETS.map((preset) => (
                  <label key={preset.id} className="flex cursor-pointer items-center gap-3 text-base">
                    <input
                      type="checkbox"
                      checked={studioIds.includes(preset.id)}
                      onChange={() => toggleStudioPreset(preset.id)}
                      className="size-5 accent-primary"
                    />
                    {preset.label}
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <label htmlFor="studio-note" className="block font-medium">
                  {T.studioNoteLabel}
                </label>
                <Input
                  id="studio-note"
                  value={studioNote}
                  onChange={(event) => setStudioNote(event.target.value)}
                  maxLength={STUDIO_NOTE_MAX}
                  autoComplete="off"
                />
                <p className="text-sm text-muted-foreground">{T.studioNoteHint}</p>
              </div>
              <Button type="button" size="lg" disabled={busy} onClick={() => void onStudio()}>
                {busy ? T.studioRunning : T.studioRun(studio.estimate)}
              </Button>
              <div className="space-y-2 rounded-lg border p-3">
                <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => setConfirmChain(true)}>
                  {T.chainRun(CHAIN_MAX_ESTIMATE)}
                </Button>
                {confirmChain && (
                  <div className="space-y-2" role="group" aria-label={T.chainConfirm}>
                    <p className="font-medium">
                      {T.chainConfirmText(MAX_CHAIN_ATTEMPTS, CHAIN_MAX_ESTIMATE, Math.max(0, studio.cap - studio.spent))}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <Button type="button" size="lg" disabled={busy} onClick={() => void runChain()}>
                        {T.chainConfirm}
                      </Button>
                      <Button type="button" size="lg" variant="outline" onClick={() => setConfirmChain(false)}>
                        {T.chainConfirmNo}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              <p className="font-medium" aria-live="polite">
                {T.studioSpent(studio.spent, studio.cap)}
              </p>
            </fieldset>
          )}
          {error !== "" && (
            <p role="alert" className="rounded-lg border border-destructive px-3 py-2 font-medium">
              {error}
              {failCode && failCode.forText === error && <span className="mt-1 block text-sm font-normal text-muted-foreground">{failCode.text}</span>}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? T.photoGetting : T.photoGet}
            </Button>
            <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => void onUpload()}>
              {busy ? T.photoUploading : T.photoUpload}
            </Button>
          </div>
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
          <div className="space-y-3 rounded-lg border p-4">
            <h4 className="text-lg font-semibold">{T.checkTitle}</h4>
            <p className="text-muted-foreground">{T.checkWarning}</p>
            <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => void onCheck()}>
              {busy ? T.checkRunning : T.checkRun(CHECK_NEURONS_ESTIMATE)}
            </Button>
            {checks[pending.pendingId] && <CheckBlock result={checks[pending.pendingId]} />}
            <p className="font-medium" aria-live="polite">
              {T.studioSpent(studio.spent, studio.cap)}
            </p>
          </div>
          {error !== "" && (
            <p role="alert" className="rounded-lg border border-destructive px-3 py-2 font-medium">
              {error}
              {failCode && failCode.forText === error && <span className="mt-1 block text-sm font-normal text-muted-foreground">{failCode.text}</span>}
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

      {(chain.running || chain.attempts.length > 0) && (
        <div className="max-w-3xl space-y-4 rounded-lg border bg-card p-5 text-card-foreground" aria-live="polite">
          <h3 className="text-lg font-semibold">{T.chainTitle}</h3>
          {chain.running && (
            <div className="space-y-2">
              <p className="text-lg font-medium">{T.chainRunning(chain.current, MAX_CHAIN_ATTEMPTS)}</p>
              <Button
                type="button"
                size="lg"
                variant="outline"
                disabled={stopping}
                onClick={() => {
                  stopChain.current = true;
                  setStopping(true);
                }}
              >
                {stopping ? T.chainStopping : T.chainStop}
              </Button>
            </div>
          )}
          {!chain.running && chain.end !== null && (
            <p className="text-lg font-medium">
              {chain.end === "passed" && T.chainStopPassed}
              {chain.end === "max_attempts" && T.chainStopMax(MAX_CHAIN_ATTEMPTS)}
              {chain.end === "budget" && T.chainStopBudget}
              {chain.end === "user" && T.chainStopUser}
              {chain.end === "error" && T.chainStopError}
              {chain.opened > 0 && (
                <span className="block">
                  {chain.attempts[chain.opened - 1]?.check?.verdict === "pass" ? T.chainOpenedPassed(chain.opened) : T.chainOpenedLast(chain.opened)}
                </span>
              )}
            </p>
          )}
          <ul className="space-y-4">
            {chain.attempts.map((attempt) => (
              <li key={attempt.n} className="space-y-3 rounded-lg border p-4">
                <p className="text-lg font-semibold">{T.chainAttemptTitle(attempt.n)}</p>
                <details>
                  <summary className="cursor-pointer font-medium">{T.chainPrompt}</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border p-3 text-sm">{attempt.prompt}</p>
                </details>
                {attempt.pending && (
                  <img
                    src={`/api/staff/photos/pending/${attempt.pending.pendingId}`}
                    alt={T.chainAttemptAlt(attempt.n)}
                    className="max-h-48 w-full max-w-xs rounded-lg border object-contain"
                  />
                )}
                {attempt.check && <CheckBlock result={attempt.check} />}
                {!attempt.check && attempt.pending && !chain.running && <p className="font-medium">{T.chainNoCheck}</p>}
                {attempt.failure && (
                  <p role="alert" className="rounded-lg border border-destructive px-3 py-2 font-medium">
                    {attempt.failure.text}
                    {attempt.failure.code !== "" && <span className="mt-1 block text-sm font-normal text-muted-foreground">{attempt.failure.code}</span>}
                  </p>
                )}
                {attempt.neurons > 0 && <p className="text-sm text-muted-foreground">{T.chainAttemptSpent(attempt.neurons)}</p>}
                {attempt.pending && (
                  chain.opened === attempt.n && pending?.pendingId === attempt.pending.pendingId ? (
                    <p className="font-medium">{T.chainOpened}</p>
                  ) : (
                    <Button type="button" variant="outline" disabled={busy} onClick={() => openAttempt(attempt)}>
                      {T.chainOpen}
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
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
