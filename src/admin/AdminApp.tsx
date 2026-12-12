import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AREA_TYPE_LABEL, CATEGORIES, CATEGORY_META, PARKING_BAN_LABEL, ROLE_LABEL, SOURCE_TYPE_LABEL, STATUS_LABEL,
  areaIndex, formatSpan, formatStamp, isoToRomeLocal, reviewBlockers, romeLocalToIso, searchAreas,
  type AlertEvent, type Area, type Category, type EventArea, type EventStatus, type ParkingBan, type Role, type Source, type SourceType
} from '../lib/ecoalert.ts';
import { Icon } from '../components/Icon.tsx';
import { Sheet, Tile, Toaster, toast } from '../components/ui.tsx';

// ---------------------------------------------------------------- API

const TOKEN_KEY = 'murgio.admin.token';

class ApiError extends Error {}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(`/api/admin/ecoalert${path}`, {
    method: init.method ?? 'GET',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${sessionStorage.getItem(TOKEN_KEY) ?? ''}` },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store'
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) {
    if (r.status === 401) sessionStorage.removeItem(TOKEN_KEY);
    throw new ApiError(data.error ?? `Errore ${r.status}`);
  }
  return data;
}

interface Me { name: string; role: Role }
interface Overview {
  events: AlertEvent[];
  sources: Source[];
  areas: Area[];
  stats: { followers: number; withPush: number; sentOk: number; sentFailed: number };
}
interface AuditRow { id: string; at: string; actor: string; action: string; entity: string; entityId?: string; after?: { status?: string; reason?: string } }

const can = (r: Role, what: 'edit' | 'review' | 'manage') =>
  what === 'edit' ? r !== 'viewer' : what === 'review' ? r === 'admin' || r === 'reviewer' : r === 'admin';

// ---------------------------------------------------------------- shell

export function AdminApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(Boolean(sessionStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    document.title = 'EcoAlert · Pannello operatori';
    if (!sessionStorage.getItem(TOKEN_KEY)) return;
    api<Me>('/me').then(setMe).catch(() => setMe(null)).finally(() => setChecking(false));
  }, []);

  return (
    <>
      <div className="wallpaper" aria-hidden="true" />
      <Toaster />
      <div className="app admin">
        <header className="topbar">
          <img className="crest" src="/img/murgio-thumbs.jpg" alt="" />
          <div className="who">
            <b>EcoAlert · Pannello operatori</b>
            <span>Corpo Ambientale Nazionale · Martina Franca</span>
          </div>
          <div className="spacer" />
          {me && (
            <div className="admin-user">
              <span className="small muted">{me.name} · {ROLE_LABEL[me.role]}</span>
              <button className="btn plain sm" onClick={() => { sessionStorage.removeItem(TOKEN_KEY); setMe(null); }}>Esci</button>
            </div>
          )}
        </header>
        {checking ? <p className="muted">Verifico l’accesso…</p> : me ? <Console me={me} /> : <Login onLogin={setMe} />}
      </div>
    </>
  );
}

function Login({ onLogin }: { onLogin: (m: Me) => void }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    sessionStorage.setItem(TOKEN_KEY, token.trim());
    try {
      onLogin(await api<Me>('/me'));
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="glass card login" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Tile icon="lock" color="var(--navy)" size={20} />
      <h1 style={{ margin: '10px 0 4px', fontSize: 24 }}>Accesso operatori</h1>
      <p className="small muted" style={{ marginTop: 0 }}>
        Inserisci il token personale ricevuto dall’amministratore. Resta salvato solo finché non chiudi la scheda.
      </p>
      <label className="field">
        Token di accesso
        <input className="input" type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} required />
      </label>
      <button className="btn block" disabled={busy || !token.trim()} style={{ marginTop: 14 }}>Entra</button>
      <p className="small muted" style={{ marginBottom: 0 }}><a href="/">← Torna all’app</a></p>
    </form>
  );
}

type View = 'todo' | 'live' | 'closed' | 'import' | 'sources' | 'audit';

function Console({ me }: { me: Me }) {
  const [data, setData] = useState<Overview | null>(null);
  const [view, setView] = useState<View>('todo');
  const [editing, setEditing] = useState<AlertEvent | 'new' | null>(null);

  const load = useCallback(() => {
    api<Overview>('/overview').then(setData).catch((e) => toast((e as Error).message, 'warn'));
  }, []);
  useEffect(load, [load]);

  if (!data) return <p className="muted">Carico…</p>;
  const groups: Record<'todo' | 'live' | 'closed', EventStatus[]> = {
    todo: ['draft', 'needs_review', 'verified', 'rejected'],
    live: ['published'],
    closed: ['cancelled', 'expired']
  };
  const count = (v: keyof typeof groups) => data.events.filter((e) => groups[v].includes(e.status)).length;

  return (
    <div className="stack">
      <div className="admin-stats">
        <Stat n={count('todo')} label="da lavorare" />
        <Stat n={count('live')} label="pubblicati" />
        <Stat n={data.stats.followers} label="iscritti" />
        <Stat n={data.stats.withPush} label="con notifiche" />
        <Stat n={data.stats.sentOk} label="notifiche inviate" />
      </div>

      <div className="admin-toolbar">
        <div className="segmented" role="group" aria-label="Sezione">
          <button aria-pressed={view === 'todo'} onClick={() => setView('todo')}>Da lavorare</button>
          <button aria-pressed={view === 'live'} onClick={() => setView('live')}>Pubblicati</button>
          <button aria-pressed={view === 'closed'} onClick={() => setView('closed')}>Archivio</button>
          <button aria-pressed={view === 'import'} onClick={() => setView('import')}>Importa</button>
          <button aria-pressed={view === 'sources'} onClick={() => setView('sources')}>Fonti</button>
          <button aria-pressed={view === 'audit'} onClick={() => setView('audit')}>Registro</button>
        </div>
        {can(me.role, 'edit') && (
          <button className="btn" onClick={() => setEditing('new')}><Icon name="plus" size={18} /> Nuovo avviso</button>
        )}
      </div>

      {(view === 'todo' || view === 'live' || view === 'closed') && (
        <EventList events={data.events.filter((e) => groups[view].includes(e.status))} areas={data.areas} onOpen={setEditing} />
      )}
      {view === 'import' && <ImportPanel me={me} onDone={load} />}
      {view === 'sources' && <SourcesPanel me={me} sources={data.sources} onDone={load} />}
      {view === 'audit' && <AuditPanel />}

      {editing && (
        <EventEditor
          me={me}
          event={editing === 'new' ? null : editing}
          sources={data.sources}
          areas={data.areas}
          onClose={() => setEditing(null)}
          onChanged={(e) => { load(); if (e) setEditing(e); }}
        />
      )}
    </div>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="glass card stat">
      <b>{n}</b>
      <span className="small muted">{label}</span>
    </div>
  );
}

function StatusPill({ s }: { s: EventStatus }) {
  return <span className={`status-pill s-${s}`}>{STATUS_LABEL[s]}</span>;
}

function EventList({ events, areas, onOpen }: { events: AlertEvent[]; areas: Area[]; onOpen: (e: AlertEvent) => void }) {
  const idx = useMemo(() => areaIndex(areas), [areas]);
  if (!events.length) return <div className="glass card empty"><p style={{ margin: 0 }}>Nessun avviso in questa sezione.</p></div>;
  return (
    <div className="glass list">
      {events.map((e) => (
        <button key={e.id} className="row event-row" onClick={() => onOpen(e)}>
          <span className="tile" style={{ background: CATEGORY_META[e.category].color }}><Icon name="car" size={17} /></span>
          <span className="grow">
            <span className="title">{e.title}</span>
            <span className="detail">{e.areas.map((a) => idx.get(a.areaId)?.name ?? a.areaId).join(', ')}</span>
            <span className="detail when">{formatSpan(e.startsAt, e.endsAt)}</span>
            <span className="badges">
              <StatusPill s={e.status} />
              <span className="cat-badge">{PARKING_BAN_LABEL[e.parkingBan]}</span>
              <span className="cat-badge">v{e.version} · {e.updatedBy} · {formatStamp(e.updatedAt)}</span>
            </span>
          </span>
          <Icon name="chevron" size={16} className="chev" />
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- editor

const CHECKLIST = [
  'Ho consultato l’atto o la comunicazione ufficiale originale e il collegamento funziona',
  'Il documento riguarda Martina Franca (TA)',
  'Ho identificato la strada, il tratto esatto e la contrada/quartiere',
  'Ho inserito data e ora di inizio e fine (ora di Roma)',
  'Ho verificato che si tratti realmente di divieto di sosta (o l’ho segnato come non confermato)',
  'Ho indicato la rimozione forzata solo se scritta nell’atto, e controllato eccezioni e veicoli autorizzati',
  'L’avviso non è già presente'
];

type Form = {
  title: string; description: string; category: Category; start: string; end: string;
  parkingBan: ParkingBan; parkingBanDetails: string; removal: 'null' | 'true' | 'false';
  sourceId: string; sourceUrl: string; sourceReference: string; sourcePublished: string; areas: EventArea[];
};

function toForm(e: AlertEvent | null, sources: Source[]): Form {
  return {
    title: e?.title ?? '', description: e?.description ?? '', category: e?.category ?? 'street_washing',
    start: e ? isoToRomeLocal(e.startsAt) : '', end: e ? isoToRomeLocal(e.endsAt) : '',
    parkingBan: e?.parkingBan ?? 'not_confirmed', parkingBanDetails: e?.parkingBanDetails ?? '',
    removal: e?.removalEnforced === true ? 'true' : e?.removalEnforced === false ? 'false' : 'null',
    sourceId: e?.sourceId ?? sources.find((s) => s.type === 'official_notice')?.id ?? sources[0]?.id ?? '',
    sourceUrl: e?.sourceUrl ?? '', sourceReference: e?.sourceReference ?? '',
    sourcePublished: e?.sourcePublishedAt ? isoToRomeLocal(e.sourcePublishedAt).slice(0, 10) : '',
    areas: e?.areas ?? []
  };
}

function fromForm(f: Form) {
  const iso = (v: string) => (v ? romeLocalToIso(v) : '');
  return {
    title: f.title, description: f.description, category: f.category,
    startsAt: iso(f.start), endsAt: iso(f.end),
    parkingBan: f.parkingBan, parkingBanDetails: f.parkingBanDetails,
    removalEnforced: f.removal === 'null' ? null : f.removal === 'true',
    sourceId: f.sourceId, sourceUrl: f.sourceUrl, sourceReference: f.sourceReference,
    sourcePublishedAt: f.sourcePublished ? `${f.sourcePublished}T12:00` : '',
    areas: f.areas
  };
}

function EventEditor({ me, event, sources, areas, onClose, onChanged }: {
  me: Me; event: AlertEvent | null; sources: Source[]; areas: Area[]; onClose: () => void; onChanged: (e?: AlertEvent) => void;
}) {
  const [f, setF] = useState<Form>(() => toForm(event, sources));
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [checking, setChecking] = useState(false);
  const [checks, setChecks] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [matches, setMatches] = useState<number | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const idx = useMemo(() => areaIndex(areas), [areas]);
  const hits = useMemo(() => searchAreas(areas, q, 12), [areas, q]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const status = event?.status;
  const locked = status === 'cancelled' || status === 'expired';
  const liveEdit = status === 'verified' || status === 'published';
  const editable = !locked && can(me.role, 'edit') && (!liveEdit || can(me.role, 'review'));

  let preview: ReturnType<typeof fromForm> | null = null;
  try { preview = fromForm(f); } catch { preview = null; }
  const blockers = preview ? reviewBlockers(preview, idx) : ['Date non valide'];

  useEffect(() => {
    if (!event) return;
    api<{ followers: number }>(`/events/${event.id}/matches`).then((r) => setMatches(r.followers)).catch(() => {});
    api<{ audit: AuditRow[] }>(`/audit?entityId=${event.id}`).then((r) => setAudit(r.audit)).catch(() => {});
  }, [event]);

  const run = async (fn: () => Promise<{ event: AlertEvent }>, ok: string) => {
    setBusy(true);
    try {
      const r = await fn();
      toast(ok, 'ok');
      onChanged(r.event);
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!preview) return toast('Controlla date e orari', 'warn');
    return run(
      () => event ? api(`/events/${event.id}`, { method: 'PUT', body: preview }) : api('/events', { method: 'POST', body: preview }),
      event ? (liveEdit ? 'Avviso aggiornato: gli iscritti già avvisati riceveranno l’aggiornamento' : 'Modifiche salvate') : 'Bozza creata'
    );
  };
  const action = (a: string, body: object = {}, ok = 'Fatto') => run(() => api(`/events/${event!.id}/${a}`, { method: 'POST', body }), ok);
  const withReason = (a: string, ok: string) => {
    const reason = prompt('Motivo (visibile ai cittadini se l’avviso era pubblicato):') ?? undefined;
    if (reason === undefined) return;
    void action(a, { reason }, ok);
  };

  return (
    <Sheet title={event ? 'Avviso' : 'Nuovo avviso'} onClose={onClose}>
      <div className="stack" style={{ gap: 14 }}>
        {event && (
          <div className="badges" style={{ marginTop: 0 }}>
            <StatusPill s={event.status} />
            <span className="cat-badge">versione {event.version}</span>
            <span className="cat-badge">creato da {event.createdBy}</span>
            {event.verifiedBy && <span className="cat-badge">verificato da {event.verifiedBy}</span>}
            {matches !== null && <span className="cat-badge">{matches} iscritti interessati</span>}
          </div>
        )}

        <fieldset className="admin-form" disabled={!editable || busy}>
          <label className="field">Titolo<input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Es. Lavaggio strade Via Mercadante" /></label>
          <div className="form-grid">
            <label className="field">Categoria
              <select className="input" value={f.category} onChange={(e) => set('category', e.target.value as Category)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
              </select>
            </label>
            <label className="field">Divieto di sosta
              <select className="input" value={f.parkingBan} onChange={(e) => set('parkingBan', e.target.value as ParkingBan)}>
                {(['confirmed', 'not_confirmed', 'not_applicable'] as ParkingBan[]).map((p) => <option key={p} value={p}>{PARKING_BAN_LABEL[p]}</option>)}
              </select>
            </label>
            <label className="field">Inizio (ora di Roma)<input className="input" type="datetime-local" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label className="field">Fine (ora di Roma)<input className="input" type="datetime-local" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          {f.parkingBan === 'confirmed' && (
            <div className="note"><Icon name="info" />
              <span>Solo i divieti <b>confermati da atto ufficiale</b> generano la notifica “sposta l’auto”. Un calendario di lavaggio senza ordinanza va lasciato “non confermato”.</span>
            </div>
          )}
          <div className="form-grid">
            <label className="field">Dettagli del divieto<input className="input" value={f.parkingBanDetails} onChange={(e) => set('parkingBanDetails', e.target.value)} placeholder="Es. ambo i lati, eccetto residenti" /></label>
            <label className="field">Rimozione forzata
              <select className="input" value={f.removal} onChange={(e) => set('removal', e.target.value as Form['removal'])}>
                <option value="null">Non indicata nell’atto</option>
                <option value="true">Sì, prevista dall’atto</option>
                <option value="false">No</option>
              </select>
            </label>
          </div>
          <label className="field">Descrizione (facoltativa)<textarea className="input" rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>

          <div className="field">Vie, contrade o quartieri interessati
            {f.areas.map((a, i) => (
              <div key={a.areaId} className="area-line">
                <span className="grow">
                  <span><b>{idx.get(a.areaId)?.name ?? a.areaId}</b>
                  <span className="small muted"> · {idx.get(a.areaId) ? AREA_TYPE_LABEL[idx.get(a.areaId)!.type] : 'sconosciuta'}</span></span>
                  <input className="input" value={a.segment ?? ''} placeholder="Tratto: dal civico… al civico…, incrocio…" onChange={(e) => set('areas', f.areas.map((x, k) => (k === i ? { ...x, segment: e.target.value } : x)))} />
                </span>
                <button type="button" className="icon-btn" aria-label="Rimuovi" onClick={() => set('areas', f.areas.filter((_, k) => k !== i))}><Icon name="close" size={16} /></button>
              </div>
            ))}
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca e aggiungi via, contrada, quartiere…" />
            {q && (
              <div className="glass list flush admin-hits">
                {hits.map((a) => (
                  <button type="button" key={a.id} className="row" disabled={f.areas.some((x) => x.areaId === a.id)}
                    onClick={() => { set('areas', [...f.areas, { areaId: a.id }]); setQ(''); }}>
                    <span className="grow"><span className="title">{a.name}</span><span className="detail">{AREA_TYPE_LABEL[a.type]}{a.parentId && idx.get(a.parentId) ? ` · ${idx.get(a.parentId)!.name}` : ''}</span></span>
                    <Icon name="plus" size={16} />
                  </button>
                ))}
                {!hits.length && <div className="row static small muted">Nessun risultato: importa l’area dallo stradario ufficiale (Importa → aree).</div>}
              </div>
            )}
          </div>

          <div className="form-grid">
            <label className="field">Fonte
              <select className="input" value={f.sourceId} onChange={(e) => set('sourceId', e.target.value)}>
                {sources.filter((s) => s.active || s.id === f.sourceId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="field">Estremi dell’atto<input className="input" value={f.sourceReference} onChange={(e) => set('sourceReference', e.target.value)} placeholder="Ord. n. 123 del 10/12/2026" /></label>
            <label className="field">Link all’atto<input className="input" type="url" value={f.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://…" /></label>
            <label className="field">Data di pubblicazione dell’atto<input className="input" type="date" value={f.sourcePublished} onChange={(e) => set('sourcePublished', e.target.value)} /></label>
          </div>
        </fieldset>

        {blockers.length > 0 && editable && (
          <div className="note"><Icon name="info" /><span><b>Per mandarlo in verifica manca:</b> {blockers.join(' · ')}</span></div>
        )}

        <div className="btn-row" style={{ marginTop: 0 }}>
          {editable && <button className="btn" disabled={busy} onClick={() => void save()}>{event ? 'Salva modifiche' : 'Crea bozza'}</button>}
          {event && can(me.role, 'edit') && (status === 'draft' || status === 'rejected') && (
            <button className="btn tinted" disabled={busy || blockers.length > 0} onClick={() => void action('submit', {}, 'Inviato in verifica')}>Manda in verifica</button>
          )}
          {event && can(me.role, 'review') && status === 'needs_review' && (
            <button className="btn tinted" disabled={busy} onClick={() => setChecking(true)}>Verifica…</button>
          )}
          {event && can(me.role, 'review') && status === 'verified' && (
            <button className="btn tinted" disabled={busy} onClick={() => void action('publish', {}, 'Pubblicato: le notifiche partiranno secondo gli anticipi')}>Pubblica</button>
          )}
          {event && can(me.role, 'review') && (status === 'needs_review' || status === 'verified') && (
            <button className="btn plain" disabled={busy} onClick={() => withReason('reject', 'Avviso respinto')}>Respingi</button>
          )}
          {event && can(me.role, 'review') && (status === 'published' || status === 'verified') && (
            <button className="btn plain danger" disabled={busy} onClick={() => withReason('cancel', 'Avviso annullato: chi era stato avvisato riceverà l’annullamento')}>Annulla avviso</button>
          )}
          {event && can(me.role, 'edit') && (status === 'rejected' || status === 'needs_review') && (
            <button className="btn plain" disabled={busy} onClick={() => void action('reopen', {}, 'Riportato in bozza')}>Riporta in bozza</button>
          )}
        </div>
        {liveEdit && editable && (
          <p className="small muted" style={{ margin: 0 }}>Se cambi date, orari, aree, categoria o divieto, la versione sale e chi era già stato avvisato riceve un aggiornamento.</p>
        )}

        {audit.length > 0 && (
          <>
            <div className="section-label" style={{ margin: 0 }}>Registro</div>
            <div className="glass list flush">
              {audit.map((a) => (
                <div key={a.id} className="row static small">
                  <span className="grow">{formatStamp(a.at)} · <b>{a.actor}</b> · {a.action}{a.after?.status ? ` → ${STATUS_LABEL[a.after.status as EventStatus] ?? a.after.status}` : ''}{a.after?.reason ? ` (${a.after.reason})` : ''}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {checking && event && (
        <Sheet title="Checklist di verifica" onClose={() => setChecking(false)}>
          <p className="small muted" style={{ marginTop: 0 }}>Conferma ogni punto. La verifica viene registrata a nome di {me.name}.</p>
          <div className="glass list flush">
            {CHECKLIST.map((c, i) => (
              <label key={c} className="row check-row">
                <input type="checkbox" checked={checks[i]} onChange={(e) => setChecks(checks.map((x, k) => (k === i ? e.target.checked : x)))} />
                <span className="grow">{c}</span>
              </label>
            ))}
          </div>
          <button
            className="btn block"
            style={{ marginTop: 14 }}
            disabled={busy || checks.some((x) => !x)}
            onClick={() => {
              setChecking(false);
              void action('verify', { checklist: Object.fromEntries(CHECKLIST.map((_, i) => [`c${i}`, checks[i]])) }, 'Avviso verificato');
            }}
          >
            Confermo: avviso verificato
          </button>
        </Sheet>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- import

const TEMPLATES: Record<'eventi' | 'aree' | 'fonti', { file: string; help: ReactNode }> = {
  eventi: {
    file: '/ecoalert/eventi.csv',
    help: <>Ogni riga diventa una <b>bozza</b> (o “da verificare” se completa): niente viene pubblicato in automatico. In <code>area_official_code</code> metti il codice o il nome della via/contrada; più aree separate da <code>|</code>. Date ISO con offset o ora locale di Roma (<code>2026-12-20 06:00</code>).</>
  },
  aree: {
    file: '/ecoalert/aree.csv',
    help: <>Aggiunge vie, contrade e settori dallo stradario ufficiale. <code>area_type</code>: street, district, contrada, sector, market_area, other. Alias separati da <code>|</code>. Solo amministratori.</>
  },
  fonti: {
    file: '/ecoalert/fonti.csv',
    help: <>Registro delle fonti. <code>source_type</code>: municipality, operator, official_notice, open_data, manual, other.</>
  }
};

function ImportPanel({ me, onDone }: { me: Me; onDone: () => void }) {
  const [kind, setKind] = useState<'eventi' | 'aree' | 'fonti'>('eventi');
  const [csv, setCsv] = useState('');
  const [report, setReport] = useState<{ row: number; ok: boolean; message: string }[] | null>(null);
  const [busy, setBusy] = useState(false);

  const readFile = (file?: File) => {
    if (!file) return;
    if (file.size > 512_000) return toast('File troppo grande (max 500 KB)', 'warn');
    if (!/\.(csv|txt)$/i.test(file.name)) return toast('Carica un file .csv in UTF-8', 'warn');
    void file.text().then(setCsv);
  };
  const go = async () => {
    setBusy(true);
    try {
      const r = await api<{ report: { row: number; ok: boolean; message: string }[] }>(`/imports/${kind}`, { method: 'POST', body: { csv } });
      setReport(r.report);
      toast(`${r.report.filter((x) => x.ok).length} righe importate, ${r.report.filter((x) => !x.ok).length} scartate`, 'ok');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setBusy(false);
    }
  };

  if (!can(me.role, 'edit')) return <div className="note"><Icon name="info" /><span>Il tuo ruolo non può importare dati.</span></div>;
  return (
    <div className="glass card stack" style={{ gap: 12 }}>
      <div className="segmented" role="group" aria-label="Tipo di file">
        {(['eventi', 'aree', 'fonti'] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setReport(null); }}>{k[0].toUpperCase() + k.slice(1)}</button>
        ))}
      </div>
      <p className="small" style={{ margin: 0 }}>{TEMPLATES[kind].help} <a href={TEMPLATES[kind].file} download>Scarica il modello CSV</a></p>
      <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} />
      <textarea className="input mono" rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="…oppure incolla qui il contenuto CSV" />
      <button className="btn" disabled={busy || !csv.trim() || (kind === 'aree' && !can(me.role, 'manage'))} onClick={() => void go()}>Importa</button>
      {report && (
        <div className="glass list flush">
          {report.map((r) => (
            <div key={r.row} className="row static small">
              <Icon name={r.ok ? 'check' : 'close'} size={16} style={{ color: r.ok ? 'var(--green)' : 'var(--red)' }} />
              <span className="grow">Riga {r.row}: {r.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- fonti e registro

function SourcesPanel({ me, sources, onDone }: { me: Me; sources: Source[]; onDone: () => void }) {
  const [f, setF] = useState({ name: '', type: 'official_notice' as SourceType, url: '', contactEmail: '', reuseTerms: '', notes: '' });
  const add = async () => {
    try {
      await api('/sources', { method: 'POST', body: f });
      toast('Fonte aggiunta', 'ok');
      setF({ ...f, name: '', url: '', contactEmail: '', reuseTerms: '', notes: '' });
      onDone();
    } catch (e) {
      toast((e as Error).message, 'warn');
    }
  };
  return (
    <div className="cols">
      <div className="glass list">
        {sources.map((s) => (
          <div key={s.id} className="row static">
            <Tile icon="shield" color="var(--navy)" />
            <span className="grow">
              <span className="title">{s.name}</span>
              <span className="detail">{SOURCE_TYPE_LABEL[s.type]}{s.contactEmail ? ` · ${s.contactEmail}` : ''}{s.checkedAt ? ` · verificata ${formatStamp(s.checkedAt)}` : ''}</span>
              {s.url && <a className="small" href={s.url} target="_blank" rel="noreferrer noopener">{s.url}</a>}
            </span>
          </div>
        ))}
      </div>
      {can(me.role, 'edit') && (
        <form className="glass card stack admin-form" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <h3 style={{ margin: 0 }}>Nuova fonte</h3>
          <label className="field">Nome<input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field">Tipo
            <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as SourceType })}>
              {Object.entries(SOURCE_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="field">Link<input className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
          <label className="field">Email di contatto<input className="input" type="email" value={f.contactEmail} onChange={(e) => setF({ ...f, contactEmail: e.target.value })} /></label>
          <label className="field">Condizioni di riutilizzo<input className="input" value={f.reuseTerms} onChange={(e) => setF({ ...f, reuseTerms: e.target.value })} /></label>
          <button className="btn">Aggiungi fonte</button>
        </form>
      )}
    </div>
  );
}

function AuditPanel() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  useEffect(() => void api<{ audit: AuditRow[] }>('/audit').then((r) => setRows(r.audit)).catch((e) => toast((e as Error).message, 'warn')), []);
  if (!rows) return <p className="muted">Carico…</p>;
  return (
    <div className="glass list flush">
      {rows.map((a) => (
        <div key={a.id} className="row static small">
          <span className="grow">
            {formatStamp(a.at)} · <b>{a.actor}</b> · {a.action} · {a.entity}
            {a.after?.status ? ` → ${STATUS_LABEL[a.after.status as EventStatus] ?? a.after.status}` : ''}
            {a.after?.reason ? ` (${a.after.reason})` : ''}
          </span>
        </div>
      ))}
      {!rows.length && <div className="row static small muted">Nessuna operazione registrata.</div>}
    </div>
  );
}
