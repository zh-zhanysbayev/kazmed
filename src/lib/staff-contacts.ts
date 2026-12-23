// Контакты персонала для окна консультанта (проход 6.4а): берутся из GET /api/contacts, а не из сборки.
// Секреты STAFF_* в сборку не попадают; заданные контакты видны всем посетителям сайта.
import { useEffect, useState } from "react";

export interface ContactValue {
  value: string;
  /** true: образец, не настоящий контакт */
  sample: boolean;
}

export interface StaffContacts {
  email: ContactValue;
  whatsapp: ContactValue;
}

export type StaffContactsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; contacts: StaffContacts };

const TIMEOUT_MS = 5000;

function isContactValue(raw: unknown): raw is ContactValue {
  const item = raw as Partial<ContactValue> | null;
  return typeof item?.value === "string" && item.value !== "" && typeof item.sample === "boolean";
}

/** Один запрос; любой сбой (сеть, не 200, не тот формат) — null */
export async function loadStaffContacts(): Promise<StaffContacts | null> {
  try {
    const response = await fetch("/api/contacts", { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<StaffContacts> | null;
    if (!isContactValue(data?.email) || !isContactValue(data.whatsapp)) return null;
    return {
      email: { value: data.email.value, sample: data.email.sample },
      whatsapp: { value: data.whatsapp.value, sample: data.whatsapp.sample },
    };
  } catch {
    return null;
  }
}

/** Успешный ответ запоминается до перезагрузки страницы; неудача не запоминается (следующий показ пробует снова) */
let cached: StaffContacts | null = null;

/** Загружает контакты, когда они нужны (`needed`): пока в окне нет записи о связи с персоналом, запроса нет */
export function useStaffContacts(needed: boolean): StaffContactsState {
  const [state, setState] = useState<StaffContactsState>(
    cached ? { status: "ready", contacts: cached } : { status: "loading" },
  );

  useEffect(() => {
    if (!needed || cached) return;
    let active = true;
    setState({ status: "loading" });
    void loadStaffContacts().then((contacts) => {
      if (!active) return;
      if (contacts) cached = contacts;
      setState(contacts ? { status: "ready", contacts } : { status: "error" });
    });
    return () => {
      active = false;
    };
  }, [needed]);

  return state;
}
