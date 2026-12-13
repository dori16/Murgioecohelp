import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CONTACTS, LINKS, whatsappLink } from '../data/index.ts';
import { Icon } from '../components/Icon.tsx';
import { Tile, toast } from '../components/ui.tsx';
import { ReminderCard } from '../components/ReminderCard.tsx';
import { useInstall } from '../lib/install.ts';
import { t } from '../lib/i18n.ts';

const REPORT = 'Salve Corpo Ambientale Nazionale Martina Franca, vorrei segnalare un abbandono di rifiuti o un’emergenza ambientale';

export function ContactsView() {
  const [gps, setGps] = useState<string | null>(null);
  const install = useInstall();

  const attachGps = () => {
    if (!navigator.geolocation) return toast(t('GPS non disponibile'), 'warn');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const url = `https://maps.google.com/?q=${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`;
        setGps(url);
        toast(t('Posizione aggiunta al messaggio'), 'ok');
      },
      () => toast(t('Non riesco a leggere la posizione'), 'warn'),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">{t('Contatti')}</h1>
        <p className="page-sub">{t('Segnalazioni, ritiri a domicilio e impostazioni dell’app')}</p>
      </div>

      <div className="cols">
        <div className="stack">
          <div className="glass card">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <img src="/img/murgio-thumbs.jpg" alt="" style={{ width: 52, height: 52, borderRadius: '50%' }} />
              <div>
                <h2 style={{ fontSize: 19 }}>{t('Corpo Ambientale Nazionale')}</h2>
                <div className="muted small">{t('Delegazione di Martina Franca')}</div>
              </div>
            </div>
            <p style={{ marginTop: 12 }}>
              {t('Rifiuti abbandonati in campagna, discariche abusive, emergenze ambientali: manda una foto e la posizione su WhatsApp.')}
            </p>
            <div className="btn-row">
              <a
                className="btn wa"
                href={whatsappLink(gps ? `${REPORT} qui: ${gps} — ` : `${REPORT}: `)}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="whatsapp" size={20} /> {t('Segnala su WhatsApp')}
              </a>
              <button className="btn plain" onClick={attachGps}>
                <Icon name={gps ? 'check' : 'locate'} size={18} /> {gps ? t('Posizione allegata') : t('Allega posizione')}
              </button>
            </div>
            <a className="small" style={{ display: 'inline-block', marginTop: 12 }} href={`tel:${CONTACTS.canPhone}`}>
              {t('Oppure chiama il')} {CONTACTS.canPhoneLabel}
            </a>
          </div>

          <div className="section-label">{t('Seguici')}</div>
          <div className="glass list">
            <a className="row" href={LINKS.canFacebook} target="_blank" rel="noreferrer">
              <Tile icon="facebook" color="#1877f2" size={20} />
              <span className="grow">
                <span className="title">{t('Facebook')}</span>
                <span className="detail">{t('Corpo Ambientale Nazionale · Martina Franca')}</span>
              </span>
              <span className="trail"><Icon name="external" size={16} /></span>
            </a>
            <a className="row" href={LINKS.canInstagram} target="_blank" rel="noreferrer">
              <Tile icon="instagram" color="#e1306c" size={20} />
              <span className="grow">
                <span className="title">{t('Instagram')}</span>
                <span className="detail">{t('@c.a.n.martinafranca')}</span>
              </span>
              <span className="trail"><Icon name="external" size={16} /></span>
            </a>
            <a className="row" href={whatsappLink('Salve, vorrei ricevere aggiornamenti dal Corpo Ambientale Nazionale di Martina Franca.')} target="_blank" rel="noreferrer">
              <Tile icon="whatsapp" color="#25d366" size={20} />
              <span className="grow">
                <span className="title">{t('WhatsApp')}</span>
                <span className="detail">{t('Scrivi al nucleo di Martina Franca')}</span>
              </span>
              <span className="trail">{CONTACTS.canPhoneLabel}</span>
            </a>
            <a className="row" href={LINKS.canSite} target="_blank" rel="noreferrer">
              <Tile icon="globe" color="var(--green)" />
              <span className="grow">
                <span className="title">{t('Sito nazionale')}</span>
                <span className="detail">{t('corpoambientalenazionale.it')}</span>
              </span>
              <span className="trail"><Icon name="external" size={16} /></span>
            </a>
          </div>

          <div className="section-label">{t('Polizia Locale di Martina Franca')}</div>
          <div className="glass list">
            <a className="row" href={`tel:${CONTACTS.policeOps}`}>
              <Tile icon="shield" color="var(--blue)" />
              <span className="grow">
                <span className="title">{t('Centrale operativa')}</span>
                <span className="detail">{t('Pronto intervento e vigilanza')}</span>
              </span>
              <span className="trail">{CONTACTS.policeOpsLabel}</span>
            </a>
            <a className="row" href={`tel:${CONTACTS.policeHq}`}>
              <Tile icon="phone" color="var(--blue)" />
              <span className="grow">
                <span className="title">{t('Comando e segreteria')}</span>
                <span className="detail">{t('Sanzioni per abbandono rifiuti')}</span>
              </span>
              <span className="trail">{CONTACTS.policeHqLabel}</span>
            </a>
          </div>

          <div className="section-label">{t('GIAL Ambiente · ARO TA/2')}</div>
          <div className="glass list">
            <a className="row" href={`tel:${CONTACTS.gialGreen}`}>
              <Tile icon="truck" color="var(--orange)" />
              <span className="grow">
                <span className="title">{t('Numero verde')}</span>
                <span className="detail">{t('Ingombranti, sfalci, RAEE · gratis da fisso')}</span>
              </span>
              <span className="trail">{CONTACTS.gialGreenLabel}</span>
            </a>
            <a className="row" href={`tel:${CONTACTS.gialMobile}`}>
              <Tile icon="phone" color="var(--orange)" />
              <span className="grow">
                <span className="title">{t('Da cellulare o WhatsApp')}</span>
                <span className="detail">{t('Anche per segnalare un mancato ritiro')}</span>
              </span>
              <span className="trail">{CONTACTS.gialMobileLabel}</span>
            </a>
          </div>
        </div>

        <div className="stack">
          <div className="section-label">{t('Notifiche')}</div>
          <ReminderCard detailed />

          {install.canInstall && (
            <div className="glass card">
              <h3>{t('Installa Murgio')}</h3>
              <p>
                {install.apple
                  ? t('Aggiungila alla schermata Home: serve anche per ricevere le notifiche su iPhone.')
                  : t('Aprila come un’app, funziona anche senza connessione.')}
              </p>
              <div className="btn-row">
                <button className="btn" onClick={() => install.open()}>
                  <Icon name="download" size={18} /> {t('Installa')}
                </button>
              </div>
            </div>
          )}

          <SharePoster />
        </div>
      </div>
    </div>
  );
}

function SharePoster() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = window.location.origin;

  useEffect(() => {
    if (canvas.current)
      void QRCode.toCanvas(canvas.current, url, { width: 176, margin: 1, color: { dark: '#0b2545', light: '#ffffff' } });
  }, [url]);

  const share = async () => {
    const data = { title: t('Murgio Eco-Helper'), text: t('Calendario della differenziata di Martina Franca, con promemoria la sera prima.'), url };
    if (navigator.share) {
      await navigator.share(data).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      toast(t('Link copiato'), 'ok');
    }
  };

  const poster = async () => {
    const W = 1080;
    const H = 1350;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b2545';
    ctx.fillRect(0, 0, W, H);
    const photo = await loadImg('/img/murgio-scenic.jpg');
    const ph = (W / photo.width) * photo.height;
    ctx.drawImage(photo, 0, 0, W, ph);
    const fade = ctx.createLinearGradient(0, ph * 0.45, 0, ph);
    fade.addColorStop(0, 'rgba(11,37,69,0)');
    fade.addColorStop(1, 'rgba(11,37,69,1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, ph);
    ctx.fillStyle = '#fff';
    ctx.font = '700 76px -apple-system, system-ui, sans-serif';
    ctx.fillText('Cosa esce stasera?', 72, ph + 40);
    ctx.font = '400 38px -apple-system, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('Inquadra il codice: calendario per la tua via,', 72, ph + 110);
    ctx.fillText('rifiutologo e promemoria la sera prima.', 72, ph + 160);
    const qr = document.createElement('canvas');
    await QRCode.toCanvas(qr, url, { width: 360, margin: 2, color: { dark: '#0b2545', light: '#ffffff' } });
    ctx.fillStyle = '#fff';
    roundRect(ctx, 72, H - 470, 400, 400, 36);
    ctx.drawImage(qr, 92, H - 450, 360, 360);
    const crest = await loadImg('/img/murgio-thumbs.jpg');
    ctx.save();
    ctx.beginPath();
    ctx.arc(W - 72 - 90, H - 270 - 90, 90, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(crest, W - 72 - 180, H - 270 - 180, 180, 180);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 30px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Corpo Ambientale Nazionale', W - 72, H - 130);
    ctx.font = '400 28px -apple-system, system-ui, sans-serif';
    ctx.fillText('Martina Franca', W - 72, H - 88);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = 'murgio-locandina-qr.png';
    a.click();
  };

  return (
    <div className="glass card">
      <h3>{t('Fai conoscere l’app')}</h3>
      <p>{t('Per il condominio, il negozio o la scuola: un QR che porta dritto a Murgio.')}</p>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 14, flexWrap: 'wrap' }}>
        <canvas ref={canvas} style={{ borderRadius: 14, background: '#fff', width: 132, height: 132 }} />
        <div className="stack" style={{ gap: 8, flex: 1, minWidth: 160 }}>
          <button className="btn" onClick={() => void share()}>
            <Icon name="share" size={18} /> {t('Condividi link')}
          </button>
          <button className="btn plain" onClick={() => void poster()}>
            <Icon name="download" size={18} /> {t('Scarica locandina')}
          </button>
        </div>
      </div>
    </div>
  );
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
