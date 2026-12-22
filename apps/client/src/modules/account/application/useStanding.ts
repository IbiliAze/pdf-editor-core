////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Account } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { standingOf, type Standing } from '../domain/standing';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useGetAccountQuery } from '../infrastructure/accountApi';
////////////////////////////////////////////////////////////////////////////////////////??

/** Who is at this browser, asked for once and again whenever something may have changed it. */
export const useStanding = (options?: {
  pollingInterval?: number;
  refetchOnFocus?: boolean;
}): { standing: Standing; account: Account | undefined; ask: () => void } => {
  const { currentData, error, refetch } = useGetAccountQuery(undefined, options);
  const refusedWith = error ? (apiError(error)?.status ?? 0) : undefined;
  return {
    standing: standingOf({ account: currentData?.user, refusedWith }),
    account: refusedWith === undefined ? currentData?.user : undefined,
    ask: () => void refetch(),
  };
};
