import { TestBed } from '@angular/core/testing';
import { parseWeightFromLine, WeighbridgeService } from './weighbridge.service';

describe('parseWeightFromLine', () => {
  it('reads a positive signed reading with a space between the sign and the digits', () => {
    expect(parseWeightFromLine('ST,GS,+ 12.340 kg')).toBe(12.34);
  });

  it('reads a negative signed reading with no space and leading zeros', () => {
    expect(parseWeightFromLine('US,NT,-0004.5')).toBe(-4.5);
  });

  it('reads a bare unsigned integer with no surrounding text', () => {
    expect(parseWeightFromLine('12340')).toBe(12340);
  });

  it('returns null when the line has no number at all', () => {
    expect(parseWeightFromLine('NO DATA')).toBeNull();
  });
});

describe('WeighbridgeService', () => {
  let service: WeighbridgeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WeighbridgeService);
  });

  it('starts with the default baud rate', () => {
    expect(service.baudRate()).toBe(9600);
  });

  it('reports its initial connection status consistently with whether the browser supports Web Serial', () => {
    expect(service.status()).toBe(service.isSupported ? 'not-connected' : 'not-supported');
  });

  it('fetchWeight() is a no-op with nothing live to capture yet', () => {
    service.fetchWeight();
    expect(service.fetchedWeightKg()).toBeNull();
  });

  it('clearLog() leaves an already-empty raw log empty', () => {
    service.clearLog();
    expect(service.rawLog()).toEqual([]);
  });

  it('setBaudRate() takes effect while not connected', () => {
    service.setBaudRate(19200);
    expect(service.baudRate()).toBe(19200);
  });
});
