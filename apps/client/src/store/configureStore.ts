////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { configureStore } from '@reduxjs/toolkit';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { api } from './api';
////////////////////////////////////////////////////////////////////////////////////////??

/** A fresh store. The app makes one per page load (`StoreProvider`); each test makes its own. */
export const makeStore = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: getDefaultMiddleware => getDefaultMiddleware().concat(api.middleware),
    devTools: process.env.NODE_ENV !== 'production',
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
