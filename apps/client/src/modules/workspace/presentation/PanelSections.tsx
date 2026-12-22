////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { registry } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////////??

/** The parts of a shared panel, each from the context it belongs to. */
const PanelSections = ({ panel }: { panel: string }) =>
  registry()
    .sections.filter(section => section.panel === panel)
    .map(({ name, Component }) => <Component key={name} />);

export default PanelSections;
