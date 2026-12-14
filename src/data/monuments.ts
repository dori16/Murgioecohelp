/**
 * Guida turistica: monumenti e luoghi di Martina Franca.
 * Coordinate da OpenStreetMap; testi scritti per l'app a partire dalle voci di Wikipedia
 * (Martina Franca, Basilica di San Martino) e dalle schede del Comune.
 * `look` descrive ciò che si vede in una foto: serve al riconoscimento da immagine.
 */
export type L10n = { it: string; en: string; de?: string };
import { MONUMENTS_DE } from './monuments-de.ts';

export interface Monument {
  id: string;
  kind: 'chiesa' | 'palazzo' | 'porta' | 'torre' | 'piazza' | 'natura';
  name: L10n;
  lat?: number;
  lon?: number;
  era?: L10n;
  text: L10n;
  look: string;
  wiki?: string;
}

export const KIND_LABEL: Record<Monument['kind'], L10n> = {
  chiesa: { it: 'Chiesa', en: 'Church' },
  palazzo: { it: 'Palazzo', en: 'Palace' },
  porta: { it: 'Porta', en: 'City gate' },
  torre: { it: 'Torre', en: 'Tower' },
  piazza: { it: 'Piazza', en: 'Square' },
  natura: { it: 'Natura', en: 'Nature' }
};

const W = 'https://it.wikipedia.org/wiki/';

export const MONUMENTS: Monument[] = [
  {
    id: 'basilica-san-martino',
    kind: 'chiesa',
    name: { it: 'Basilica di San Martino', en: 'Basilica of San Martino' },
    lat: 40.70575, lon: 17.33703,
    era: { it: 'Seconda metà del Settecento', en: 'Second half of the 18th century' },
    text: {
      it: "La chiesa madre della città e il simbolo del barocco martinese. Fu costruita per volere dell'arciprete Isidoro Chirulli al posto di una collegiata romanica. Sulla facciata domina l'altorilievo del patrono San Martino che divide il mantello con un povero. Dentro: l'altare maggiore in marmi policromi (1773), un presepe di Stefano da Putignano e tele di Domenico Antonio Carella. Curiosità: sul lato destro ci sono solo statue, sul sinistro solo dipinti. Giovanni Paolo II l'ha elevata a basilica minore nel 1998.",
      en: "The town's mother church and the emblem of Martina's Baroque. It was built at the wish of archpriest Isidoro Chirulli on the site of a Romanesque collegiate church. The façade is dominated by a high relief of the patron saint Martin sharing his cloak with a beggar. Inside: a polychrome marble high altar (1773), a nativity scene by Stefano da Putignano and paintings by Domenico Antonio Carella. Fun fact: the right side holds only statues, the left side only paintings. Pope John Paul II made it a minor basilica in 1998."
    },
    look: 'Grande facciata barocca chiara in Piazza Plebiscito, con al centro un altorilievo di un santo a cavallo che taglia il mantello; due ordini, portale centrale, campanile alto a lato.',
    wiki: W + 'Basilica_di_San_Martino_(Martina_Franca)'
  },
  {
    id: 'torre-orologio',
    kind: 'torre',
    name: { it: "Torre dell'Orologio", en: 'Clock Tower' },
    lat: 40.70567, lon: 17.33641,
    text: {
      it: "Affacciata su Piazza Plebiscito, accanto alla Basilica, scandisce da secoli la vita del cuore della città vecchia. È uno dei punti di ritrovo più fotografati, insieme al vicino Palazzo dell'Università.",
      en: 'Overlooking Piazza Plebiscito next to the Basilica, it has marked the life of the old town for centuries. Together with the nearby Palazzo dell\'Università it is one of the most photographed meeting points.'
    },
    look: "Torre in pietra chiara con quadrante d'orologio in alto, in una piazza lastricata del centro storico, accanto alla facciata barocca della basilica.",
    wiki: W + 'Martina_Franca'
  },
  {
    id: 'palazzo-ducale',
    kind: 'palazzo',
    name: { it: 'Palazzo Ducale', en: 'Ducal Palace' },
    lat: 40.70522, lon: 17.33946,
    era: { it: 'Dalla seconda metà del Seicento', en: 'From the second half of the 17th century' },
    text: {
      it: "Voluto dal duca Petracone V Caracciolo, unisce elementi rinascimentali, barocco di ispirazione leccese e tradizione locale. Era la residenza dei duchi Caracciolo e oggi è la sede del Municipio. Da vedere le sale dell'Arcadia, del Mito e della Bibbia, affrescate nel 1776 da Domenico Antonio Carella. In estate il cortile ospita parte del Festival della Valle d'Itria.",
      en: "Commissioned by Duke Petracone V Caracciolo, it blends Renaissance elements, Lecce-inspired Baroque and local tradition. Once the residence of the Caracciolo dukes, it now houses the Town Hall. Don't miss the Arcadia, Myth and Bible rooms, frescoed in 1776 by Domenico Antonio Carella. In summer its courtyard hosts part of the Valle d'Itria Festival."
    },
    look: 'Lungo palazzo nobiliare chiaro su Piazza Roma, facciata lunga e regolare con molte finestre e balconi in ferro, portale centrale; davanti una grande piazza aperta.',
    wiki: W + 'Martina_Franca#Palazzo_Ducale'
  },
  {
    id: 'arco-santantonio',
    kind: 'porta',
    name: { it: "Arco di Sant'Antonio (Porta di Santo Stefano)", en: "Arch of Sant'Antonio (Santo Stefano Gate)" },
    lat: 40.7048, lon: 17.33916,
    text: {
      it: "È l'ingresso principale al centro storico da Piazza XX Settembre. In cima all'arco c'è la statua di San Martino a cavallo, il patrono. Le mura antiche avevano altre porte, ancora riconoscibili: del Carmine, di San Pietro e di San Francesco (o San Nicola).",
      en: 'The main entrance to the old town from Piazza XX Settembre. On top of the arch stands an equestrian statue of Saint Martin, the patron saint. The old walls had other gates that are still recognisable: Carmine, San Pietro and San Francesco (or San Nicola).'
    },
    look: 'Grande arco in pietra chiara con una statua di un santo a cavallo in cima, che dà accesso a una strada del centro storico; davanti una piazza con traffico.',
    wiki: W + 'Martina_Franca'
  },
  {
    id: 'palazzo-universita',
    kind: 'palazzo',
    name: { it: "Palazzo dell'Università", en: "Palazzo dell'Università" },
    lat: 40.7056, lon: 17.3366,
    era: { it: '1759–1762', en: '1759–1762' },
    text: {
      it: "In Piazza Plebiscito, accanto alla Basilica. Era la sede del parlamento cittadino (l'“Università” era il governo locale) e sulla facciata porta lo stemma di Martina: un cavallo sbrigliato. Oggi ospita la Biblioteca popolare e l'Associazione Artigiana.",
      en: "In Piazza Plebiscito, next to the Basilica. It was the seat of the town assembly (the “Università” was the local government) and its façade bears Martina's coat of arms: an unbridled horse. Today it houses a public library and the craftsmen's association."
    },
    look: 'Palazzo settecentesco chiaro su Piazza Plebiscito, accanto alla basilica, con lo stemma di un cavallo sulla facciata.'
  },
  {
    id: 'san-domenico',
    kind: 'chiesa',
    name: { it: 'Chiesa di San Domenico', en: 'Church of San Domenico' },
    lat: 40.70606, lon: 17.33571,
    era: { it: '1746–1750', en: '1746–1750' },
    text: {
      it: 'Elegante chiesa barocca costruita sopra una precedente chiesa romanica dedicata a San Pietro martire. La facciata, ricca di decorazioni, si apre su uno dei vicoli più scenografici della città vecchia.',
      en: 'An elegant Baroque church built over an earlier Romanesque church dedicated to Saint Peter Martyr. Its richly decorated façade opens onto one of the most scenic lanes of the old town.'
    },
    look: 'Facciata barocca molto decorata, curva e verticale, con statue in nicchie e grande finestra centrale, in una piazzetta stretta del centro storico.'
  },
  {
    id: 'carmine',
    kind: 'chiesa',
    name: { it: 'Chiesa del Carmine', en: 'Church of the Carmine' },
    lat: 40.70762, lon: 17.33378,
    era: { it: '1730–1758', en: '1730–1758' },
    text: {
      it: "Chiesa barocca fuori dalle mura, voluta dal carmelitano Pier Tommaso Carbotti. Conserva una statua policroma della Madonna della Misericordia attribuita a Stefano da Putignano.",
      en: "A Baroque church outside the walls, promoted by the Carmelite friar Pier Tommaso Carbotti. It holds a polychrome statue of Our Lady of Mercy attributed to Stefano da Putignano."
    },
    look: 'Chiesa barocca con facciata ampia su una piazza fuori dal centro storico, campanile, scalinata davanti.'
  },
  {
    id: 'sant-antonio-padova',
    kind: 'chiesa',
    name: { it: "Chiesa di Sant'Antonio da Padova", en: 'Church of Saint Anthony of Padua' },
    lat: 40.70369, lon: 17.34069,
    era: { it: 'XV secolo, facciata del 1835', en: '15th century, façade from 1835' },
    text: {
      it: "In origine dedicata a Santo Stefano, fu costruita dai Francescani Osservanti. La facciata fu rifatta in stile neoclassico nel 1835. All'interno due sculture rinascimentali di Stefano da Putignano; il chiostro conserva affreschi del Settecento.",
      en: 'Originally dedicated to Saint Stephen, it was built by the Observant Franciscans. The façade was rebuilt in Neoclassical style in 1835. Inside are two Renaissance sculptures by Stefano da Putignano; the cloister keeps 18th-century frescoes.'
    },
    look: 'Facciata neoclassica sobria con colonne o lesene e timpano triangolare, vicino alla villa comunale.'
  },
  {
    id: 'cappuccini',
    kind: 'chiesa',
    name: { it: "Sant'Antonio ai Cappuccini", en: "Sant'Antonio ai Cappuccini" },
    lat: 40.71472, lon: 17.338,
    era: { it: 'XVI secolo', en: '16th century' },
    text: {
      it: "Sorge su un'antica grancia di monaci basiliani. Custodisce l'affresco della Madonna dell'Odegitria, da cui prende il nome la Valle d'Itria, oltre ad altari in legno intagliato e tele del Sei-Settecento.",
      en: "It stands on an old grange of Basilian monks. It keeps the fresco of the Madonna Odegitria, which gave its name to the Valle d'Itria, as well as carved wooden altars and 17th–18th century paintings."
    },
    look: 'Chiesa conventuale semplice ai margini della città, facciata sobria con piccolo campanile, vista sulla campagna.'
  },
  {
    id: 'san-francesco-assisi',
    kind: 'chiesa',
    name: { it: "Chiesa di San Francesco d'Assisi", en: 'Church of Saint Francis of Assisi' },
    lat: 40.70526, lon: 17.33108,
    era: { it: 'XVII–XVIII secolo', en: '17th–18th century' },
    text: {
      it: "Costruita dai frati minori conventuali, ha otto altari laterali in barocco leccese, unici a Martina. Dal 1716 da qui parte la sera del Venerdì Santo la processione dei Misteri.",
      en: 'Built by the Conventual Friars Minor, it has eight side altars in Lecce Baroque, unique in Martina. Since 1716 the Good Friday evening procession of the Mysteries has started from here.'
    },
    look: 'Chiesa barocca vicino alla porta occidentale del centro storico, facciata con portale decorato.'
  },
  {
    id: 'san-vito',
    kind: 'chiesa',
    name: { it: 'Chiesa di San Vito', en: 'Church of San Vito' },
    lat: 40.70632, lon: 17.33424,
    era: { it: 'Fine XIII – inizio XIV secolo', en: 'Late 13th – early 14th century' },
    text: {
      it: "Uno degli edifici più antichi della città, tra via Ignazio Ciaia e via Mazzini, vicino alla “discesa dei mulini”. Facciata austera a bugnato con campanile a vela a tre archetti del Quattrocento. L'interno fu rifatto in chiave barocca nel Settecento.",
      en: "One of the oldest buildings in town, between via Ignazio Ciaia and via Mazzini, near the “mills' descent”. Austere rusticated façade with a 15th-century bell gable of three small arches. The interior was redone in Baroque style in the 18th century."
    },
    look: 'Piccola chiesa medievale con facciata a bugnato e campanile a vela con tre piccoli archi sopra il portale.'
  },
  {
    id: 'san-pietro-greci',
    kind: 'chiesa',
    name: { it: 'Chiesa di San Pietro dei Greci', en: 'Church of San Pietro dei Greci' },
    lat: 40.7049, lon: 17.33497,
    era: { it: 'Fine Quattrocento', en: 'Late 15th century' },
    text: {
      it: 'Conserva la tipica copertura a spioventi (a “pignon”) fatta di chiancarelle, le lastre di pietra dei trulli, e il campanile a vela sull\'ingresso laterale.',
      en: 'It keeps its typical pitched roof (“pignon”) covered with chiancarelle, the stone slabs used for trulli, and the bell gable over the side entrance.'
    },
    look: 'Chiesetta bassa con tetto a due spioventi in lastre di pietra grigia e piccolo campanile a vela.'
  },
  {
    id: 'san-nicola-montedoro',
    kind: 'chiesa',
    name: { it: 'Chiesa di San Nicola in Montedoro', en: 'Church of San Nicola in Montedoro' },
    lat: 40.70677, lon: 17.33544,
    text: {
      it: "Tra le chiese più antiche di Martina, nascosta nei vicoli del centro storico; l'interno è interamente affrescato.",
      en: 'Among the oldest churches in Martina, hidden in the lanes of the old town; its interior is entirely frescoed.'
    },
    look: 'Chiesetta antica e semplice in un vicolo bianco del centro storico.'
  },
  {
    id: 'annunziata',
    kind: 'chiesa',
    name: { it: "Chiesa dell'Annunziata", en: 'Church of the Annunziata' },
    lat: 40.70777, lon: 17.33562,
    text: {
      it: "Antica chiesetta rettangolare fuori le mura. È sede dell'Arciconfraternita del Monte Carmelo e di un piccolo museo con le testimonianze della confraternita.",
      en: 'An old rectangular chapel outside the walls. It is the seat of the Archconfraternity of Mount Carmel and of a small museum about the brotherhood.'
    },
    look: 'Chiesetta rettangolare semplice con facciata piatta e piccolo campanile.'
  },
  {
    id: 'villa-garibaldi',
    kind: 'piazza',
    name: { it: 'Villa Garibaldi', en: 'Villa Garibaldi (public gardens)' },
    lat: 40.70321, lon: 17.34027,
    text: {
      it: "Il giardino pubblico della città, a due passi da Piazza XX Settembre e dal Palazzo Ducale. Viali alberati, panchine e spazi per i bambini: in centro è il posto più verde per una pausa. Ricorda di usare i cestini e di riportare a casa i rifiuti che non ci stanno.",
      en: "The town's public garden, a short walk from Piazza XX Settembre and the Ducal Palace. Tree-lined paths, benches and a play area: the greenest spot in the centre for a break. Please use the bins and take home any rubbish that doesn't fit."
    },
    look: 'Giardino pubblico con viali, alberi, aiuole, panchine, cancellata in ferro.'
  },
  {
    id: 'centro-storico',
    kind: 'piazza',
    name: { it: 'Centro storico barocco', en: 'Baroque old town' },
    lat: 40.706, lon: 17.3362,
    text: {
      it: "Un labirinto di vicoli bianchi, balconi in ferro battuto e palazzi del Settecento. Cerca Palazzo Ancona con le due cariatidi e il mascherone, Palazzo Delfini con il delfino sul portale (1776) e le case a corte. Un dettaglio: le strade verso le antiche porte erano lastricate in pietra lavica scura, quelle interne in pietra bianca.",
      en: 'A maze of white lanes, wrought-iron balconies and 18th-century palaces. Look for Palazzo Ancona with its two caryatids and grotesque mask, Palazzo Delfini with a dolphin on its doorway (1776) and the courtyard houses. A detail: streets leading to the old gates were paved with dark lava stone, inner lanes with white stone.'
    },
    look: 'Vicoli stretti con case bianche, balconi barocchi in ferro battuto, portali in pietra decorati.'
  },
  {
    id: 'valle-itria',
    kind: 'natura',
    name: { it: "Valle d'Itria e trulli", en: "Valle d'Itria and trulli" },
    text: {
      it: "La campagna intorno a Martina è punteggiata di trulli (in dialetto “casedde”) e muretti a secco, costruiti dai contadini fuori dalla città. Percorrila a piedi o in bici sulle strade secondarie, rispetta le proprietà private e non lasciare rifiuti: le contrade dell'agro hanno il loro calendario di raccolta.",
      en: "The countryside around Martina is dotted with trulli (“casedde” in dialect) and dry-stone walls, built by farmers outside the town. Explore it on foot or by bike along the back roads, respect private property and leave no litter: the rural districts have their own collection calendar."
    },
    look: 'Campagna con trulli a cono in pietra grigia e bianchi, muretti a secco, ulivi e querce.'
  },
  {
    id: 'bosco-pianelle',
    kind: 'natura',
    name: { it: 'Bosco delle Pianelle', en: 'Bosco delle Pianelle nature reserve' },
    lat: 40.65422, lon: 17.2011,
    text: {
      it: "Riserva naturale regionale orientata nel territorio di Martina Franca: un grande bosco di querce con sentieri, aree di sosta e fauna selvatica. È un'area protetta: resta sui sentieri, niente fuochi e riporta indietro tutto ciò che porti.",
      en: 'A regional nature reserve within the territory of Martina Franca: a large oak wood with trails, picnic areas and wildlife. It is a protected area: stay on the trails, no fires, and carry out everything you carry in.'
    },
    look: 'Bosco fitto di querce con sentieri di terra e pietre, radure.'
  }
];

export const MONUMENT_BY_ID = new Map(MONUMENTS.map((m) => [m.id, m]));

// testi tedeschi (file a parte per non appesantire questo)
for (const m of MONUMENTS) {
  const de = MONUMENTS_DE[m.id];
  if (!de) continue;
  m.name.de = de.name;
  m.text.de = de.text;
  if (m.era && de.era) m.era.de = de.era;
}
const KIND_DE: Record<Monument['kind'], string> = { chiesa: 'Kirche', palazzo: 'Palast', porta: 'Stadttor', torre: 'Turm', piazza: 'Platz', natura: 'Natur' };
for (const k of Object.keys(KIND_DE) as Monument['kind'][]) KIND_LABEL[k].de = KIND_DE[k];
