import { Injectable, signal } from '@angular/core';

export type WeighbridgeConnectionStatus = 'not-supported' | 'not-connected' | 'connecting' | 'connected' | 'error';

export const WEIGHBRIDGE_BAUD_RATES = [1200, 2400, 4800, 9600, 14400, 19200, 38400, 57600, 115200] as const;

const DEFAULT_BAUD_RATE = 9600;
const MAX_RAW_LOG_LINES = 30;

// Every indicator brand formats its serial output differently (e.g. "ST,GS,+ 12.340 kg",
// "US,NT,-0004.5", or a bare "12340") - this pulls out the first signed decimal number in a line
// regardless of the surrounding text, rather than trying to parse any particular protocol.
const WEIGHT_PATTERN = /([+-])?\s*(\d+(?:\.\d+)?)/;

export function parseWeightFromLine(line: string): number | null {
  const match = WEIGHT_PATTERN.exec(line);
  if (!match) return null;
  const magnitude = Number(match[2]);
  if (Number.isNaN(magnitude)) return null;
  return match[1] === '-' ? -magnitude : magnitude;
}

/**
 * Holds the single, app-wide Web Serial connection to a weighbridge indicator. A COM port can
 * only be held open by one connection at a time, so every screen that needs a live reading
 * (Settings test page now; Gate Entry / GRN / First & Second Weighment / Direct Dispatch later)
 * injects this same `providedIn: 'root'` singleton rather than opening its own port.
 */
@Injectable({ providedIn: 'root' })
export class WeighbridgeService {
  readonly isSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  private readonly statusSignal = signal<WeighbridgeConnectionStatus>(this.isSupported ? 'not-connected' : 'not-supported');
  private readonly portLabelSignal = signal<string | null>(null);
  private readonly baudRateSignal = signal<number>(DEFAULT_BAUD_RATE);
  private readonly errorMessageSignal = signal<string | null>(null);
  private readonly liveWeightKgSignal = signal<number | null>(null);
  private readonly rawLineSignal = signal<string | null>(null);
  private readonly fetchedWeightKgSignal = signal<number | null>(null);
  private readonly rawLogSignal = signal<string[]>([]);

  readonly status = this.statusSignal.asReadonly();
  readonly portLabel = this.portLabelSignal.asReadonly();
  readonly baudRate = this.baudRateSignal.asReadonly();
  readonly errorMessage = this.errorMessageSignal.asReadonly();
  readonly liveWeightKg = this.liveWeightKgSignal.asReadonly();
  readonly rawLine = this.rawLineSignal.asReadonly();
  readonly fetchedWeightKg = this.fetchedWeightKgSignal.asReadonly();
  readonly rawLog = this.rawLogSignal.asReadonly();

  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private readLoopAbort = false;

  constructor() {
    if (!this.isSupported) return;

    navigator.serial!.addEventListener('disconnect', () => this.handleDisconnect());
    void this.tryAutoReconnect();
  }

  setBaudRate(baudRate: number): void {
    if (this.statusSignal() === 'connected' || this.statusSignal() === 'connecting') return;
    this.baudRateSignal.set(baudRate);
  }

  async connect(): Promise<void> {
    if (!this.isSupported || this.statusSignal() === 'connecting' || this.statusSignal() === 'connected') return;

    this.errorMessageSignal.set(null);
    this.statusSignal.set('connecting');

    try {
      const port = await navigator.serial!.requestPort();
      await this.openPort(port);
    } catch (error) {
      // requestPort() rejects with NotFoundError when the user just dismisses the picker - that's
      // not a hardware failure worth surfacing as an error, just back to "Not Connected".
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        this.statusSignal.set('not-connected');
        return;
      }
      this.statusSignal.set('error');
      this.errorMessageSignal.set(error instanceof Error ? error.message : 'Failed to open the serial port.');
    }
  }

  async disconnect(): Promise<void> {
    this.readLoopAbort = true;

    try {
      await this.reader?.cancel();
    } catch {
      // The port may already be gone - nothing to clean up.
    }
    this.reader = null;

    try {
      await this.port?.close();
    } catch {
      // Already closed/unplugged.
    }

    this.resetConnectionState();
  }

  fetchWeight(): void {
    this.fetchedWeightKgSignal.set(this.liveWeightKgSignal());
  }

  clearLog(): void {
    this.rawLogSignal.set([]);
  }

  private async tryAutoReconnect(): Promise<void> {
    const ports = await navigator.serial!.getPorts();
    const [previouslyAuthorizedPort] = ports;
    if (previouslyAuthorizedPort) {
      await this.openPort(previouslyAuthorizedPort);
    }
  }

  private async openPort(port: SerialPort): Promise<void> {
    this.statusSignal.set('connecting');

    try {
      await port.open({ baudRate: this.baudRateSignal() });
      this.port = port;

      const info = port.getInfo();
      this.portLabelSignal.set(
        info.usbVendorId != null
          ? `USB ${info.usbVendorId.toString(16).toUpperCase()}:${(info.usbProductId ?? 0).toString(16).toUpperCase()}`
          : 'Serial port',
      );

      this.errorMessageSignal.set(null);
      this.statusSignal.set('connected');
      void this.startReadLoop(port);
    } catch (error) {
      this.port = null;
      this.statusSignal.set('error');
      this.errorMessageSignal.set(error instanceof Error ? error.message : 'Failed to open the serial port.');
    }
  }

  private async startReadLoop(port: SerialPort): Promise<void> {
    if (!port.readable) return;

    this.readLoopAbort = false;
    const textDecoder = new TextDecoderStream();
    const readableClosed = port.readable.pipeTo(textDecoder.writable as WritableStream<Uint8Array>).catch(() => {});
    const reader = textDecoder.readable.getReader();
    this.reader = reader;

    let buffer = '';
    try {
      while (!this.readLoopAbort) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          this.handleLine(line);
        }
      }
    } catch {
      // The port was dropped mid-read (unplugged, driver reset) - the `disconnect` listener on
      // navigator.serial is responsible for resetting state, not this loop.
    } finally {
      reader.releaseLock();
      await readableClosed;
    }
  }

  private handleLine(rawLine: string): void {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    this.rawLineSignal.set(trimmed);
    this.rawLogSignal.update((log) => [trimmed, ...log].slice(0, MAX_RAW_LOG_LINES));

    const weight = parseWeightFromLine(trimmed);
    if (weight !== null) {
      this.liveWeightKgSignal.set(weight);
    }
  }

  private handleDisconnect(): void {
    this.readLoopAbort = true;
    this.reader = null;
    this.port = null;
    this.resetConnectionState();
    this.errorMessageSignal.set('The weighbridge was disconnected.');
  }

  private resetConnectionState(): void {
    this.port = null;
    this.statusSignal.set('not-connected');
    this.portLabelSignal.set(null);
    this.liveWeightKgSignal.set(null);
    this.rawLineSignal.set(null);
  }
}
