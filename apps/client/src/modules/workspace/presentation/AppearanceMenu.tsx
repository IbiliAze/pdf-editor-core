////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Menu, useComputedColorScheme, type MantineColorScheme } from '@mantine/core';
import { IconMoon, IconSun } from '@eightmile/icons/dynamic';
import { useId } from 'react';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useAppearance } from '../../../hooks/useAppearance';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { DEFAULT_SCHEME, GLASS_LABELS, GLASS_LEVELS, SCHEME_CHOICES, type GlassLevel } from '../../../theme/appearance';
////////////////////////////////////////////////////////////////////////////////////////??

/** How the editor looks in this browser. Two sets of radio items, so the menu stays open while they are tried. */
const AppearanceMenu = ({ folded = false }: { folded?: boolean }) => {
  const themeId = useId();
  const glassId = useId();
  const { scheme, setScheme, glass, setGlass } = useAppearance();
  const isDark = useComputedColorScheme(DEFAULT_SCHEME) === 'dark';

  return (
    <Menu position={folded ? 'right-end' : 'top-end'} width={200} offset={6}>
      <Menu.Target>
        <ActionIcon aria-label="Appearance" title="Appearance">
          {isDark ? <IconMoon size={18} aria-hidden /> : <IconSun size={18} aria-hidden />}
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {/* Each set is its own group: without one, every radio item in a menu would be a single set. */}
        <Menu.Label id={themeId}>Theme</Menu.Label>
        <div role="group" aria-labelledby={themeId}>
          <Menu.RadioGroup value={scheme} onChange={value => setScheme(value as MantineColorScheme)}>
            {SCHEME_CHOICES.map(({ value, label }) => (
              <Menu.RadioItem key={value} value={value}>
                {label}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </div>
        <Menu.Divider />
        <Menu.Label id={glassId}>Transparency</Menu.Label>
        <div role="group" aria-labelledby={glassId}>
          <Menu.RadioGroup value={glass} onChange={value => setGlass(value as GlassLevel)}>
            {GLASS_LEVELS.map(level => (
              <Menu.RadioItem key={level} value={level}>
                {GLASS_LABELS[level]}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </div>
      </Menu.Dropdown>
    </Menu>
  );
};

export default AppearanceMenu;
