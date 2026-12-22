////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { placeSignature, useSigning } from '../application/images';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SignatureModal from './SignatureModal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Opens where the page was pressed with the signature tool. */
const SignatureDialog = () => {
  const isOpen = useSigning(s => s.spot !== null);
  return isOpen ? <SignatureModal onClose={() => useSigning.setState({ spot: null })} onPick={dataUrl => void placeSignature(dataUrl)} /> : null;
};

export default SignatureDialog;
