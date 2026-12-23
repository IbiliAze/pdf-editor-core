////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Anchor, Kbd, Text } from '@mantine/core';
import { eightmileUrl, REPORT_URL } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
import { registry } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './HelpDialog.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
import Section from './Section';
////////////////////////////////////////////////////////////////////////////////////////??

const SHORTCUTS: [keys: string[], what: string][] = [
  [['Cmd/Ctrl', 'K'], 'Find a command, a tool or a panel by its name'],
  [['Cmd/Ctrl', 'Z'], 'Undo'],
  [['Shift', 'Cmd/Ctrl', 'Z'], 'Redo'],
  [['Cmd/Ctrl', 'F'], 'Find in document'],
  [['Cmd/Ctrl', 'S'], 'Download'],
  [['Cmd/Ctrl', 'D'], 'Duplicate the selection'],
  [['Cmd/Ctrl', '+ or −'], 'Zoom in and out'],
  [['Cmd/Ctrl', '0'], 'Fit the page to the window'],
  [['Arrow keys'], 'Nudge the selection, Shift for larger steps'],
  [['Delete'], 'Remove the selection'],
  [['Esc'], 'Finish editing, then clear the selection'],
  [['Enter'], 'Apply a line edit'],
  [['Cmd/Ctrl', 'Enter'], 'Apply a paragraph edit'],
  [['Shift', 'drag'], 'Square, circle, or 45 degree line'],
  [['Shift or Cmd/Ctrl', 'click'], 'Add to the selection'],
];

const HelpDialog = () => {
  const isOpen = useEditor(s => s.helpOpen);
  if (!isOpen) return null;
  return (
    <Modal title="Shortcuts and tools" width={580} onClose={() => editor.set({ helpOpen: false })}>
      <Section title="Keyboard">
        <table className={classes.table}>
          <tbody>
            {SHORTCUTS.map(([keys, what]) => (
              <tr key={what}>
                <th scope="row">
                  {keys.map(key => (
                    <Kbd key={key} size="xs">
                      {key}
                    </Kbd>
                  ))}
                </th>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Tools">
        <table className={classes.table}>
          <tbody>
            {registry().tools.map(({ id, label, hint, icon: Icon }) => (
              <tr key={id}>
                <th scope="row">
                  <Icon size={18} aria-hidden />
                  {label}
                </th>
                <td>{hint}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Your document">
        <Text size="sm" c="dimmed">
          Your PDF is opened, edited and written entirely in this browser. If you have an account, the server keeps your account and sign-in details and the
          file name, page count and size of each download, as the{' '}
          <Anchor href="/privacy" target="_blank" rel="noopener">
            privacy notice
          </Anchor>{' '}
          sets out.
        </Text>
      </Section>

      <Section title="Problems and ideas">
        <Text size="sm" c="dimmed">
          Tell us what went wrong or what is missing{' '}
          <Anchor href={REPORT_URL} target="_blank" rel="noopener noreferrer">
            on GitHub
          </Anchor>
          , where you need an account of theirs. Everyone can read what is posted there, so leave out private details and never attach a private PDF.
        </Text>
      </Section>

      <Section title="About">
        <Text size="sm" c="dimmed">
          Eight Mile PDF is free, built by Eight Mile. We design websites and build web apps and SaaS products for businesses. If you need something built,{' '}
          <Anchor href={eightmileUrl('help')} target="_blank" rel="noopener">
            see what we do
          </Anchor>
          .
        </Text>
      </Section>
    </Modal>
  );
};

export default HelpDialog;
