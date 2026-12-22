////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, type AccountBody, type BodyOf, type Download, type ResendVerificationBody, type ResponseOf } from '@pdf-editor/contracts';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { api } from '../../../store/api';
import type { RootState } from '../../../store/configureStore';
import { request } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////////////??

type Ok = ResponseOf<'signUp'>;
type SignedIn = ResponseOf<'signIn'>;

/** An answer that names the account is put in the cache as it is, so nothing has to be asked again. */
const adopt = async (
  _arg: unknown,
  { dispatch, queryFulfilled }: { dispatch: ThunkDispatch<RootState, unknown, UnknownAction>; queryFulfilled: Promise<{ data: SignedIn }> },
): Promise<void> => {
  try {
    const { data } = await queryFulfilled;
    // Written over whatever was there, a refusal included.
    dispatch(accountApi.util.upsertQueryData('getAccount', undefined, { user: data.user }));
  } catch {
    // The component that asked shows why.
  }
};

export const accountApi = api.injectEndpoints({
  endpoints: build => ({
    getAccount: build.query<AccountBody, void>({ query: () => request(ROUTES.getAccount), providesTags: ['Account'] }),
    signUp: build.mutation<Ok, BodyOf<'signUp'>>({ query: body => request(ROUTES.signUp, body) }),
    signIn: build.mutation<SignedIn, BodyOf<'signIn'>>({ query: body => request(ROUTES.signIn, body), invalidatesTags: ['Downloads'], onQueryStarted: adopt }),
    signOut: build.mutation<Ok, void>({ query: () => request(ROUTES.signOut), invalidatesTags: ['Account', 'Downloads'] }),
    putPreferences: build.mutation<SignedIn, BodyOf<'putPreferences'>>({ query: body => request(ROUTES.putPreferences, body), onQueryStarted: adopt }),
    verifyEmail: build.mutation<SignedIn, BodyOf<'verifyEmail'>>({ query: body => request(ROUTES.verifyEmail, body), onQueryStarted: adopt }),
    resendVerification: build.mutation<ResendVerificationBody, BodyOf<'resendVerification'>>({ query: body => request(ROUTES.resendVerification, body) }),
    forgotPassword: build.mutation<Ok, BodyOf<'forgotPassword'>>({ query: body => request(ROUTES.forgotPassword, body) }),
    resetPassword: build.mutation<SignedIn, BodyOf<'resetPassword'>>({ query: body => request(ROUTES.resetPassword, body), onQueryStarted: adopt }),
    deleteAccount: build.mutation<Ok, BodyOf<'deleteAccount'>>({
      query: body => request(ROUTES.deleteAccount, body),
      invalidatesTags: ['Account', 'Downloads'],
    }),
    /** The file's name, its pages and its size. Nothing else about a document is ever sent. */
    recordDownload: build.mutation<Ok, BodyOf<'recordDownload'>>({ query: body => request(ROUTES.recordDownload, body), invalidatesTags: ['Downloads'] }),
    listDownloads: build.query<{ downloads: Download[] }, void>({ query: () => request(ROUTES.listDownloads), providesTags: ['Downloads'] }),
  }),
});

export const {
  useGetAccountQuery,
  useSignUpMutation,
  useSignInMutation,
  useSignOutMutation,
  usePutPreferencesMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useDeleteAccountMutation,
  useListDownloadsQuery,
} = accountApi;
