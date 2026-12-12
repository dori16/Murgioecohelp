import { useEffect, useMemo, useState } from 'react';
import {
  ADVANCES, ADVANCE_LABEL, AREA_TYPE_LABEL, CATEGORIES, CATEGORY_META, PARKING_BAN_LABEL,
  areaIndex, eventTouches, formatSpan, formatStamp, norm, searchAreas,
  type Area, type PublicEvent
} from '../lib/ecoalert.ts';
import { forgetMe, setEcoPrefs, syncFollow, useAreas, useEcoPrefs, useEvents } from '../lib/ecoalertClient.ts';
import { detectSupport } from '../lib/notify.ts';
import { getPrefs } from '../lib/prefs.ts';
import { useInstall } from '../lib/install.ts';
import { Icon } from '../components/Icon.tsx';
import { Sheet, Switch, Tile, toast } from '../components/ui.tsx';

// ---------------------------------------------------------------- avviso

export function BanBadge({ e }: { e: Pick<PublicEvent, 'parkingBan' | 'status'> }) {
  if (e.status === 'cancelled') return <span className="ban-badge cancelled">Annullato</span>;
  if (e.parkingBan === 'confirmed') return <span className="ban-badge confirmed"><Icon name="car" size={13} /> Divieto di sosta</span>;
  if (e.parkingBan === 'not_confirmed') return <span className="ban-badge unconfirmed">Divieto non confermato</span>;
  return <span className="ban-badge info">Informativo</span>;
}

function where(e: PublicEvent, idx: Map<string, Area>, max = 2): string {
  const names = e.areas.map((a) => idx.get(a.areaId)?.name ?? 'Area non più in elenco');
  return names.slice(0, max).join(', ') + (names.length > max ? ` e altre ${names.length - max}` : '');
}

export function EventRow({ e, idx, onOpen }: { e: PublicEvent; idx: Map<string, Area>; onOpen: () => void }) {
  const meta = CATEGORY_META[e.category];
  return (
    <button className={`row event-row${e.status === 'cancelled' ? ' is-cancelled' : ''}`} onClick={onOpen}>
      <span className="tile" style={{ background: meta.color }}><Icon name="car" size={17} /></span>
      <span className="grow">
        <span className="title">{e.title}</span>
        <span className="detail">{where(e, idx)}</span>
        <span className="detail when">{formatSpan(e.startsAt, e.endsAt)}</span>
        <span className="badges"><BanBadge e={e} /><span className="cat-badge">{meta.short}</span></span>
      </span>
      <Icon name="chevron" size={16} className="chev" />
    </button>
  );
}

export function EventDetail({ e, idx, onClose }: { e: PublicEvent; idx: Map<string, Area>; onClose: () => void }) {
  const meta = CATEGORY_META[e.category];
  return (
    <Sheet title={meta.label} onClose={onClose}>
      <div className="stack" style={{ gap: 14 }}>
        <div>
          <div className="badges" style={{ marginBottom: 8 }}><BanBadge e={e} /></div>
          <h2 style={{ margin: 0, fontSize: 22 }}>{e.title}</h2>
          {e.description && <p className="muted" style={{ margin: '6px 0 0' }}>{e.description}</p>}
        </div>

        {e.status === 'cancelled' && (
          <div className="note red"><Icon name="info" /><span><b>Avviso annullato</b>{e.cancelReason ? `: ${e.cancelReason}` : '.'}</span></div>
        )}
        {e.parkingBan === 'not_confirmed' && e.status !== 'cancelled' && (
          <div className="note"><Icon name="info" />
            <span>La fonte non conferma un divieto di sosta per questo intervento: è un’informazione di servizio. Controlla sempre la segnaletica sul posto.</span>
          </div>
        )}

        <div className="glass list">
          <div className="row static">
            <Tile icon="clock" color="var(--blue)" />
            <span className="grow"><span className="title">Quando</span><span className="detail">{formatSpan(e.startsAt, e.endsAt)}</span></span>
          </div>
          {e.areas.map((a) => {
            const area = idx.get(a.areaId);
            return (
              <div className="row static" key={a.areaId}>
                <Tile icon="pin" color="var(--orange)" />
                <span className="grow">
                  <span className="title">{area?.name ?? 'Area non più in elenco'}</span>
                  <span className="detail">
                    {area ? AREA_TYPE_LABEL[area.type] : ''}
                    {area?.parentId && idx.get(area.parentId) ? ` · ${idx.get(area.parentId)!.name}` : ''}
                    {a.segment ? ` · Tratto: ${a.segment}` : ''}
                  </span>
                </span>
              </div>
            );
          })}
          <div className="row static">
            <Tile icon="car" color={e.parkingBan === 'confirmed' ? 'var(--red)' : 'var(--label-3)'} />
            <span className="grow">
              <span className="title">{PARKING_BAN_LABEL[e.parkingBan]}</span>
              <span className="detail">
                {e.parkingBanDetails ?? (e.parkingBan === 'confirmed' ? 'Come da atto indicato nella fonte' : '—')}
                {e.removalEnforced === true && ' · Rimozione forzata prevista'}
                {e.removalEnforced === false && ' · Rimozione forzata non prevista'}
              </span>
            </span>
          </div>
        </div>

        <div className="section-label" style={{ margin: 0 }}>Fonte ufficiale</div>
        <div className="glass list">
          <div className="row static">
            <Tile icon="shield" color="var(--navy)" />
            <span className="grow">
              <span className="title">{e.source?.name ?? 'Fonte'}</span>
              <span className="detail">
                {e.sourceReference ?? 'Atto non numerato'}
                {e.sourcePublishedAt && ` · pubblicato il ${formatStamp(e.sourcePublishedAt)}`}
              </span>
            </span>
          </div>
          {(e.sourceUrl || e.source?.url) && (
            <a className="row" href={e.sourceUrl ?? e.source!.url} target="_blank" rel="noreferrer noopener">
              <Tile icon="external" color="var(--blue)" />
              <span className="grow"><span className="title">{e.sourceUrl ? 'Apri l’atto' : 'Apri la pagina della fonte'}</span></span>
              <Icon name="chevron" size={16} className="chev" />
            </a>
          )}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Verificato {e.verifiedAt ? `il ${formatStamp(e.verifiedAt)}` : ''} · ultimo aggiornamento {formatStamp(e.updatedAt)}
          {e.version > 1 && ` · versione ${e.version}`}. Fanno fede l’atto ufficiale e la segnaletica sul posto.
        </p>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- scelta aree

function AreaPicker({ areas, chosen, onAdd, onClose }: { areas: Area[]; chosen: string[]; onAdd: (a: Area) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => searchAreas(areas.filter((a) => a.id !== 'mf:tutto'), q), [areas, q]);
  const idx = useMemo(() => areaIndex(areas), [areas]);
  const prefs = getPrefs();
  const suggestions = useMemo(() => {
    const out: Area[] = [];
    if (prefs.street) {
      const m = areas.find((a) => a.parentId === `q:${prefs.zoneId}` && norm(a.name) === norm(prefs.street!));
      if (m) out.push(m);
    }
    const district = idx.get(`q:${prefs.zoneId}`);
    if (district) out.push(district);
    return out.filter((a) => !chosen.includes(a.id));
  }, [areas, idx, chosen, prefs.street, prefs.zoneId]);
  const list = q ? hits : suggestions;

  return (
    <Sheet title="Aggiungi una zona" onClose={onClose}>
      <label className="search">
        <Icon name="search" size={18} />
        <span className="sr-only">Cerca via, contrada o quartiere</span>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Via, contrada, quartiere…" autoComplete="off" enterKeyHint="search" />
        {q && <button onClick={() => setQ('')} aria-label="Cancella"><Icon name="close" size={16} /></button>}
      </label>
      {!q && suggestions.length > 0 && <div className="section-label" style={{ margin: '4px 4px 0' }}>Dalla tua via salvata</div>}
      {list.length ? (
        <div className="glass list flush">
          {list.map((a) => {
            const on = chosen.includes(a.id);
            return (
              <button key={a.id} className="row" disabled={on} onClick={() => onAdd(a)}>
                <span className="grow">
                  <span className="title">{a.name}</span>
                  <span className="detail">{AREA_TYPE_LABEL[a.type]}{a.parentId && idx.get(a.parentId) ? ` · ${idx.get(a.parentId)!.name}` : ''}</span>
                </span>
                <Icon name={on ? 'check' : 'plus'} style={{ color: 'var(--blue)' }} />
              </button>
            );
          })}
        </div>
      ) : q ? (
        <div className="note blue"><Icon name="info" />
          <span>Non trovo “{q}” nello stradario. Puoi seguire il quartiere o la contrada più vicina: lo stradario si amplia man mano che arrivano gli elenchi ufficiali del Comune.</span>
        </div>
      ) : null}
      <p className="small muted" style={{ margin: '4px' }}>
        Seguendo una <b>via</b> ricevi gli avvisi di quella via e quelli che riguardano il suo intero quartiere.
        Seguendo un <b>quartiere</b> ricevi solo gli avvisi indicati per tutto il quartiere: per le singole vie aggiungi la via.
      </p>
    </Sheet>
  );
}

// ---------------------------------------------------------------- vista

export function EcoAlertView({ openId }: { openId?: string | null }) {
  const prefs = useEcoPrefs();
  const areas = useAreas();
  const idx = useMemo(() => areaIndex(areas), [areas]);
  const { events, updatedAt, offline, loading, reload } = useEvents();
  const [scope, setScope] = useState<'mine' | 'all'>(prefs.areas.length ? 'mine' : 'all');
  const [open, setOpen] = useState<PublicEvent | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const install = useInstall();
  const support = detectSupport();

  // apertura diretta dalla notifica: /?tab=sosta&avviso=ID
  useEffect(() => {
    if (!openId) return;
    const e = events.find((x) => x.id === openId);
    if (e) setOpen(e);
    else if (!loading)
      void fetch(`/api/ecoalert/events/${encodeURIComponent(openId)}`).then(async (r) => r.ok && setOpen(((await r.json()) as { event: PublicEvent }).event)).catch(() => {});
  }, [openId, events, loading]);

  const shown = useMemo(
    () => (scope === 'mine' ? events.filter((e) => eventTouches(e, prefs.areas, idx)) : events),
    [events, scope, prefs.areas, idx]
  );

  const persist = async (askPermission = false) => {
    setBusy(true);
    const r = await syncFollow(askPermission);
    setBusy(false);
    return r;
  };

  const addArea = (a: Area) => {
    setEcoPrefs((p) => ({ areas: [...p.areas, a.id].slice(0, 20) }));
    setPicking(false);
    setScope('mine');
    toast(`${a.name} aggiunta`, 'ok');
    void persist();
  };
  const removeArea = (id: string) => {
    setEcoPrefs((p) => ({ areas: p.areas.filter((x) => x !== id) }));
    void persist();
  };

  const toggleNotify = async (on: boolean) => {
    if (on && !prefs.areas.length) return toast('Aggiungi prima una via o una contrada da seguire', 'warn');
    if (on && support.ios && !support.standalone) {
      toast('Su iPhone le notifiche arrivano solo dall’app aggiunta alla schermata Home', 'warn');
      return install.open();
    }
    setEcoPrefs({ enabled: on });
    const r = await persist(on);
    if (r === 'denied') toast('Notifiche bloccate: riattivale dalle impostazioni del browser', 'warn');
    else if (r === 'offline') toast('Salvato sul telefono: lo invio al server appena torni online', 'warn');
    else if (on && r === 'no-push') toast('Questo browser non riceve notifiche push: controlla gli avvisi da qui', 'warn');
    else toast(on ? 'Avvisi EcoAlert attivi' : 'Avvisi EcoAlert disattivati', 'ok');
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const changeCategories = (c: (typeof CATEGORIES)[number]) => {
    const next = toggle(prefs.categories, c);
    if (!next.length) return toast('Lascia almeno una categoria', 'warn');
    setEcoPrefs({ categories: next });
    void persist();
  };
  const changeAdvances = (a: number) => {
    const next = toggle(prefs.advances, a).sort((x, y) => y - x);
    if (!next.length) return toast('Lascia almeno un anticipo', 'warn');
    setEcoPrefs({ advances: next });
    void persist();
  };

  const erase = async () => {
    if (!confirm('Cancellare zone seguite, preferenze e iscrizione EcoAlert da questo dispositivo e dal server?')) return;
    await forgetMe();
    toast('Dati EcoAlert cancellati', 'ok');
  };

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">Sosta</h1>
        <p className="page-sub">EcoAlert · divieti temporanei di sosta a Martina Franca, solo da fonti ufficiali verificate</p>
      </div>

      {!prefs.intro && (
        <div className="glass card">
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Tile icon="car" color="var(--red)" size={20} />
            <div>
              <h2 style={{ margin: 0 }}>Evita la multa (e il carro attrezzi)</h2>
              <p style={{ margin: '6px 0 0' }}>
                Scegli le vie o le contrade dove lasci l’auto: ti avvisiamo prima di lavaggi strade, mercati, sagre,
                processioni e lavori con <b>divieto di sosta confermato da un atto ufficiale</b>. Ogni avviso è controllato da
                un operatore del CAN e riporta la fonte.
              </p>
            </div>
          </div>
          <ul className="small muted" style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Nessun account: sul server salviamo solo le zone scelte e l’indirizzo tecnico per le notifiche.</li>
            <li>Non usiamo la tua posizione e puoi cancellare tutto quando vuoi.</li>
            <li>La copertura cresce man mano che arrivano gli atti: fanno sempre fede ordinanze e segnaletica sul posto.</li>
          </ul>
          <div className="btn-row">
            <button className="btn" onClick={() => { setEcoPrefs({ intro: true }); setPicking(true); }}>
              <Icon name="plus" size={18} /> Scegli la tua via
            </button>
            <button className="btn plain" onClick={() => setEcoPrefs({ intro: true })}>Guarda solo gli avvisi</button>
          </div>
        </div>
      )}

      <div className="cols">
        <div className="stack">
          <div className="segmented" role="group" aria-label="Quali avvisi">
            <button aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>Le mie zone</button>
            <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Tutta la città</button>
          </div>

          {offline && (
            <div className="note"><Icon name="info" />
              <span>Sei offline: questi avvisi sono aggiornati al {updatedAt ? formatStamp(updatedAt) : '—'}.</span>
            </div>
          )}

          {shown.length ? (
            <div className="glass list">
              {shown.map((e) => <EventRow key={e.id} e={e} idx={idx} onOpen={() => setOpen(e)} />)}
            </div>
          ) : (
            <div className="glass card empty">
              <Icon name="car" size={30} />
              <h3 style={{ margin: '8px 0 4px' }}>
                {loading ? 'Carico gli avvisi…' : scope === 'mine' && prefs.areas.length ? 'Nessun divieto nelle tue zone' : scope === 'mine' ? 'Nessuna zona seguita' : 'Nessun avviso in programma'}
              </h3>
              <p className="small muted" style={{ margin: 0 }}>
                {scope === 'mine' && !prefs.areas.length
                  ? 'Aggiungi una via o una contrada per vedere solo ciò che ti riguarda.'
                  : 'Pubblichiamo un avviso solo dopo aver verificato l’atto ufficiale. Controlla comunque la segnaletica.'}
              </p>
              {!loading && <button className="btn plain sm" style={{ marginTop: 10 }} onClick={reload}><Icon name="refresh" size={16} /> Aggiorna</button>}
            </div>
          )}
          {updatedAt && !offline && <p className="small muted" style={{ margin: '0 4px' }}>Aggiornato al {formatStamp(updatedAt)}</p>}
        </div>

        <div className="stack">
          <div className="section-label">Le mie zone</div>
          <div className="glass list">
            {prefs.areas.map((id) => {
              const a = idx.get(id);
              return (
                <div key={id} className="row static">
                  <Tile icon="pin" color="var(--orange)" />
                  <span className="grow">
                    <span className="title">{a?.name ?? 'Zona non più in elenco'}</span>
                    <span className="detail">{a ? AREA_TYPE_LABEL[a.type] : ''}{a?.parentId && idx.get(a.parentId) ? ` · ${idx.get(a.parentId)!.name}` : ''}</span>
                  </span>
                  <button className="icon-btn" aria-label={`Smetti di seguire ${a?.name ?? 'zona'}`} onClick={() => removeArea(id)}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
              );
            })}
            <button className="row" onClick={() => setPicking(true)} disabled={prefs.areas.length >= 20}>
              <Tile icon="plus" color="var(--blue)" />
              <span className="grow"><span className="title" style={{ color: 'var(--blue)' }}>Aggiungi via, contrada o quartiere</span></span>
            </button>
          </div>

          <div className="section-label">Notifiche</div>
          <div className="glass card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0 }}>Avvisami dei divieti</h3>
                <p className="small muted" style={{ margin: '2px 0 0' }}>Solo per le tue zone e solo con divieto confermato.</p>
              </div>
              <Switch checked={prefs.enabled} onChange={(v) => void toggleNotify(v)} label="Avvisi EcoAlert" />
            </div>
            {prefs.enabled && (
              <>
                <div className="field" style={{ marginTop: 14 }}>
                  Quando
                  <div className="chips wrap">
                    {ADVANCES.map((a) => (
                      <button key={a} className="chip" aria-pressed={prefs.advances.includes(a)} onClick={() => changeAdvances(a)} disabled={busy}>
                        {ADVANCE_LABEL[a]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field" style={{ marginTop: 12 }}>
                  Per cosa
                  <div className="chips wrap">
                    {CATEGORIES.map((c) => (
                      <button key={c} className="chip" aria-pressed={prefs.categories.includes(c)} onClick={() => changeCategories(c)} disabled={busy}>
                        {CATEGORY_META[c].label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="small muted" style={{ margin: '10px 0 0' }}>
                  Se un avviso viene pubblicato all’ultimo momento ricevi una sola notifica. Se cambia o viene annullato, ti avvisiamo di nuovo.
                </p>
              </>
            )}
            {support.ios && !support.standalone && (
              <div className="note blue" style={{ marginTop: 12 }}><Icon name="info" />
                <span>Su iPhone le notifiche funzionano solo con l’app aggiunta alla schermata Home. <button className="linklike" onClick={install.open}>Mostrami come</button></span>
              </div>
            )}
          </div>

          <details className="glass card disclosure">
            <summary>Come funziona e quali dati usiamo</summary>
            <div className="small" style={{ lineHeight: 1.6 }}>
              <p><b>Chi gestisce il servizio.</b> Corpo Ambientale Nazionale – sezione di Martina Franca, all’interno di Murgio Eco-Helper.</p>
              <p><b>Da dove vengono gli avvisi.</b> Ordinanze e atti del Comune di Martina Franca, comunicazioni del gestore GIAL Ambiente e altre fonti ufficiali. Un operatore controlla strada, tratto, date, orari e divieto prima di pubblicare. Un calendario di lavaggio o spazzamento senza ordinanza non viene mai presentato come divieto.</p>
              <p><b>Dati trattati.</b> Le zone che scegli, le preferenze di notifica e l’indirizzo tecnico che il browser fornisce per le notifiche push. Niente nome, email o posizione GPS. Le notifiche non contengono dati personali.</p>
              <p><b>Revoca.</b> Spegni l’interruttore per smettere di ricevere notifiche, oppure cancella tutto qui sotto.</p>
              <p><b>Limiti.</b> EcoAlert non sostituisce la segnaletica e non garantisce di ricevere ogni avviso (il telefono può essere spento, la rete assente, l’atto pubblicato tardi).</p>
              <button className="btn plain sm danger" onClick={() => void erase()}><Icon name="bin" size={16} /> Cancella i miei dati EcoAlert</button>
            </div>
          </details>
        </div>
      </div>

      {picking && <AreaPicker areas={areas} chosen={prefs.areas} onAdd={addArea} onClose={() => setPicking(false)} />}
      {open && <EventDetail e={open} idx={idx} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- riquadro in "Oggi"

/** Mostra il prossimo divieto confermato nelle zone seguite, se inizia entro 3 giorni. */
export function UpcomingBanCard({ onOpen }: { onOpen: () => void }) {
  const prefs = useEcoPrefs();
  const areas = useAreas();
  const idx = useMemo(() => areaIndex(areas), [areas]);
  const { events } = useEvents();
  const next = useMemo(() => {
    const t = Date.now();
    return events.find(
      (e) => e.status === 'published' && e.parkingBan === 'confirmed' && new Date(e.endsAt).getTime() > t &&
        new Date(e.startsAt).getTime() < t + 3 * 86400_000 && eventTouches(e, prefs.areas, idx)
    );
  }, [events, prefs.areas, idx]);
  if (!next) return null;
  return (
    <button className="glass card today-alert" onClick={onOpen}>
      <Tile icon="car" color="var(--red)" size={20} />
      <span className="grow">
        <span className="small" style={{ color: 'var(--red)', fontWeight: 600 }}>Divieto di sosta nella tua zona</span>
        <h3 style={{ margin: '2px 0' }}>{next.title}</h3>
        <span className="small muted" style={{ display: 'block' }}>{where(next, idx)} · {formatSpan(next.startsAt, next.endsAt)}</span>
      </span>
      <Icon name="chevron" size={16} style={{ color: 'var(--label-3)', marginTop: 4 }} />
    </button>
  );
}
