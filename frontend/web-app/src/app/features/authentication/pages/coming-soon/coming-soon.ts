import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandNameComponent } from '../../../../shared/components/brand/brand-name';

@Component({
  selector: 'app-coming-soon-page',
  imports: [RouterLink, BrandNameComponent],
  templateUrl: './coming-soon.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoonPage {
  readonly title = input('Coming soon');
  readonly message = input('This part of the ERP Platform has not been built yet.');
  readonly backLink = input('/login');
  readonly backLabel = input('Back to Sign In');
}
