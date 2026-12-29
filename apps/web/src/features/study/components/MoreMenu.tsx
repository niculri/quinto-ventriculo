// «Más» of the study screen in the full mode: the card's material, report, bury, suspend, flag and the deck's options.
// `hint` puts the one-time tip on its button until it opens.
import { Link } from 'react-router';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Flag, MessageSquareWarning } from 'lucide-react';
import { FLAGS } from '@qv/study';
import type { HideAction } from '@qv/study';
import { MenuRoot } from '../../../shared/ui/MenuRoot';
import type { CardMaterial } from '../model/material';
import { MaterialItems } from './MaterialItems';
import { materialItemsStrings } from './strings/MaterialItems.strings';
import { MENU_ITEM, MoreContent, MoreTrigger, shortcut } from './MoreMenuParts';
import { moreMenuStrings } from './strings/MoreMenu.strings';

export function MoreMenu({
  disabled,
  onBury,
  onFlag,
  currentFlag,
  optionsPath,
  onReport,
  material,
  revealed,
  hint,
  onHintSeen,
}: {
  disabled: boolean;
  onBury: (action: HideAction) => void;
  onFlag: (flag: number) => void;
  currentFlag: number;
  optionsPath: string;
  onReport: () => void;
  material: CardMaterial | null;
  revealed: boolean;
  hint: boolean;
  onHintSeen: () => void;
}) {
  return (
    <MenuRoot
      closeOnly
      onOpenChange={(open) => {
        if (open && hint) onHintSeen();
      }}
    >
      <MoreTrigger hint={hint ? materialItemsStrings.material.hint : undefined} />
      <MoreContent>
        <MaterialItems material={material} revealed={revealed} />
        <Menu.Item className={MENU_ITEM} disabled={disabled} onSelect={onReport}>
          <MessageSquareWarning className="size-4 text-muted" aria-hidden="true" />{' '}
          {moreMenuStrings.menu.report}
        </Menu.Item>
        <Menu.Separator className="my-1 h-px bg-border" />
        <Menu.Item className={MENU_ITEM} disabled={disabled} onSelect={() => onBury('bury_card')}>
          {moreMenuStrings.menu.buryCard} {shortcut('-')}
        </Menu.Item>
        <Menu.Item className={MENU_ITEM} disabled={disabled} onSelect={() => onBury('bury_note')}>
          {moreMenuStrings.menu.buryNote} {shortcut('=')}
        </Menu.Item>
        <Menu.Item
          className={MENU_ITEM}
          disabled={disabled}
          onSelect={() => onBury('suspend_card')}
        >
          {moreMenuStrings.menu.suspendCard} {shortcut('@')}
        </Menu.Item>
        <Menu.Item
          className={MENU_ITEM}
          disabled={disabled}
          onSelect={() => onBury('suspend_note')}
        >
          {moreMenuStrings.menu.suspendNote} {shortcut('!')}
        </Menu.Item>
        <Menu.Separator className="my-1 h-px bg-border" />
        <FlagsSubmenu disabled={disabled} currentFlag={currentFlag} onFlag={onFlag} />
        <Menu.Separator className="my-1 h-px bg-border" />
        <Menu.Item asChild className={MENU_ITEM}>
          <Link to={optionsPath}>{moreMenuStrings.menu.options}</Link>
        </Menu.Item>
      </MoreContent>
    </MenuRoot>
  );
}

function FlagsSubmenu({
  disabled,
  currentFlag,
  onFlag,
}: {
  disabled: boolean;
  currentFlag: number;
  onFlag: (flag: number) => void;
}) {
  return (
    <Menu.Sub>
      <Menu.SubTrigger className={MENU_ITEM} disabled={disabled}>
        <Flag className="size-4 text-muted" aria-hidden="true" /> {moreMenuStrings.menu.flag}
      </Menu.SubTrigger>
      <Menu.Portal>
        <Menu.SubContent
          sideOffset={4}
          className="z-50 w-52 rounded-xl border border-border bg-surface p-1.5 shadow-soft"
        >
          {FLAGS.map((f) => (
            <Menu.CheckboxItem
              key={f.flag}
              className={MENU_ITEM}
              checked={currentFlag === f.flag}
              onSelect={() => onFlag(f.flag)}
            >
              <Flag
                className="size-4"
                style={{ color: f.color, fill: f.color }}
                aria-hidden="true"
              />
              {f.label} {shortcut(`Ctrl+${f.flag}`)}
            </Menu.CheckboxItem>
          ))}
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  );
}
