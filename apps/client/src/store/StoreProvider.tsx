'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { makeStore } from './configureStore';
////////////////////////////////////////////////////////////////////////////////////////??

/** One store per page load. */
const StoreProvider = ({ children }: StoreProviderProps) => {
  const [store] = useState(makeStore);
  return <Provider store={store}>{children}</Provider>;
};

interface StoreProviderProps {
  children: ReactNode;
}

export default StoreProvider;
