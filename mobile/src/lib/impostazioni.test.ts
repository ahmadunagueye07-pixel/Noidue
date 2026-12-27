import { describe, expect, it } from 'vitest';
import {
  MORNING_TIMES,
  RITUAL_TIMES,
  avvisiSub,
  closedCopy,
  comeBackMessage,
  deleteText,
  deletedLine,
  leaveCopy,
  startOverText,
  exportFileName,
  morningSub,
  ritualSub,
  ritualTimeSoon,
  ritualToast,
  timeChoices,
  togetherSince,
  photoLink,
  photoToast,
  photoWho,
} from './impostazioni';

describe('timeChoices', () => {
  it('the four evening times of the mockup', () => {
    expect(timeChoices(RITUAL_TIMES, '20:30')).toEqual(['20:00', '20:30', '21:00', '21:30']);
  });
  it('keeps a current time that is not one of them, in order', () => {
    expect(timeChoices(RITUAL_TIMES, '22:15')).toEqual([
      '20:00',
      '20:30',
      '21:00',
      '21:30',
      '22:15',
    ]);
    expect(timeChoices(RITUAL_TIMES, '19:45')[0]).toBe('19:45');
  });
  it('no current time: the base list alone', () => {
    expect(timeChoices(MORNING_TIMES, null)).toEqual(['07:00', '07:30', '08:00', '08:30', '09:00']);
  });
});

describe('ritualTimeSoon (test builds)', () => {
  it("the time in 2 minutes, on the couple's clock", () => {
    const now = new Date('2026-12-21T11:18:30Z');
    expect(ritualTimeSoon(now, 'Europe/Rome')).toBe('12:20');
    expect(ritualTimeSoon(now, 'Africa/Dakar')).toBe('11:20');
  });
  it('nothing at 23:30 or later: the server would refuse it', () => {
    expect(ritualTimeSoon(new Date('2026-12-21T22:27:59Z'), 'Europe/Rome')).toBe('23:29');
    expect(ritualTimeSoon(new Date('2026-12-21T22:28:00Z'), 'Europe/Rome')).toBeNull();
  });
  it('never tomorrow', () => {
    expect(ritualTimeSoon(new Date('2026-12-21T22:59:00Z'), 'Europe/Rome')).toBeNull();
  });
  it('just after midnight is still today', () => {
    expect(ritualTimeSoon(new Date('2026-12-21T23:10:00Z'), 'Europe/Rome')).toBe('00:12');
  });
  it("an unknown zone: this phone's own clock", () => {
    expect(ritualTimeSoon(new Date('2026-12-21T05:00:00Z'), 'Not/A_Zone')).toMatch(
      /^([01]\d|2[0-3]):[0-5]\d$/,
    );
  });
});

describe('ritual time copy', () => {
  it('tonight or tomorrow, and the partner is told', () => {
    expect(ritualToast('21:00', false, 'Marco')).toBe(
      'Da stasera alle 21:00. Marco riceve un avviso.',
    );
    expect(ritualToast('21:00', true, 'Marco')).toBe(
      'Da domani alle 21:00. Marco riceve un avviso.',
    );
    expect(ritualToast('21:00', false, null)).toBe(
      'Da stasera alle 21:00. Il tuo partner riceve un avviso.',
    );
  });
  it('the row says when a change only starts tomorrow', () => {
    expect(ritualSub(false)).toBe('La stessa ora per voi due');
    expect(ritualSub(true)).toBe('Cambia da domani, per voi due');
  });
});

describe('notifications copy', () => {
  it('avvisi name the partner', () => {
    expect(avvisiSub('Marco')).toBe('Solo la domanda e i gesti di Marco');
    expect(avvisiSub(null)).toBe('Solo la domanda e i gesti del tuo partner');
  });
  it('morning weather: off, on at a time, or waiting for avvisi', () => {
    expect(morningSub(null, true)).toBe('Un promemoria per dire come stai');
    expect(morningSub('08:00', true)).toBe('Ogni mattina alle 08:00');
    expect(morningSub('08:00', false)).toBe('Prima attiva gli avvisi');
  });
});

describe('togetherSince', () => {
  it('the day the partner joined, in Italian', () => {
    expect(togetherSince('2026-08-07T09:30:00.000Z')).toBe('Dal 7 agosto 2026');
    expect(togetherSince('2026-08-08T09:30:00.000Z')).toBe("Dall'8 agosto 2026");
  });
  it('nothing before the partner joined', () => {
    expect(togetherSince(null)).toBeNull();
  });
});

describe('closedCopy', () => {
  it('who left, and until when everything waits for them', () => {
    const c = closedCopy({ at: '2026-12-01T10:00:00.000Z', formerMemberName: 'Marco' });
    expect(c.title).toBe('Marco ha lasciato lo spazio');
    expect(c.line).toBe(
      'Le vostre risposte restano al sicuro fino al 31 dicembre 2026. Se Marco torna con il vostro link, ripartite da dove eravate.',
    );
    expect(c.share).toBe('Invia il link a Marco');
    expect(
      closedCopy({ at: '2026-12-12T10:00:00.000Z', formerMemberName: 'Marco' }).line,
    ).toContain("al sicuro fino all'11 gennaio 2027.");
  });
  it('a missing first name stays gentle', () => {
    expect(closedCopy({ at: '2026-12-01T10:00:00.000Z', formerMemberName: null }).title).toBe(
      'Il tuo partner ha lasciato lo spazio',
    );
  });
});

describe('deletedLine', () => {
  it('names the partner who was told', () => {
    expect(deletedLine(true, 'Marco')).toBe(
      'Abbiamo cancellato il tuo account e i dati della coppia: risposte, meteo e progetti. Marco ha ricevuto un avviso.',
    );
  });
  it('a partner without a first name is still told', () => {
    expect(deletedLine(true, null)).toContain('Il tuo partner ha ricevuto un avviso.');
  });
  it('alone in the space: no one to tell', () => {
    expect(deletedLine(false, null)).toBe(
      'Abbiamo cancellato il tuo account e il tuo spazio di coppia.',
    );
  });
});

it('exportFileName follows the server name', () => {
  expect(exportFileName('2026-12-19T10:00:00.000Z')).toBe('noidue-2026-12-19.json');
});

describe('leaveCopy', () => {
  it('with a partner: they are told, everything waits 30 days', () => {
    expect(leaveCopy(true, 'Marco')).toEqual({
      row: 'Esci dallo spazio di coppia',
      title: 'Uscire dallo spazio di coppia?',
      text: 'Marco riceve un avviso, senza dettagli. Le vostre risposte restano archiviate per 30 giorni: se ci ripensate, ripartite da dove eravate.',
      confirm: 'Esci dallo spazio',
      cancel: 'Resto',
    });
  });
  it('still waiting: the space and its invite simply close', () => {
    const c = leaveCopy(false, null);
    expect(c.row).toBe('Chiudi lo spazio');
    expect(c.title).toBe('Chiudere lo spazio?');
    expect(c.text).toBe(
      "Nessuno è ancora entrato: chiudiamo lo spazio e l'invito non vale più. Potrai aprirne uno nuovo quando vuoi.",
    );
  });
});

describe('deleteText', () => {
  it('what is erased, and that the partner is told', () => {
    expect(deleteText(true, 'Marco')).toBe(
      'Cancelliamo il tuo account e i dati della coppia: risposte, meteo e progetti. Marco riceve un avviso e il vostro spazio si chiude.',
    );
  });
  it('alone: the account and the waiting space', () => {
    expect(deleteText(false, null)).toBe(
      "Cancelliamo il tuo account e il tuo spazio di coppia: l'invito non varrà più.",
    );
  });
});

describe('the one who stays', () => {
  it('sends the link back, with the first name', () => {
    expect(comeBackMessage('Marco', 'https://noidue.app/invito/GM7K2Q')).toBe(
      'Ciao Marco! Il nostro spazio su Noidue ti aspetta ancora: se vuoi tornare, entra da qui.\nhttps://noidue.app/invito/GM7K2Q',
    );
    expect(comeBackMessage(null, 'https://x/invito/A')).toMatch(/^Ciao! Il nostro spazio/);
  });
  it('starting over erases the shared space for good', () => {
    expect(startOverText('Marco')).toBe(
      'Cancelliamo per sempre lo spazio con Marco e le vostre risposte. Poi potrai aprirne uno nuovo.',
    );
    expect(startOverText(null)).toContain('lo spazio con il tuo partner');
  });
});

describe('photo du profil (textes)', () => {
  it('le lien de la carte dit ce qui va se passer', () => {
    expect(photoLink(false)).toBe('Aggiungi la tua foto');
    expect(photoLink(true)).toBe('Cambia la tua foto');
  });

  it('qui la voit, et où se choisit celle du partenaire', () => {
    expect(photoWho('Marco')).toEqual({
      seen: 'La vede solo Marco.',
      other: 'La foto di Marco si sceglie dal suo telefono.',
    });
    expect(photoWho(null)).toEqual({
      seen: 'La vedrà solo chi entra con te nello spazio di coppia.',
      other: null,
    });
    expect(photoWho('  ')).toEqual(photoWho(null));
  });

  it('les messages après un changement', () => {
    expect(photoToast('set')).toBe('Foto aggiornata.');
    expect(photoToast('removed')).toBe('Foto rimossa.');
  });
});
