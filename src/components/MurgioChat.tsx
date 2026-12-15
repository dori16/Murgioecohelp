import { useEffect, useRef, useState } from 'react';
import { Sheet } from './ui.tsx';
import { Icon } from './Icon.tsx';
import { SUGGESTIONS, answer, helpReply, type Reply } from '../lib/murgio-chat.ts';
import { useEventi, useLuoghi, useStats } from '../lib/citta.ts';
import { useEvents } from '../lib/ecoalertClient.ts';
import { t } from '../lib/i18n.ts';
import type { Tab } from '../App.tsx';

type Msg = { me: true; text: string } | ({ me: false } & Reply);

/** Pulsante fisso con Murgio: apre la chat. */
export function MurgioFab({ go }: { go: (t: Tab, query?: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="murgio-fab no-print" onClick={() => setOpen(true)} aria-label={t('Parla con Murgio')} title={t('Parla con Murgio')}>
        <img src="/img/murgio-thumbs.jpg" alt="" />
      </button>
      {open && <MurgioChat onClose={() => setOpen(false)} go={(tab, q) => { setOpen(false); go(tab, q); }} />}
    </>
  );
}

function MurgioChat({ onClose, go }: { onClose: () => void; go: (t: Tab, query?: string) => void }) {
  const eventi = useEventi();
  const luoghi = useLuoghi();
  const stats = useStats();
  const bans = useEvents();
  const [log, setLog] = useState<Msg[]>(() => [{ me: false, ...helpReply() }]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);

  // con le graffe: in alcuni browser scrollIntoView restituisce una Promise, e React la scambierebbe per la pulizia dell'effetto
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'nearest' });
  }, [log]);

  function ask(q: string) {
    const question = q.trim();
    if (!question) return;
    const reply = answer(question, { events: eventi.data.items, places: luoghi.data.places, stats: stats.data, bans: bans.events });
    setLog((l) => [...l, { me: true, text: question }, { me: false, ...reply }].slice(-40));
    setText('');
  }

  return (
    <Sheet title={t('Parla con Murgio')} onClose={onClose}>
      <div className="chat">
        <div className="chat-log" aria-live="polite">
          {log.map((m, i) =>
            m.me ? (
              <div key={i} className="bubble me">{m.text}</div>
            ) : (
              <div key={i} className="bubble bot">
                {m.text}
                {m.acts && m.acts.length > 0 && (
                  <div className="acts">
                    {m.acts.map((a) => (
                      <button key={a.label} className="btn sm tinted" onClick={() => go(a.tab, a.query)}>
                        {a.label}
                        <Icon name="chevron" size={14} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
          <div ref={end} />
        </div>
        <div className="chips">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" onClick={() => ask(t(s))}>{t(s)}</button>
          ))}
        </div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Chiedi a Murgio…')}
            aria-label={t('Domanda per Murgio')}
            enterKeyHint="send"
            maxLength={200}
          />
          <button className="btn sm" type="submit" disabled={!text.trim()} aria-label={t('Invia')}>
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <p className="small muted" style={{ margin: 0 }}>{t('Murgio risponde con i dati dell’app, senza intelligenza artificiale: può non capire domande fuori tema.')}</p>
      </div>
    </Sheet>
  );
}
