import { Component, computed, input } from '@angular/core';
import {
  LucideArrowLeftRight,
  LucideBarcode,
  LucideBox,
  LucideCheck,
  LucideChevronDown,
  LucideChevronLeft,
  LucideChevronRight,
  LucideDollarSign,
  LucideDownload,
  LucideEye,
  LucideFunnel,
  LucideHouse,
  LucideIdCard,
  LucideLayers,
  LucideLogOut,
  LucideMenu,
  LucidePackage,
  LucidePanelLeft,
  LucidePercent,
  LucidePlus,
  LucidePrinter,
  LucideRuler,
  LucideSearch,
  LucideSettings,
  LucideShield,
  LucideShoppingCart,
  LucideSquarePen,
  LucideTag,
  LucideTrash2,
  LucideTriangleAlert,
  LucideTruck,
  LucideUpload,
  LucideUser,
  LucideUsers,
  LucideWarehouse,
  LucideX,
  type LucideIconData,
} from '@lucide/angular';

/**
 * Nombres internos → datos SVG de Lucide (sin montar sus componentes: así no dispara
 * `inject(LUCIDE_CONFIG)` fuera de contexto, NG0203 en Angular 22).
 */
const ICONS: Record<string, LucideIconData> = {
  box: LucideBox.icon,
  tag: LucideTag.icon,
  barcode: LucideBarcode.icon,
  layers: LucideLayers.icon,
  ruler: LucideRuler.icon,
  dollar: LucideDollarSign.icon,
  percent: LucidePercent.icon,
  plus: LucidePlus.icon,
  search: LucideSearch.icon,
  settings: LucideSettings.icon,
  shield: LucideShield.icon,
  user: LucideUser.icon,
  edit: LucideSquarePen.icon,
  trash: LucideTrash2.icon,
  eye: LucideEye.icon,
  x: LucideX.icon,
  download: LucideDownload.icon,
  upload: LucideUpload.icon,
  menu: LucideMenu.icon,
  alert: LucideTriangleAlert.icon,
  'chevron-left': LucideChevronLeft.icon,
  'chevron-right': LucideChevronRight.icon,
  'chevron-down': LucideChevronDown.icon,
  'panel-left': LucidePanelLeft.icon,
  printer: LucidePrinter.icon,
  home: LucideHouse.icon,
  cart: LucideShoppingCart.icon,
  truck: LucideTruck.icon,
  users: LucideUsers.icon,
  'id-card': LucideIdCard.icon,
  logout: LucideLogOut.icon,
  filter: LucideFunnel.icon,
  check: LucideCheck.icon,
  warehouse: LucideWarehouse.icon,
  package: LucidePackage.icon,
  arrows: LucideArrowLeftRight.icon,
};

export type IconName = keyof typeof ICONS;

type IconNode = LucideIconData['node'][number];

@Component({
  selector: 'app-icon',
  templateUrl: './icon.html',
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(18);

  protected readonly nodes = computed<IconNode[]>(() => ICONS[this.name()]?.node ?? []);
}
