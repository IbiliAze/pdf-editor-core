////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Icon } from '@eightmile/icons';
import { IconCalendar, IconSignature } from '@eightmile/icons/dynamic';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FieldKind } from '../domain/fieldElement';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconDropdown, IconRadioButton, IconTextField, IconTickBox } from '../../../components/icons';
////////////////////////////////////////////////////////////////////////////////////////??

export const ICONS: Record<FieldKind, Icon> = {
  text: IconTextField,
  checkbox: IconTickBox,
  radio: IconRadioButton,
  dropdown: IconDropdown,
  date: IconCalendar,
  signature: IconSignature,
};
