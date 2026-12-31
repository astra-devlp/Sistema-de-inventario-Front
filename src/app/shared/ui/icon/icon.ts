import { Component, computed, input } from '@angular/core';
import { ICONS, IconNode } from './icon-data';

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  templateUrl: './icon.html',
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(18);

  protected readonly nodes = computed<IconNode[]>(() => ICONS[this.name()] ?? []);
}
