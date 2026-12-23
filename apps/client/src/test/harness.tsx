////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Notifications } from '@mantine/notifications';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { makeStore, type AppStore } from '../store/configureStore';
////////////////////////////////////////////////////////////////////////////////////?THEME
import ThemeProvider from '../theme/ThemeProvider';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Renders a component with a store of its own, the real theme and the notices it shows. `env="test"` turns Mantine's
 * transitions and portals off, so that a dialog or a menu is in the document as soon as it opens. The API is whatever the
 * test installed with `createFakeApi().install()`.
 *
 * `asInBrowser` leaves both on. What a dialog does as it opens can only be seen that way: it is put in the page a moment
 * after the component that shows it.
 */
export const renderApp = (
  ui: ReactElement,
  { store = makeStore(), asInBrowser = false }: { store?: AppStore; asInBrowser?: boolean } = {},
): RenderResult & { store: AppStore } => ({
  ...render(
    <Provider store={store}>
      <ThemeProvider env={asInBrowser ? 'default' : 'test'}>
        <Notifications />
        {ui}
      </ThemeProvider>
    </Provider>,
  ),
  store,
});
