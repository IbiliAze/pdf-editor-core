////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, renderHook } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useFontsLoaded } from './useFontsLoaded';
////////////////////////////////////////////////////////////////////////////////////////??

it('draws again when a typeface has arrived, for as long as it is shown', () => {
  const fonts = new EventTarget();
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  const drawn = vi.fn();
  const { unmount } = renderHook(() => {
    useFontsLoaded();
    drawn();
  });
  const before = drawn.mock.calls.length;
  act(() => void fonts.dispatchEvent(new Event('loadingdone')));
  expect(drawn).toHaveBeenCalledTimes(before + 1);
  unmount();
  fonts.dispatchEvent(new Event('loadingdone'));
  expect(drawn).toHaveBeenCalledTimes(before + 1);
  Reflect.deleteProperty(document, 'fonts');
});
