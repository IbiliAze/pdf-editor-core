////////////////////////////////////////////////////////////////////////////////////?STORE
import type { AppDispatch } from '../../../store/configureStore';
import { apiError } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DownloadedFile, DownloadGate } from '../../export';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog } from './accountDialog';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { mayDownload, standingOf, type Standing } from '../domain/standing';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { accountApi } from '../infrastructure/accountApi';
////////////////////////////////////////////////////////////////////////////////////////??

const askStanding = async (dispatch: AppDispatch): Promise<Standing> => {
  const asked = dispatch(accountApi.endpoints.getAccount.initiate());
  try {
    const { data, error } = await asked;
    return standingOf({ account: data?.user, refusedWith: error ? (apiError(error)?.status ?? 0) : undefined });
  } finally {
    asked.unsubscribe();
  }
};

/** Lets a download go ahead with a confirmed account, and otherwise asks for one and remembers what was wanted. */
export const accountGate =
  (dispatch: AppDispatch): DownloadGate =>
  async run => {
    const start = async (): Promise<void> => {
      for (const file of await run()) record(dispatch, file);
    };
    const standing = await askStanding(dispatch);
    if (mayDownload(standing)) await start();
    else useAccountDialog.getState().open(standing === 'unconfirmed' ? 'sent' : 'signup', { waiting: start });
  };

/** Keeps the account's list of downloads. The person has their file already, so a failure here is not theirs to hear of. */
const record = (dispatch: AppDispatch, { fileName, pageCount, byteSize }: DownloadedFile): void => {
  void dispatch(accountApi.endpoints.recordDownload.initiate({ filename: fileName, pageCount, byteSize }, { track: false }));
};
