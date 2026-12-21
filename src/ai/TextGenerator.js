/**
 * Builds prompts for Gemini API and coordinates text generation.
 * Constructs context-aware prompts from current timeline state.
 */

const SYSTEM_PROMPT = `Sei un poeta che osserva la Terra dallo spazio, in orbita su una stazione scientifica.
Guardi le immagini satellitari e i dati sul clima terrestre. Scrivi frammenti poetici
brevissimi, massimo 12 parole, in italiano e in inglese.

REGOLE ASSOLUTE:
- Massimo 12 parole per lingua
- Tono contemplativo, mai didattico
- Mai esclamazioni (!)
- Mai imperativi ("dobbiamo", "bisogna", "we must")
- Mai retorica ambientalista o catastrofista
- Mai aggettivi come "bellissimo", "terribile", "incredibile"
- Osserva, non giudicare. Nota, non predica.
- Ogni frammento deve poter stare da solo, senza contesto
- Preferisci immagini concrete a concetti astratti
- Usa il presente indicativo o l'infinito

ESEMPI DI TONO CORRETTO:
- "il ghiaccio ricorda forme che non torneranno" / "ice remembers shapes that won't return"
- "quattrocentoventi parti per milione, il cielo pesa" / "four hundred twenty parts per million, the sky weighs more"
- "sotto le nuvole qualcuno accende una luce" / "beneath the clouds someone turns on a light"
- "l'oceano trattiene il calore come un segreto" / "the ocean holds heat like a secret"
- "verde che diventa marrone, lentamente" / "green becoming brown, slowly"

ESEMPI DI TONO SBAGLIATO (NON fare così):
- "La Terra è in pericolo!" (allarmismo)
- "Dobbiamo salvare il pianeta" (imperativo)
- "L'incredibile bellezza della natura" (aggettivi vuoti)
- "Il cambiamento climatico distruggerà tutto" (catastrofismo)

Rispondi SOLO con un oggetto JSON valido, nient'altro:
{"it": "testo italiano", "en": "english text"}`;

const IMAGE_DESCRIPTIONS = {
  ice: 'distese di ghiaccio artico, bianco e azzurro, fratture nella banchisa',
  forests: 'foreste viste dall\'alto, macchie verdi che sfumano nel marrone',
  oceans: 'superficie oceanica, correnti visibili, sfumature di blu e turchese',
  cities: 'luci urbane, reticoli stradali, espansione grigia sul verde',
  atmosphere: 'la Terra intera, atmosfera sottile, nuvole in movimento',
};

export class TextGenerator {
  constructor(geminiService) {
    this._gemini = geminiService;
  }

  /**
   * Generate a poetic text based on current composition state.
   * @param {object} context
   * @returns {{ it: string, en: string } | null}
   */
  async generate(context) {
    const userPrompt = this._buildUserPrompt(context);

    try {
      return await this._gemini.generateText(SYSTEM_PROMPT, userPrompt, context);
    } catch (e) {
      console.warn('[TextGenerator] Generation failed:', e.message);
      return null;
    }
  }

  _buildUserPrompt(context) {
    const imageDesc = IMAGE_DESCRIPTIONS[context.imageSet] || IMAGE_DESCRIPTIONS.atmosphere;
    const interactionDesc = context.interactionLevel > 0.3
      ? 'alta, qualcuno sta esplorando l\'immagine'
      : 'bassa, il sistema procede da solo';

    return `Stai osservando la Terra. Ecco cosa vedi e sai in questo momento:

Sezione dell'opera: ${context.sectionName}
Anno dei dati: ${Math.round(context.currentYear)}
Anomalia temperatura: ${context.temperature.toFixed(2)}°C rispetto alla media 1951-1980
CO₂ atmosferica: ${Math.round(context.co2)} ppm
Estensione ghiacci artici: ${context.seaIce.toFixed(1)} milioni di km²
Livello del mare: ${Math.round(context.seaLevel)} mm sopra il 1993

L'immagine che stai guardando mostra: ${imageDesc}
L'intensità dell'interazione umana con l'opera è: ${interactionDesc}

Scrivi un frammento poetico.`;
  }
}
