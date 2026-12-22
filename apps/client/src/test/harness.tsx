////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { makeStore, type AppStore } from '../store/configureStore';
////////////////////////////////////////////////////////////////////////////////////////??

/** Renders a component with a store of its own. The API is whatever the test installed with `createFakeApi().install()`. */
export const renderApp = (ui: ReactElement, { store = makeStore() }: { store?: AppStore } = {}): RenderResult & { store: AppStore } => ({
  ...render(<Provider store={store}>{ui}</Provider>),
  store,
});
