////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { PanelBody, PanelSections } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is true of the whole document rather than of one page. */
const DocumentPanel = () => (
  <PanelBody>
    <PanelSections panel="document" />
  </PanelBody>
);

export default DocumentPanel;
