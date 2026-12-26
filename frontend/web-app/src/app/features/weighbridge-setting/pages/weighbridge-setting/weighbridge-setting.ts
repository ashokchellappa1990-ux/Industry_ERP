import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { WEIGHBRIDGE_BAUD_RATES, WeighbridgeService } from '../../../../core/services/weighbridge.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';

const BAUD_RATE_OPTIONS: SelectOption[] = WEIGHBRIDGE_BAUD_RATES.map((rate) => ({ value: String(rate), label: String(rate) }));

const STATUS_LABELS: Record<string, string> = {
  'not-supported': 'Not Supported',
  'not-connected': 'Not Connected',
  connecting: 'Connecting…',
  connected: 'Connected',
  error: 'Error',
};

@Component({
  selector: 'app-weighbridge-setting-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, PageHeaderComponent],
  templateUrl: './weighbridge-setting.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeighbridgeSettingPage {
  protected readonly weighbridgeService = inject(WeighbridgeService);

  protected readonly baudRateOptions = BAUD_RATE_OPTIONS;
  // A one-field FormGroup rather than a standalone [formControl], to match the formControlName
  // convention every other page in this app uses for its fields.
  protected readonly form = new FormGroup({
    baudRate: new FormControl(String(this.weighbridgeService.baudRate()), { nonNullable: true }),
  });

  protected readonly status = this.weighbridgeService.status;
  protected readonly statusLabel = computed(() => STATUS_LABELS[this.status()]);
  protected readonly portLabel = this.weighbridgeService.portLabel;
  protected readonly errorMessage = this.weighbridgeService.errorMessage;
  protected readonly liveWeightKg = this.weighbridgeService.liveWeightKg;
  protected readonly rawLine = this.weighbridgeService.rawLine;
  protected readonly fetchedWeightKg = this.weighbridgeService.fetchedWeightKg;
  protected readonly rawLog = this.weighbridgeService.rawLog;

  protected readonly isConnected = computed(() => this.status() === 'connected');
  protected readonly isConnecting = computed(() => this.status() === 'connecting');

  constructor() {
    // The baud rate is only ever changed while disconnected - Angular's standard way to lock a
    // standalone FormControl (no parent FormGroup here, nothing to submit) is disable()/enable(),
    // which SelectComponent already honours via its ControlValueAccessor's setDisabledState().
    effect(() => {
      if (this.isConnected() || this.isConnecting()) {
        this.form.controls.baudRate.disable({ emitEvent: false });
      } else {
        this.form.controls.baudRate.enable({ emitEvent: false });
      }
    });

    this.form.controls.baudRate.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.weighbridgeService.setBaudRate(Number(value)));
  }

  protected formatWeight(weightKg: number | null): string {
    return weightKg === null ? '—' : weightKg.toFixed(3);
  }

  protected connect(): void {
    void this.weighbridgeService.connect();
  }

  protected disconnect(): void {
    void this.weighbridgeService.disconnect();
  }

  protected fetchWeight(): void {
    this.weighbridgeService.fetchWeight();
  }

  protected clearLog(): void {
    this.weighbridgeService.clearLog();
  }
}
