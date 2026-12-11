import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { FRACTION_META, QUIZ_ITEMS, type Fraction, type QuizItem } from '../data/index.ts';
import { TrulliGame, type GameSnapshot } from '../game/platformer.ts';
import { Icon } from '../components/Icon.tsx';
import { binStyle } from '../components/ui.tsx';

export function GamesView() {
  const [mode, setMode] = useState<'quiz' | 'trulli'>('quiz');
  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">Gioca con Murgio</h1>
        <p className="page-sub">Impara la differenziata giocando — perfetto anche a scuola</p>
      </div>
      <div className="segmented" style={{ maxWidth: 420 }}>
        <button aria-pressed={mode === 'quiz'} onClick={() => setMode('quiz')}>Che mastello?</button>
        <button aria-pressed={mode === 'trulli'} onClick={() => setMode('trulli')}>Tra i trulli</button>
      </div>
      {mode === 'quiz' ? <Quiz /> : <Trulli />}
    </div>
  );
}

// ---------------------------------------------------------------- quiz

const ANSWERS: Fraction[] = ['Organico', 'Carta e Cartone', 'Plastica e Metalli', 'Vetro', 'Non Riciclabile', 'CCR / Raccolta Dedicata'];
const QUIZ_BEST = 'murgio.quiz.best';
const ROUND_S = 10;

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function Quiz() {
  const [state, setState] = useState<'idle' | 'play' | 'over'>('idle');
  const [deck, setDeck] = useState<QuizItem[]>([]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [left, setLeft] = useState(ROUND_S);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const best = Number(localStorage.getItem(QUIZ_BEST) ?? 0);
  const item = deck[i];

  const start = () => {
    setDeck(shuffle(QUIZ_ITEMS));
    setI(0);
    setScore(0);
    setLives(3);
    setCombo(0);
    setLeft(ROUND_S);
    setFeedback(null);
    setState('play');
  };

  const answer = useCallback(
    (f: Fraction | null) => {
      if (!item || feedback) return;
      const ok = f === item.answer;
      if (ok) {
        setScore((s) => s + 10 + Math.round(left * 2) + combo * 5);
        setCombo((c) => c + 1);
      } else {
        setCombo(0);
        setLives((l) => l - 1);
      }
      setFeedback({
        ok,
        text: ok ? `Giusto! ${item.tip}` : `${f ? 'No' : 'Tempo scaduto'}: va in ${item.answer}. ${item.tip}`
      });
    },
    [item, feedback, left, combo]
  );

  useEffect(() => {
    if (state !== 'play' || feedback) return;
    const id = window.setInterval(() => setLeft((t) => Math.max(0, t - 0.1)), 100);
    return () => window.clearInterval(id);
  }, [state, feedback, i]);

  useEffect(() => {
    if (state === 'play' && left <= 0 && !feedback) answer(null);
  }, [left, state, feedback, answer]);

  const next = () => {
    if (lives <= 0 || i + 1 >= deck.length) {
      if (score > best) localStorage.setItem(QUIZ_BEST, String(score));
      setState('over');
      return;
    }
    setI(i + 1);
    setLeft(ROUND_S);
    setFeedback(null);
  };

  if (state !== 'play' || !item) {
    return (
      <div className="glass card quiz-card">
        <img src="/img/murgio-sticker.png" alt="" style={{ width: 110, margin: '0 auto' }} />
        <h3>{state === 'over' ? `Hai fatto ${score} punti` : 'Che mastello?'}</h3>
        <p>
          {state === 'over'
            ? score > best ? 'Nuovo record!' : `Il tuo record è ${best}.`
            : `Ti mostro un rifiuto, hai ${ROUND_S} secondi per scegliere il mastello giusto. Tre errori e si ricomincia.`}
        </p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={start}>
            <Icon name="play" size={16} /> {state === 'over' ? 'Gioca ancora' : 'Inizia'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cols">
      <div className="glass card quiz-card">
        <div style={{ display: 'flex', justifyContent: 'space-between' }} className="small muted">
          <span>{'♥'.repeat(lives)}{'♡'.repeat(3 - lives)}</span>
          <span>{i + 1}/{deck.length}</span>
          <span><b style={{ color: 'var(--label)' }}>{score}</b> punti{combo > 1 ? ` · x${combo}` : ''}</span>
        </div>
        <div className="emoji" style={{ marginTop: 14 }}>{item.emoji}</div>
        <h3>{item.name}</h3>
        <p>{item.sub}</p>
        <div className="timer"><i style={{ width: `${(left / ROUND_S) * 100}%` }} /></div>
      </div>
      <div className="stack">
        {feedback ? (
          <div className="stack">
            <div className={`note ${feedback.ok ? 'green' : 'red'}`}>
              <Icon name={feedback.ok ? 'check' : 'close'} />
              <span>{feedback.text}</span>
            </div>
            <button className="btn block" onClick={next} autoFocus>
              {lives <= 0 ? 'Vedi il punteggio' : 'Avanti'} <Icon name="arrowRight" size={16} />
            </button>
          </div>
        ) : (
          <div className="quiz-answers">
            {ANSWERS.map((f) => (
              <button key={f} style={binStyle(f)} onClick={() => answer(f)}>
                <i />
                {f === 'CCR / Raccolta Dedicata' ? 'Centro di raccolta' : FRACTION_META[f].short === 'Secco' ? 'Non riciclabile' : f}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- platform

function Trulli() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<TrulliGame | null>(null);
  const [s, setS] = useState<GameSnapshot | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const g = new TrulliGame(canvas.current, setS);
    game.current = g;
    const map: Record<string, keyof TrulliGame['keys']> = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump'
    };
    const down = (e: KeyboardEvent) => {
      const k = map[e.code];
      if (!k) return;
      e.preventDefault();
      g.keys[k] = true;
    };
    const up = (e: KeyboardEvent) => {
      const k = map[e.code];
      if (k) g.keys[k] = false;
    };
    const onResize = () => g.resize();
    const releaseAll = () => { g.keys.left = g.keys.right = g.keys.jump = false; };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('resize', onResize);
    return () => {
      g.destroy();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', releaseAll);
    };
  }, []);

  const hold = (k: keyof TrulliGame['keys']) => {
    const release = () => game.current && (game.current.keys[k] = false);
    return {
      onPointerDown: (e: PointerEvent) => {
        e.preventDefault();
        const el = e.currentTarget as HTMLElement;
        try { el.setPointerCapture(e.pointerId); } catch { /* pointer già rilasciato */ }
        if (game.current) game.current.keys[k] = true;
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onContextMenu: (e: MouseEvent) => e.preventDefault()
    };
  };

  const overlay = s && s.mode !== 'playing';
  const title = !s || s.mode === 'start'
    ? 'Murgio tra i trulli'
    : s.mode === 'levelDone' ? `Livello ${s.level} completato`
    : s.mode === 'victory' ? 'Valle d’Itria pulita!'
    : 'Missione fallita';
  const desc = !s || s.mode === 'start'
    ? `Raccogli i rifiuti, salta sui sacchi neri abbandonati e arriva alla bandiera del CAN. ${9} livelli dalla città all’agro.`
    : s.mode === 'levelDone' ? `${s.score} punti finora. Prossima tappa: livello ${s.level + 1}.`
    : s.mode === 'victory' ? `Tutti i ${s.levels} livelli con ${s.score} punti. Record: ${Math.max(s.best, s.score)}.`
    : `${s.score} punti. Salta sopra i sacchi neri e occhio alle buche.`;

  return (
    <div className="stack">
      <div className="game-stage">
        <canvas ref={canvas} aria-label="Gioco Murgio tra i trulli" />
        {s && s.mode === 'playing' && (
          <div className="hud">
            <span>Liv. {s.level} · {s.levelName}</span>
            <span>{s.score} pt</span>
            <span>{s.collected}/{s.totalTrash} rifiuti</span>
            <span>{'♥'.repeat(s.lives)}</span>
          </div>
        )}
        {overlay && (
          <div className="overlay">
            <div className="panel glass">
              <img src="/img/murgio-sprite.png" alt="" />
              <h3 style={{ margin: 0, fontSize: 21 }}>{title}</h3>
              <p className="small muted desc" style={{ margin: '6px 0 0' }}>{desc}</p>
              <div className="btn-row" style={{ justifyContent: 'center' }}>
                <button className="btn" onClick={() => game.current?.primary()}>
                  <Icon name="play" size={16} />
                  {s?.mode === 'levelDone' ? 'Prossimo livello' : s?.mode === 'start' ? 'Gioca' : 'Ricomincia'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {s?.mode === 'playing' && (
        <div className="pad" onContextMenu={(e) => e.preventDefault()}>
          <div>
            <button aria-label="Sinistra" {...hold('left')}><Icon name="arrowLeft" size={26} /></button>
            <button aria-label="Destra" {...hold('right')}><Icon name="arrowRight" size={26} /></button>
          </div>
          <div>
            <button aria-label="Salta" {...hold('jump')}><Icon name="arrowUp" size={26} /></button>
          </div>
        </div>
      )}
      <div className="note blue">
        <Icon name="sparkle" />
        <span>
          {overlay && <span className="desc-mobile">{desc} </span>}
          {s?.tip ?? 'Colpisci i blocchi “?” dal basso: Murgio ti svela un consiglio sulla differenziata.'}
        </span>
      </div>
      <p className="small muted" style={{ margin: '0 4px' }}>
        <span className="kbd-hint">Tastiera: frecce o A/D per muoverti, spazio per saltare. </span>Record: {s?.best ?? 0} punti.
      </p>
    </div>
  );
}
