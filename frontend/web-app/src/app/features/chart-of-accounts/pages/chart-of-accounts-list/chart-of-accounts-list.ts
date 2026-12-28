import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ChartOfAccountService } from '../../../../core/services/chart-of-account.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { ChartOfAccountSummary, ChartOfAccountType } from '../../../../shared/models/chart-of-account.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// Standard 3-level hierarchical Chart of Accounts numbering: Group (10000 Assets / 20000
// Liabilities / 30000 Expenses) -> Subgroup (e.g. 11000 Duties & Taxes) -> Account (e.g. 11100
// CGST Input Credit). Group and subgroup rows are synthesized here from accountNumber (never
// stored as their own chart_of_accounts rows), since nothing posts against a group/subgroup
// header itself - account_code remains the only thing posting code addresses.
const ACCOUNT_GROUPS: { type: ChartOfAccountType; groupNumber: string; groupLabel: string }[] = [
  { type: 'ASSET', groupNumber: '10000', groupLabel: 'Assets' },
  { type: 'LIABILITY', groupNumber: '20000', groupLabel: 'Liabilities' },
  { type: 'EXPENSE', groupNumber: '30000', groupLabel: 'Expenses' },
];

// Subgroup labels, keyed by the subgroup number (accountNumber's first 2 digits + '000'). Falls
// back to the subgroup number itself if a future account introduces an unlisted subgroup.
const SUBGROUP_LABELS: Record<string, string> = {
  '11000': 'Duties & Taxes',
  '21000': 'Sundry Creditors',
  '31000': 'Purchase & Direct Expenses',
};

function subgroupNumberOf(accountNumber: string): string {
  return `${accountNumber.slice(0, 2)}000`;
}

interface AccountSubgroupView {
  subgroupNumber: string;
  subgroupLabel: string;
  accounts: ChartOfAccountSummary[];
}

interface AccountGroupView {
  groupNumber: string;
  groupLabel: string;
  subgroups: AccountSubgroupView[];
}

@Component({
  selector: 'app-chart-of-accounts-list-page',
  imports: [FormsModule, AlertComponent, SelectComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './chart-of-accounts-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartOfAccountsListPage {
  private readonly organizationService = inject(OrganizationService);
  private readonly chartOfAccountService = inject(ChartOfAccountService);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );

  protected readonly selectedOrganizationId = signal('');
  protected readonly accounts = signal<ChartOfAccountSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly accountGroups = computed<AccountGroupView[]>(() => {
    const accounts = this.accounts();
    return ACCOUNT_GROUPS.map((group) => {
      const groupAccounts = accounts.filter((account) => account.accountType === group.type);
      const subgroupNumbers = Array.from(new Set(groupAccounts.map((account) => subgroupNumberOf(account.accountNumber)))).sort();

      const subgroups: AccountSubgroupView[] = subgroupNumbers.map((subgroupNumber) => ({
        subgroupNumber,
        subgroupLabel: SUBGROUP_LABELS[subgroupNumber] ?? subgroupNumber,
        accounts: groupAccounts
          .filter((account) => subgroupNumberOf(account.accountNumber) === subgroupNumber)
          .sort((a, b) => a.accountNumber.localeCompare(b.accountNumber)),
      }));

      return { groupNumber: group.groupNumber, groupLabel: group.groupLabel, subgroups };
    }).filter((group) => group.subgroups.length > 0);
  });

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // rather than forcing an extra click on a dropdown with only one option.
        if (organizations.length === 1 && !this.selectedOrganizationId()) {
          this.onOrganizationChange(organizations[0].id);
        }
      });
  }

  protected onOrganizationChange(organizationId: string): void {
    this.selectedOrganizationId.set(organizationId);
    this.accounts.set([]);
    this.loadError.set(null);

    if (!organizationId) return;

    this.loading.set(true);
    this.chartOfAccountService.listChartOfAccounts(organizationId).subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(extractApiError(error).message);
        this.loading.set(false);
      },
    });
  }
}
