import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface BreadcrumbItem {
  label: string;
  route?: string;
}

// The standard header for every feature page: breadcrumb trail, an icon, a title and an optional
// description, with slots for a leading icon and trailing actions (e.g. a "Back" button) so pages
// never build their own one-off header markup.
@Component({
  selector: 'app-page-header',
  imports: [RouterLink],
  template: `
    @if (breadcrumbs().length > 0) {
      <nav class="app-page-header__breadcrumb" aria-label="Breadcrumb">
        <ol>
          @for (item of breadcrumbs(); track item.label; let last = $last) {
            <li>
              @if (item.route && !last) {
                <a [routerLink]="item.route">{{ item.label }}</a>
              } @else if (last) {
                <span aria-current="page">{{ item.label }}</span>
              } @else {
                <span>{{ item.label }}</span>
              }
            </li>
          }
        </ol>
      </nav>
    }

    <div class="app-page-header__row">
      <div class="app-page-header__title-group">
        <span class="app-page-header__icon"><ng-content select="[page-header-icon]" /></span>
        <div>
          <h1 class="app-page-header__title">{{ title() }}</h1>
          @if (description()) {
            <p class="app-page-header__description">{{ description() }}</p>
          }
        </div>
      </div>
      <div class="app-page-header__actions"><ng-content select="[page-header-actions]" /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly breadcrumbs = input<BreadcrumbItem[]>([]);
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}
