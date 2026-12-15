import { useEffect, useMemo, useState } from 'react';
import { MercatoCard } from '../components/MercatoCard.tsx';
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
import { t } from '../lib/i18n.ts';

// ---------------------------------------------------------------- avviso

export function BanBadge({ e }: { e: Pick<PublicEvent, 'parkingBan' | 'status'> }) {
  if (e.status === 'cancelled') return <span className="ban-badge cancelled">{t('Annullato')}</span>;
  if (e.parkingBan === 'confirmed') return <span className="ban-badge confirmed"><Icon name="car" size={13} /> {t('Divieto di sosta')}</span>;
  if (e.parkingBan === 'not_confirmed') return <span className="ban-badge unconfirmed">{t('Divieto non confermato')}</span>;
  return <span className="ban-badge info">{t('Informativo')}</span>;
}

function where(e: PublicEvent, idx: Map<string, Area>, max = 2): string {
  const names = e.areas.map((a) => idx.get(a.areaId)?.name ?? t('Area non più in elenco'));
  return names.slice(0, max).join(', ') + (names.length > max ? ' ' + t('e altre {n}', { n: names.length - max }) : '');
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
        <span className="badges"><BanBadge e={e} /><span className="cat-badge">{t(meta.short)}</span></span>
      </span>
      <Icon name="chevron" size={16} className="chev" />
    </button>
  );
}

export function EventDetail({ e, idx, onClose }: { e: PublicEvent; idx: Map<string, Area>; onClose: () => void }) {
  const meta = CATEGORY_META[e.category];
  return (
    <Sheet title={t(meta.label)} onClose={onClose}>
      <div className="stack" style={{ gap: 14 }}>
        <div>
          <div className="badges" style={{ marginBottom: 8 }}><BanBadge e={e} /></div>
          <h2 style={{ margin: 0, fontSize: 22 }}>{e.title}</h2>
          {e.description && <p className="muted" style={{ margin: '6px 0 0' }}>{e.description}</p>}
        </div>

        {e.status === 'cancelled' && (
          <div className="note red"><Icon name="info" /><span><b>{t('Avviso annullato')}</b>{e.cancelReason ? `: ${e.cancelReason}` : '.'}</span></div>
        )}
        {e.parkingBan === 'not_confirmed' && e.status !== 'cancelled' && (
          <div className="note"><Icon name="info" />
            <span>{t('La fonte non conferma un divieto di sosta per questo intervento: è un’informazione di servizio. Controlla sempre la segnaletica sul posto.')}</span>
          </div>
        )}

        <div className="glass list">
          <div className="row static">
            <Tile icon="clock" color="var(--blue)" />
            <span className="grow"><span className="title">{t('Quando')}</span><span className="detail">{formatSpan(e.startsAt, e.endsAt)}</span></span>
          </div>
          {e.areas.map((a) => {
            const area = idx.get(a.areaId);
            return (
              <div className="row static" key={a.areaId}>
                <Tile icon="pin" color="var(--orange)" />
                <span className="grow">
                  <span className="title">{area?.name ?? t('Area non più in elenco')}</span>
                  <span className="detail">
                    {area ? t(AREA_TYPE_LABEL[area.type]) : ''}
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
              <span className="title">{t(PARKING_BAN_LABEL[e.parkingBan])}</span>
              <span className="detail">
                {e.parkingBanDetails ?? (e.parkingBan === 'confirmed' ? t('Come da atto indicato nella fonte') : '—')}
                {e.removalEnforced === true && ' · ' + t('Rimozione forzata prevista')}
                {e.removalEnforced === false && ' · ' + t('Rimozione forzata non prevista')}
              </span>
            </span>
          </div>
        </div>

        <div className="section-label" style={{ margin: 0 }}>{t('Fonte ufficiale')}</div>
        <div className="glass list">
          <div className="row static">
            <Tile icon="shield" color="var(--navy)" />
            <span className="grow">
              <span className="title">{e.source?.name ?? t('Fonte')}</span>
              <span className="detail">
                {e.sourceReference ?? t('Atto non numerato')}
                {e.sourcePublishedAt && ' · ' + t('pubblicato il {d}', { d: formatStamp(e.sourcePublishedAt) })}
              </span>
            </span>
          </div>
          {(e.sourceUrl || e.source?.url) && (
            <a className="row" href={e.sourceUrl ?? e.source!.url} target="_blank" rel="noreferrer noopener">
              <Tile icon="external" color="var(--blue)" />
              <span className="grow"><span className="title">{e.sourceUrl ? t('Apri l’atto') : t('Apri la pagina della fonte')}</span></span>
              <Icon name="chevron" size={16} className="chev" />
            </a>
          )}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {e.verifiedAt ? t('Verificato il {d}', { d: formatStamp(e.verifiedAt) }) : t('Verificato')} · {t('ultimo aggiornamento {d}', { d: formatStamp(e.updatedAt) })}
          {e.version > 1 && ' · ' + t('versione {n}', { n: e.version })}. {t('Fanno fede l’atto ufficiale e la segnaletica sul posto.')}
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
    <Sheet title={t('Aggiungi una zona')} onClose={onClose}>
      <label className="search">
        <Icon name="search" size={18} />
        <span className="sr-only">{t('Cerca via, contrada o quartiere')}</span>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Via, contrada, quartiere…')} autoComplete="off" enterKeyHint="search" />
        {q && <button onClick={() => setQ('')} aria-label={t('Cancella')}><Icon name="close" size={16} /></button>}
      </label>
      {!q && suggestions.length > 0 && <div className="section-label" style={{ margin: '4px 4px 0' }}>{t('Dalla tua via salvata')}</div>}
      {list.length ? (
        <div className="glass list flush">
          {list.map((a) => {
            const on = chosen.includes(a.id);
            return (
              <button key={a.id} className="row" disabled={on} onClick={() => onAdd(a)}>
                <span className="grow">
                  <span className="title">{a.name}</span>
                  <span className="detail">{t(AREA_TYPE_LABEL[a.type])}{a.parentId && idx.get(a.parentId) ? ` · ${idx.get(a.parentId)!.name}` : ''}</span>
                </span>
                <Icon name={on ? 'check' : 'plus'} style={{ color: 'var(--blue)' }} />
              </button>
            );
          })}
        </div>
      ) : q ? (
        <div className="note blue"><Icon name="info" />
          <span>{t('Non trovo “{q}” nello stradario. Puoi seguire il quartiere o la contrada più vicina: lo stradario si amplia man mano che arrivano gli elenchi ufficiali del Comune.', { q })}</span>
        </div>
      ) : null}
      <p className="small muted" style={{ margin: '4px' }}>
        {t('Seguendo una via ricevi gli avvisi di quella via e quelli che riguardano il suo intero quartiere. Seguendo un quartiere ricevi solo gli avvisi indicati per tutto il quartiere: per le singole vie aggiungi la via.')}
      </p>
    </Sheet>
  );
}

// ---------------------------------------------------------------- vista

export function EcoAlertView({ openId, onMarketMap }: { openId?: string | null; onMarketMap: () => void }) {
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
    toast(t('{n} aggiunta', { n: a.name }), 'ok');
    void persist();
  };
  const removeArea = (id: string) => {
    setEcoPrefs((p) => ({ areas: p.areas.filter((x) => x !== id) }));
    void persist();
  };

  const toggleNotify = async (on: boolean) => {
    if (on && !prefs.areas.length) return toast(t('Aggiungi prima una via o una contrada da seguire'), 'warn');
    if (on && support.ios && !support.standalone) {
      toast(t('Su iPhone le notifiche arrivano solo dall’app aggiunta alla schermata Home'), 'warn');
      return install.open();
    }
    setEcoPrefs({ enabled: on });
    const r = await persist(on);
    if (r === 'denied') toast(t('Notifiche bloccate: riattivale dalle impostazioni del browser'), 'warn');
    else if (r === 'offline') toast(t('Salvato sul telefono: lo invio al server appena torni online'), 'warn');
    else if (on && r === 'no-push') toast(t('Questo browser non riceve notifiche push: controlla gli avvisi da qui'), 'warn');
    else toast(on ? t('Avvisi EcoAlert attivi') : t('Avvisi EcoAlert disattivati'), 'ok');
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const changeCategories = (c: (typeof CATEGORIES)[number]) => {
    const next = toggle(prefs.categories, c);
    if (!next.length) return toast(t('Lascia almeno una categoria'), 'warn');
    setEcoPrefs({ categories: next });
    void persist();
  };
  const changeAdvances = (a: number) => {
    const next = toggle(prefs.advances, a).sort((x, y) => y - x);
    if (!next.length) return toast(t('Lascia almeno un anticipo'), 'warn');
    setEcoPrefs({ advances: next });
    void persist();
  };

  const erase = async () => {
    if (!confirm(t('Cancellare zone seguite, preferenze e iscrizione EcoAlert da questo dispositivo e dal server?'))) return;
    await forgetMe();
    toast(t('Dati EcoAlert cancellati'), 'ok');
  };

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">{t('Sosta')}</h1>
        <p className="page-sub">{t('EcoAlert · divieti temporanei di sosta a Martina Franca, solo da fonti ufficiali verificate')}</p>
      </div>

      <MercatoCard onMap={onMarketMap} />

      {!prefs.intro && (
        <div className="glass card">
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Tile icon="car" color="var(--red)" size={20} />
            <div>
              <h2 style={{ margin: 0 }}>{t('Evita la multa (e il carro attrezzi)')}</h2>
              <p style={{ margin: '6px 0 0' }}>
                {t('Scegli le vie o le contrade dove lasci l’auto: ti avvisiamo prima di lavaggi strade, mercati, sagre, processioni e lavori con')}{' '}
                <b>{t('divieto di sosta confermato da un atto ufficiale')}</b>. {t('Ogni avviso è controllato da un operatore del CAN e riporta la fonte.')}
              </p>
            </div>
          </div>
          <ul className="small muted" style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>{t('Nessun account: sul server salviamo solo le zone scelte e l’indirizzo tecnico per le notifiche.')}</li>
            <li>{t('Non usiamo la tua posizione e puoi cancellare tutto quando vuoi.')}</li>
            <li>{t('La copertura cresce man mano che arrivano gli atti: fanno sempre fede ordinanze e segnaletica sul posto.')}</li>
          </ul>
          <div className="btn-row">
            <button className="btn" onClick={() => { setEcoPrefs({ intro: true }); setPicking(true); }}>
              <Icon name="plus" size={18} /> {t('Scegli la tua via')}
            </button>
            <button className="btn plain" onClick={() => setEcoPrefs({ intro: true })}>{t('Guarda solo gli avvisi')}</button>
          </div>
        </div>
      )}

      <div className="cols">
        <div className="stack">
          <div className="segmented" role="group" aria-label={t('Quali avvisi')}>
            <button aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>{t('Le mie zone')}</button>
            <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>{t('Tutta la città')}</button>
          </div>

          {offline && (
            <div className="note"><Icon name="info" />
              <span>{t('Sei offline: questi avvisi sono aggiornati al {d}.', { d: updatedAt ? formatStamp(updatedAt) : '—' })}</span>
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
                {loading ? t('Carico gli avvisi…') : scope === 'mine' && prefs.areas.length ? t('Nessun divieto nelle tue zone') : scope === 'mine' ? t('Nessuna zona seguita') : t('Nessun avviso in programma')}
              </h3>
              <p className="small muted" style={{ margin: 0 }}>
                {scope === 'mine' && !prefs.areas.length
                  ? t('Aggiungi una via o una contrada per vedere solo ciò che ti riguarda.')
                  : t('Pubblichiamo un avviso solo dopo aver verificato l’atto ufficiale. Controlla comunque la segnaletica.')}
              </p>
              {!loading && <button className="btn plain sm" style={{ marginTop: 10 }} onClick={reload}><Icon name="refresh" size={16} /> {t('Aggiorna')}</button>}
            </div>
          )}
          {updatedAt && !offline && <p className="small muted" style={{ margin: '0 4px' }}>{t('Aggiornato al {d}.', { d: formatStamp(updatedAt) })}</p>}
        </div>

        <div className="stack">
          <div className="section-label">{t('Le mie zone')}</div>
          <div className="glass list">
            {prefs.areas.map((id) => {
              const a = idx.get(id);
              return (
                <div key={id} className="row static">
                  <Tile icon="pin" color="var(--orange)" />
                  <span className="grow">
                    <span className="title">{a?.name ?? t('Zona non più in elenco')}</span>
                    <span className="detail">{a ? t(AREA_TYPE_LABEL[a.type]) : ''}{a?.parentId && idx.get(a.parentId) ? ` · ${idx.get(a.parentId)!.name}` : ''}</span>
                  </span>
                  <button className="icon-btn" aria-label={`Smetti di seguire ${a?.name ?? 'zona'}`} onClick={() => removeArea(id)}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
              );
            })}
            <button className="row" onClick={() => setPicking(true)} disabled={prefs.areas.length >= 20}>
              <Tile icon="plus" color="var(--blue)" />
              <span className="grow"><span className="title" style={{ color: 'var(--blue)' }}>{t('Aggiungi via, contrada o quartiere')}</span></span>
            </button>
          </div>

          <div className="section-label">{t('Notifiche')}</div>
          <div className="glass card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0 }}>{t('Avvisami dei divieti')}</h3>
                <p className="small muted" style={{ margin: '2px 0 0' }}>{t('Solo per le tue zone e solo con divieto confermato.')}</p>
              </div>
              <Switch checked={prefs.enabled} onChange={(v) => void toggleNotify(v)} label={t('Avvisi EcoAlert')} />
            </div>
            {prefs.enabled && (
              <>
                <div className="field" style={{ marginTop: 14 }}>
                  {t('Quando')}
                  <div className="chips wrap">
                    {ADVANCES.map((a) => (
                      <button key={a} className="chip" aria-pressed={prefs.advances.includes(a)} onClick={() => changeAdvances(a)} disabled={busy}>
                        {t(ADVANCE_LABEL[a])}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field" style={{ marginTop: 12 }}>
                  {t('Per cosa')}
                  <div className="chips wrap">
                    {CATEGORIES.map((c) => (
                      <button key={c} className="chip" aria-pressed={prefs.categories.includes(c)} onClick={() => changeCategories(c)} disabled={busy}>
                        {t(CATEGORY_META[c].label)}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="small muted" style={{ margin: '10px 0 0' }}>
                  {t('Se un avviso viene pubblicato all’ultimo momento ricevi una sola notifica. Se cambia o viene annullato, ti avvisiamo di nuovo.')}
                </p>
              </>
            )}
            {support.ios && !support.standalone && (
              <div className="note blue" style={{ marginTop: 12 }}><Icon name="info" />
                <span>{t('Su iPhone le notifiche funzionano solo con l’app aggiunta alla schermata Home.')} <button className="linklike" onClick={install.open}>{t('Mostrami come')}</button></span>
              </div>
            )}
          </div>

          <details className="glass card disclosure">
            <summary>{t('Come funziona e quali dati usiamo')}</summary>
            <div className="small" style={{ lineHeight: 1.6 }}>
              <p><b>{t('Chi gestisce il servizio.')}</b> {t('Corpo Ambientale Nazionale – sezione di Martina Franca, all’interno di Murgio Eco-Helper.')}</p>
              <p><b>{t('Da dove vengono gli avvisi.')}</b> {t('Ordinanze e atti del Comune di Martina Franca, comunicazioni del gestore GIAL Ambiente e altre fonti ufficiali. Un operatore controlla strada, tratto, date, orari e divieto prima di pubblicare. Un calendario di lavaggio o spazzamento senza ordinanza non viene mai presentato come divieto.')}</p>
              <p><b>{t('Dati trattati.')}</b> {t('Le zone che scegli, le preferenze di notifica e l’indirizzo tecnico che il browser fornisce per le notifiche push. Niente nome, email o posizione GPS. Le notifiche non contengono dati personali.')}</p>
              <p><b>{t('Revoca.')}</b> {t('Spegni l’interruttore per smettere di ricevere notifiche, oppure cancella tutto qui sotto.')}</p>
              <p><b>{t('Limiti.')}</b> EcoAlert non sostituisce la segnaletica e non garantisce di ricevere ogni avviso (il telefono può essere spento, la rete assente, l’atto pubblicato tardi).</p>
              <button className="btn plain sm danger" onClick={() => void erase()}><Icon name="bin" size={16} /> {t('Cancella i miei dati EcoAlert')}</button>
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
        <span className="small" style={{ color: 'var(--red)', fontWeight: 600 }}>{t('Divieto di sosta nella tua zona')}</span>
        <h3 style={{ margin: '2px 0' }}>{next.title}</h3>
        <span className="small muted" style={{ display: 'block' }}>{where(next, idx)} · {formatSpan(next.startsAt, next.endsAt)}</span>
      </span>
      <Icon name="chevron" size={16} style={{ color: 'var(--label-3)', marginTop: 4 }} />
    </button>
  );
}
